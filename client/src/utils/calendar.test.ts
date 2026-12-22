import { describe, it, expect } from 'vitest';
import type { CalendarEvent, TodoItem } from '../types';
import {
  occurrenceDates, nextOccurrence, expandEvents, legacyAppointments, calendarContent, upcomingGroups, datesView, monthGrid, dayCounts,
  localeWeekStart, shiftMonth, nextDaysItems, eventSlots, reminderSchedule, actionTodosToCreate, stampActionDates, actionTodoFor, todosAfterEventRemoved,
  todosAfterEventEdited, sortReminders, validateEvent, isLegacyId, isDayKey, PENDING_LIMIT,
} from './calendar';

const ev = (o: Partial<CalendarEvent> & { id: string }): CalendarEvent => ({ title: o.id, kind: 'important', date: '2026-12-24', repeat: 'none', remindDays: [], ...o });
const todo = (o: Partial<TodoItem>): TodoItem => ({ id: 't', name: 'n', priority: 'medium', status: 'yet to start', isAppointment: false, ...o });

describe('occurrenceDates', () => {
  it('one-off: only on its day, inside the range', () => {
    const e = ev({ id: 'a', date: '2026-12-24' });
    expect(occurrenceDates(e, '2026-12-01', '2026-12-31')).toEqual(['2026-12-24']);
    expect(occurrenceDates(e, '2026-12-25', '2026-12-31')).toEqual([]);
    expect(occurrenceDates(e, '2026-12-31', '2026-12-01')).toEqual([]);
  });
  it('weekly: every 7 days from the first date, never before it', () => {
    const e = ev({ id: 'w', date: '2026-12-02', repeat: 'weekly' });
    expect(occurrenceDates(e, '2026-11-20', '2026-12-20')).toEqual(['2026-12-02', '2026-12-09', '2026-12-16']);
    expect(occurrenceDates(e, '2026-12-10', '2026-12-31')).toEqual(['2026-12-16', '2026-12-23', '2026-12-30']);
  });
  it('monthly: same day each month, clamped to short months, across a year end', () => {
    const e = ev({ id: 'm', date: '2026-01-31', repeat: 'monthly' });
    expect(occurrenceDates(e, '2026-01-01', '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(occurrenceDates(e, '2026-12-01', '2027-02-28')).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    expect(occurrenceDates(e, '2025-06-01', '2025-12-31')).toEqual([]);
  });
  it('yearly: same day each year, 29 Feb falls on 28 Feb in common years', () => {
    const e = ev({ id: 'y', date: '2024-02-29', repeat: 'yearly' });
    expect(occurrenceDates(e, '2024-01-01', '2028-12-31')).toEqual(['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
    expect(occurrenceDates(e, '2023-01-01', '2023-12-31')).toEqual([]);
    expect(occurrenceDates(e, '2025-03-01', '2025-12-31')).toEqual([]);
  });
  it('rejects a malformed first date', () => {
    expect(occurrenceDates({ date: 'soon', repeat: 'yearly' }, '2026-01-01', '2026-12-31')).toEqual([]);
  });
});

describe('nextOccurrence and expandEvents', () => {
  it('finds the next occurrence from an injected day (including today) or null for a past one-off', () => {
    const y = ev({ id: 'y', date: '2020-12-24', repeat: 'yearly' });
    expect(nextOccurrence(y, '2026-12-24')).toBe('2026-12-24');
    expect(nextOccurrence(y, '2026-12-25')).toBe('2027-12-24');
    expect(nextOccurrence(ev({ id: 'o', date: '2020-01-01' }), '2026-12-21')).toBeNull();
  });
  it('sorts by day, then all-day before timed, then time, then title', () => {
    const list = [
      ev({ id: 'b', title: 'B', kind: 'appointment', date: '2026-12-21', time: '14:30' }),
      ev({ id: 'a', title: 'A', kind: 'important', date: '2026-12-21' }),
      ev({ id: 'c', title: 'C', kind: 'appointment', date: '2026-12-21', time: '09:00' }),
      ev({ id: 'd', title: 'D', date: '2026-12-20' }),
    ];
    expect(expandEvents(list, '2026-12-01', '2026-12-31').map((o) => o.event.id)).toEqual(['d', 'a', 'c', 'b']);
  });
});

describe('legacy appointments', () => {
  it('reads open to-do appointments as one-off events and skips done, archived and undated ones', () => {
    const list = legacyAppointments([
      todo({ id: '1', name: 'Dentist', isAppointment: true, appointmentDate: '2026-12-21', appointmentTime: '14:30' }),
      todo({ id: '2', isAppointment: true, appointmentDate: '2026-12-21', status: 'done' }),
      todo({ id: '3', isAppointment: true, appointmentDate: '2026-12-21', archivedAt: 'x' }),
      todo({ id: '4', isAppointment: true }),
      todo({ id: '5', isAppointment: false, appointmentDate: '2026-12-21' }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'legacy:1', title: 'Dentist', kind: 'appointment', time: '14:30', repeat: 'none' });
    expect(isLegacyId(list[0].id)).toBe(true);
    expect(legacyAppointments(undefined)).toEqual([]);
  });
  it('calendarContent merges stored events with the legacy ones', () => {
    expect(calendarContent(undefined, undefined)).toEqual([]);
    expect(calendarContent([ev({ id: 'e' })], [todo({ isAppointment: true, appointmentDate: '2026-12-21' })])).toHaveLength(2);
  });
});

describe('upcomingGroups (rolling, injected today)', () => {
  // Monday 2026-12-21: this week ends Sun 27, this month ends Thu 31.
  const today = '2026-12-21';
  const list = [
    ev({ id: 'now', date: today, kind: 'appointment', time: '14:30' }),
    ev({ id: 'wk', date: '2026-12-24', repeat: 'yearly' }),
    ev({ id: 'sun', date: '2026-12-27' }),
    ev({ id: 'mon', date: '2026-12-28' }),
    ev({ id: 'eom', date: '2026-12-31' }),
    ev({ id: 'later', date: '2027-01-02', repeat: 'yearly' }),
    ev({ id: 'weekly', date: '2026-12-22', repeat: 'weekly' }),
    ev({ id: 'past', date: '2026-12-01' }),
    ev({ id: 'far', date: '2030-01-01' }),
  ];
  const groups = upcomingGroups(list, today);
  const ids = (k: string) => groups.find((g) => g.key === k)?.items.map((o) => o.event.id);
  it('splits into today, rest of the week, rest of the month and later', () => {
    expect(ids('today')).toEqual(['now']);
    expect(ids('week')).toEqual(['weekly', 'wk', 'sun']);
    expect(ids('month')).toEqual(['mon', 'weekly', 'eom']);
    expect(ids('later')).toEqual(['later']);
  });
  it('drops past events and ones beyond the rolling window', () => {
    expect(groups.flatMap((g) => g.items.map((o) => o.event.id))).not.toContain('past');
    expect(groups.flatMap((g) => g.items.map((o) => o.event.id))).not.toContain('far');
    expect(upcomingGroups([ev({ id: 'far', date: '2030-01-01' })], today, 3650).map((g) => g.key)).toEqual(['later']);
  });
  it('a repeating event shows once in Later, and empty groups are omitted', () => {
    expect(upcomingGroups([ev({ id: 'w', date: '2026-12-01', repeat: 'weekly' })], '2026-12-31').map((g) => [g.key, g.items.length])).toEqual([['later', 1]]);
    expect(upcomingGroups([], today)).toEqual([]);
  });
  it('on a Sunday the week group is empty and the rest falls to the month', () => {
    const g = upcomingGroups([ev({ id: 'x', date: '2026-12-29' })], '2026-12-27');
    expect(g.map((x) => x.key)).toEqual(['month']);
  });
});

describe('datesView', () => {
  it('lists repeating events by next occurrence and one-off important dates after today', () => {
    const v = datesView([
      ev({ id: 'tax', date: '2020-01-02', repeat: 'yearly' }),
      ev({ id: 'bday', date: '2010-12-24', repeat: 'yearly' }),
      ev({ id: 'passport', date: '2028-09-30' }),
      ev({ id: 'old', date: '2020-01-01' }),
      ev({ id: 'appt', kind: 'appointment', date: '2027-01-01' }),
      { ...ev({ id: 'legacy:1', kind: 'appointment' }) },
    ], '2026-12-21');
    expect(v.repeating.map((o) => [o.event.id, o.date])).toEqual([['bday', '2026-12-24'], ['tax', '2027-01-02']]);
    expect(v.once.map((o) => o.event.id)).toEqual(['passport']);
  });
});

describe('month grid', () => {
  it('builds whole Monday-first weeks with leading and trailing days (Dec 2026 starts on a Tuesday)', () => {
    const g = monthGrid(2026, 12, 1);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g).toHaveLength(5);
    expect(g[0][0]).toEqual({ key: '2026-11-30', day: 30, inMonth: false });
    expect(g[0][1]).toEqual({ key: '2026-12-01', day: 1, inMonth: true });
    expect(g[4][6]).toEqual({ key: '2027-01-03', day: 3, inMonth: false });
    expect(g.flat().filter((c) => c.inMonth)).toHaveLength(31);
  });
  it('Sunday-first and a 4-week month (Feb 2026 starts on a Sunday, 28 days)', () => {
    const g = monthGrid(2026, 2, 7);
    expect(g).toHaveLength(4);
    expect(g[0][0].key).toBe('2026-02-01');
    expect(monthGrid(2026, 2, 1)).toHaveLength(5);
  });
  it('counts items per visible day, repeating ones included', () => {
    const grid = monthGrid(2026, 12, 1);
    const counts = dayCounts([ev({ id: 'a', date: '2026-12-24' }), ev({ id: 'b', date: '2020-12-24', repeat: 'yearly' }), ev({ id: 'c', date: '2026-12-02', repeat: 'weekly' })], grid);
    expect(counts.get('2026-12-24')).toBe(2);
    expect(counts.get('2026-12-02')).toBe(1);
    expect(counts.get('2026-12-30')).toBe(1);
    expect(counts.get('2026-12-25')).toBeUndefined();
  });
  it('shifts months across year boundaries', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
  });
  it('week start comes from the locale when known, else Monday', () => {
    expect(localeWeekStart('nl')).toBe(1);
    expect([1, 7]).toContain(localeWeekStart('en-US'));
    expect(localeWeekStart('not a locale!!')).toBe(1);
  });
});

describe('nextDaysItems', () => {
  const today = '2026-12-21';
  it('returns the next 7 days (today included) and not day 8', () => {
    const r = nextDaysItems([ev({ id: 'in', date: '2026-12-27' }), ev({ id: 'out', date: '2026-12-28' })], today);
    expect(r.map((o) => [o.event.id, o.daysAway, o.viaReminder])).toEqual([['in', 6, false]]);
  });
  it('adds a later item once its reminder is active, only once for repeating events', () => {
    const tax = ev({ id: 'tax', date: '2020-01-02', repeat: 'yearly', remindDays: [30] });
    const r = nextDaysItems([tax, ev({ id: 'far', date: '2027-06-01', remindDays: [30] })], today);
    expect(r.map((o) => [o.event.id, o.date, o.viaReminder])).toEqual([['tax', '2027-01-02', true]]);
    const weekly = ev({ id: 'wk', date: '2026-12-01', repeat: 'weekly', remindDays: [30] });
    expect(nextDaysItems([weekly], today).filter((o) => o.viaReminder)).toHaveLength(1);
  });
  it('is empty without events', () => {
    expect(nextDaysItems([], today)).toEqual([]);
  });
});

describe('reminderSchedule', () => {
  const now = new Date(2026, 11, 21, 8, 0);
  const appt = ev({ id: 'a', kind: 'appointment', date: '2026-12-21', time: '14:30', remindDays: [0, 1] });
  it('fires at the appointment time on the day and at that time the day before, skipping the past', () => {
    const r = reminderSchedule([appt], now, 50);
    expect(r).toHaveLength(1);
    expect(r[0].at).toEqual(new Date(2026, 11, 21, 14, 30));
    expect(r[0]).toMatchObject({ eventId: 'a', daysBefore: 0, date: '2026-12-21' });
    const later = reminderSchedule([{ ...appt, date: '2026-12-22' }], now, 50);
    expect(later.map((x) => x.at.getTime())).toEqual([new Date(2026, 11, 21, 14, 30).getTime(), new Date(2026, 11, 22, 14, 30).getTime()]);
  });
  it('all-day items remind at 09:00', () => {
    const r = reminderSchedule([ev({ id: 'd', date: '2026-12-24', remindDays: [1, 7] })], now, 50);
    expect(r.map((x) => x.at)).toEqual([new Date(2026, 11, 17, 9, 0), new Date(2026, 11, 23, 9, 0)].filter((d) => d > now));
  });
  it('rolls: only the soonest `limit` firings, ids unique and positive, repeating events expanded inside the window', () => {
    const weekly = ev({ id: 'w', date: '2026-12-22', repeat: 'weekly', remindDays: [0] });
    const r = reminderSchedule([weekly], now, 5);
    expect(r).toHaveLength(5);
    expect(r.map((x) => x.date)).toEqual(['2026-12-22', '2026-12-29', '2027-01-05', '2027-01-12', '2027-01-19']);
    expect(new Set(r.map((x) => x.id)).size).toBe(5);
    expect(r.every((x) => x.id > 0)).toBe(true);
    expect(reminderSchedule([weekly], now, 0)).toEqual([]);
  });
  it('respects the window (90 days) and ignores legacy appointments and duplicate offsets', () => {
    const far = ev({ id: 'f', date: '2027-12-21', remindDays: [0] });
    expect(reminderSchedule([far], now, 50)).toEqual([]);
    expect(reminderSchedule([ev({ id: 'legacy:1', date: '2026-12-22', remindDays: [0] })], now, 50)).toEqual([]);
    expect(reminderSchedule([ev({ id: 'x', date: '2026-12-24', remindDays: [1, 1] })], now, 50)).toHaveLength(1);
  });
  it('a 30-day reminder for an item beyond the window still fires inside it', () => {
    const r = reminderSchedule([ev({ id: 'p', date: '2027-03-30', remindDays: [30] })], now, 50);
    expect(r).toHaveLength(1);
    expect(r[0].at).toEqual(new Date(2027, 1, 28, 9, 0));
  });
  it('eventSlots leaves room under the platform limit', () => {
    expect(eventSlots(0)).toBe(40);
    expect(eventSlots(PENDING_LIMIT - 20)).toBe(20);
    expect(eventSlots(60)).toBe(10);
  });
});

describe('needs-action to-dos', () => {
  const tax = ev({ id: 'tax', title: 'Pay house tax', date: '2026-01-02', repeat: 'yearly', remindDays: [30], needsAction: true });
  let n = 0;
  const mk = () => `id${++n}`;
  it('creates the linked to-do for the next occurrence once the earliest reminder is due', () => {
    const made = actionTodosToCreate([tax], [], '2026-12-21', mk);
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ name: 'Pay house tax', dueDate: '2027-01-02', eventId: 'tax', isAppointment: false, status: 'yet to start' });
    expect(actionTodosToCreate([tax], [], '2026-11-01', mk)).toEqual([]);
  });
  it('does not duplicate: an open or done to-do for that date counts; the next cycle gets its own', () => {
    const existing = actionTodoFor(tax, '2027-01-02', 'x');
    expect(actionTodosToCreate([tax], [existing], '2026-12-21', mk)).toEqual([]);
    expect(actionTodosToCreate([tax], [{ ...existing, status: 'done' }], '2026-12-21', mk)).toEqual([]);
    // Once the previous cycle's to-do is done, the next cycle gets its own.
    expect(actionTodosToCreate([tax], [{ ...existing, status: 'done' }], '2027-12-10', mk)[0].dueDate).toBe('2028-01-02');
  });
  it('an open linked to-do covers the event, so a weekly event never piles up to-dos', () => {
    const weekly = ev({ id: 'w', date: '2026-12-07', repeat: 'weekly', remindDays: [7], needsAction: true });
    const first = actionTodosToCreate([weekly], [], '2026-12-21', mk);
    expect(first).toHaveLength(1);
    // A week later the to-do is still open (even with a different due date): nothing new.
    expect(actionTodosToCreate([weekly], first, '2026-12-28', mk)).toEqual([]);
    expect(actionTodosToCreate([weekly], [{ ...first[0], dueDate: '2030-01-01' }], '2026-12-28', mk)).toEqual([]);
    // Archived or done ones no longer cover it.
    expect(actionTodosToCreate([weekly], [{ ...first[0], status: 'done', archivedAt: 'x' }], '2026-12-28', mk)).toHaveLength(1);
  });
  it('a deleted linked to-do is not recreated once the event carries its actionDate', () => {
    const made = actionTodosToCreate([tax], [], '2026-12-21', mk);
    const stamped = stampActionDates([tax], made);
    expect(stamped[0].actionDate).toBe('2027-01-02');
    expect(actionTodosToCreate(stamped, [], '2026-12-21', mk)).toEqual([]);
    expect(actionTodosToCreate(stamped, [], '2027-12-10', mk)[0].dueDate).toBe('2028-01-02');
    expect(tax.actionDate).toBeUndefined();
  });
  it('ignores events without the switch, legacy ones and finished one-offs; on the day is enough without reminders', () => {
    expect(actionTodosToCreate([{ ...tax, needsAction: false }, { ...tax, id: 'legacy:1' }], [], '2026-12-21', mk)).toEqual([]);
    expect(actionTodosToCreate([ev({ id: 'o', date: '2026-01-01', needsAction: true })], [], '2026-12-21', mk)).toEqual([]);
    expect(actionTodosToCreate([ev({ id: 'z', date: '2026-12-21', needsAction: true })], [], '2026-12-21', mk)).toHaveLength(1);
  });
  it('removing an event removes its open to-dos and keeps done ones', () => {
    const list = [todo({ id: '1', eventId: 'e' }), todo({ id: '2', eventId: 'e', status: 'done' }), todo({ id: '3' })];
    expect(todosAfterEventRemoved(list, 'e').map((x) => x.id)).toEqual(['2', '3']);
  });
});

describe('editing an event', () => {
  it('drops unstarted linked to-dos, renames the open ones, keeps done ones and others untouched', () => {
    const e = ev({ id: 'e', title: 'New title' });
    const list = [
      todo({ id: '1', eventId: 'e', name: 'Old' }),
      todo({ id: '2', eventId: 'e', name: 'Old', status: 'in progress' }),
      todo({ id: '3', eventId: 'e', name: 'Old', status: 'done' }),
      todo({ id: '4', name: 'Other' }),
    ];
    const r = todosAfterEventEdited(list, e);
    expect(r.map((x) => [x.id, x.name])).toEqual([['2', 'New title'], ['3', 'Old'], ['4', 'Other']]);
  });
});

describe('form helpers', () => {
  it('sorts and de-duplicates reminder offsets', () => {
    expect(sortReminders([30, 0, 7, 0])).toEqual([0, 7, 30]);
  });
  it('validates title, date and time', () => {
    const ok = { title: 'x', date: '2026-12-21', kind: 'appointment' as const };
    expect(validateEvent(ok)).toBeNull();
    expect(validateEvent({ ...ok, title: '  ' })).toBe('calendar.errTitle');
    expect(validateEvent({ ...ok, date: '' })).toBe('calendar.errDate');
    expect(validateEvent({ ...ok, time: '25:00' })).toBe('calendar.errTime');
    expect(validateEvent({ ...ok, time: '09:05' })).toBeNull();
    expect(isDayKey('2026-1-1')).toBe(false);
  });
});
