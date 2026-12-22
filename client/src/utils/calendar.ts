/**
 * Calendar: recurrence expansion, the Upcoming groups, the month grid, "Next 7 days" and the reminder schedule.
 * Pure functions: "today" and "now" are always passed in, nothing reads the clock. Days are local `YYYY-MM-DD` keys.
 */
import type { CalendarEvent, EventRepeat, TodoItem } from '../types';
import { addDays, dayKey, daysBetween, isoWeekday, parseDayKey } from './fitnessHub';
import { reminderId } from './reminders';
import { newId } from './id';

export const REMIND_CHOICES = [0, 1, 7, 30] as const;
export const REPEATS: EventRepeat[] = ['none', 'yearly', 'monthly', 'weekly'];
/** Rolling window for the Upcoming "Later" group and for "next occurrence" look-ups. */
export const UPCOMING_DAYS = 365;
export const NEXT_DAYS = 7;
/** Reminder time for all-day items. */
export const DEFAULT_REMIND_TIME = '09:00';
/** iOS keeps at most 64 pending local notifications; fitness reminders share them. */
export const PENDING_LIMIT = 64;
export const REMINDER_WINDOW_DAYS = 90;
const MIN_EVENT_SLOTS = 10;
const MAX_EVENT_SLOTS = 40;

export interface Occurrence { event: CalendarEvent; date: string; time?: string }

const ymd = (key: string): [number, number, number] => {
  const [y, m, d] = key.split('-').map(Number);
  return [y, m, d];
};
const key3 = (y: number, m: number, d: number) => dayKey(new Date(y, m - 1, d));
const lastDayOf = (y: number, m: number) => new Date(y, m, 0).getDate();
export const isDayKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The day of month an anchored monthly/yearly event lands on in (y, m): clamped to the month length (31st -> 30th, 29 Feb -> 28 Feb). */
const clampedDay = (y: number, m: number, anchorDay: number) => Math.min(anchorDay, lastDayOf(y, m));

/** Every occurrence date of `ev` with `from <= date <= to` (inclusive keys), oldest first. */
export function occurrenceDates(ev: Pick<CalendarEvent, 'date' | 'repeat'>, from: string, to: string): string[] {
  if (!isDayKey(ev.date) || to < from) return [];
  const out: string[] = [];
  const first = ev.date;
  if (ev.repeat === 'none' || !ev.repeat) return first >= from && first <= to ? [first] : [];
  const lo = first > from ? first : from;
  if (lo > to) return [];
  if (ev.repeat === 'weekly') {
    const gap = daysBetween(first, lo);
    const start = addDays(parseDayKey(lo), (7 - (gap % 7)) % 7);
    for (let d = start; dayKey(d) <= to; d = addDays(d, 7)) out.push(dayKey(d));
    return out;
  }
  const [, fm, fd] = ymd(first);
  const [ly, lm] = ymd(lo);
  const [ty, tm] = ymd(to);
  if (ev.repeat === 'monthly') {
    let y = ly;
    let m = lm;
    while (y < ty || (y === ty && m <= tm)) {
      const k = key3(y, m, clampedDay(y, m, fd));
      if (k >= lo && k <= to) out.push(k);
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }
  // yearly
  for (let y = ly; y <= ty; y += 1) {
    const k = key3(y, fm, clampedDay(y, fm, fd));
    if (k >= lo && k <= to) out.push(k);
  }
  return out;
}

/** First occurrence on or after `from` within `UPCOMING_DAYS`, or null. */
export function nextOccurrence(ev: CalendarEvent, from: string, windowDays: number = UPCOMING_DAYS): string | null {
  const to = dayKey(addDays(parseDayKey(from), windowDays));
  return occurrenceDates(ev, from, to)[0] ?? null;
}

const byWhen = (a: Occurrence, b: Occurrence) =>
  a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.event.title.localeCompare(b.event.title);

/** All occurrences of all events in `[from, to]`, sorted by day, then time (all-day first), then title. */
export function expandEvents(events: CalendarEvent[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  events.forEach((event) => occurrenceDates(event, from, to).forEach((date) => out.push({ event, date, time: event.kind === 'appointment' ? event.time : undefined })));
  return out.sort(byWhen);
}

/** Legacy appointments (to-dos flagged `isAppointment`) read as one-off calendar appointments. Not stored, so nothing migrates. */
export function legacyAppointments(todos: TodoItem[] | undefined): CalendarEvent[] {
  return (todos ?? [])
    .filter((x) => x.isAppointment && isDayKey(x.appointmentDate) && x.status !== 'done' && !x.archivedAt)
    .map((x) => ({ id: `legacy:${x.id}`, title: x.name, kind: 'appointment' as const, date: x.appointmentDate as string, time: x.appointmentTime, repeat: 'none' as const, remindDays: [], location: x.appointmentLocation }));
}
export const isLegacyId = (id: string) => id.startsWith('legacy:');

/** Events plus legacy appointments, the full calendar content. */
export const calendarContent = (events: CalendarEvent[] | undefined, todos: TodoItem[] | undefined): CalendarEvent[] => [...(events ?? []), ...legacyAppointments(todos)];

export type UpcomingGroupKey = 'today' | 'week' | 'month' | 'later';
export interface UpcomingGroup { key: UpcomingGroupKey; items: Occurrence[] }

/**
 * Upcoming: Today, This week (rest of the ISO week), This month (rest of the calendar month), Later (to the rolling window end; an event already listed above is not repeated there).
 * In Later a repeating event shows only its next occurrence. Empty groups are left out.
 */
export function upcomingGroups(events: CalendarEvent[], today: string, windowDays: number = UPCOMING_DAYS): UpcomingGroup[] {
  const t = parseDayKey(today);
  const endWeek = dayKey(addDays(t, 7 - isoWeekday(t)));
  const [y, m] = ymd(today);
  const endMonth = key3(y, m, lastDayOf(y, m));
  const end = dayKey(addDays(t, windowDays));
  const all = expandEvents(events, today, end);
  const seenLater = new Set<string>();
  const groups: Record<UpcomingGroupKey, Occurrence[]> = { today: [], week: [], month: [], later: [] };
  all.forEach((o) => {
    if (o.date <= endMonth) seenLater.add(o.event.id);
    if (o.date === today) groups.today.push(o);
    else if (o.date <= endWeek) groups.week.push(o);
    else if (o.date <= endMonth) groups.month.push(o);
    else if (!seenLater.has(o.event.id)) { seenLater.add(o.event.id); groups.later.push(o); }
  });
  return (['today', 'week', 'month', 'later'] as UpcomingGroupKey[]).filter((k) => groups[k].length > 0).map((key) => ({ key, items: groups[key] }));
}

/** Items for the Dates view: yearly/monthly/weekly events by next occurrence, then one-off important dates by date. */
export function datesView(events: CalendarEvent[], today: string): { repeating: Occurrence[]; once: Occurrence[] } {
  const repeating: Occurrence[] = [];
  const once: Occurrence[] = [];
  events.forEach((event) => {
    if (isLegacyId(event.id)) return;
    if (event.repeat !== 'none') {
      const date = nextOccurrence(event, today);
      if (date) repeating.push({ event, date, time: event.kind === 'appointment' ? event.time : undefined });
    } else if (event.kind === 'important' && event.date >= today) once.push({ event, date: event.date });
  });
  return { repeating: repeating.sort(byWhen), once: once.sort(byWhen) };
}

/* ------------------------------------------------------------------ month grid */

export interface GridCell { key: string; day: number; inMonth: boolean }

/** Weeks of a month, each `weekStart`-first (1 = Monday .. 7 = Sunday). `month` is 1-12. Always whole weeks. */
export function monthGrid(year: number, month: number, weekStart: number = 1): GridCell[][] {
  const first = new Date(year, month - 1, 1);
  const lead = (isoWeekday(first) - weekStart + 7) % 7;
  const total = Math.ceil((lead + lastDayOf(year, month)) / 7) * 7;
  const weeks: GridCell[][] = [];
  for (let i = 0; i < total; i += 1) {
    const d = new Date(year, month - 1, 1 - lead + i);
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push({ key: dayKey(d), day: d.getDate(), inMonth: d.getMonth() === month - 1 });
  }
  return weeks;
}

/** Number of calendar items per day over the visible grid (drives the dots; capped by the caller). */
export function dayCounts(events: CalendarEvent[], grid: GridCell[][]): Map<string, number> {
  const cells = grid.flat();
  const map = new Map<string, number>();
  expandEvents(events, cells[0].key, cells[cells.length - 1].key).forEach((o) => map.set(o.date, (map.get(o.date) ?? 0) + 1));
  return map;
}

/** First weekday of the week for a locale (1 Monday .. 7 Sunday); Monday when the runtime cannot say. */
export function localeWeekStart(locale: string): number {
  try {
    const l = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const info = l.getWeekInfo?.() ?? l.weekInfo;
    if (info && info.firstDay >= 1 && info.firstDay <= 7) return info.firstDay;
  } catch { /* unsupported runtime */ }
  return 1;
}

/** Previous/next month as `{year, month}` (month 1-12). */
export const shiftMonth = (year: number, month: number, by: number) => {
  const d = new Date(year, month - 1 + by, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

/* ------------------------------------------------------------------ Next 7 days */

export interface NextItem extends Occurrence { daysAway: number; viaReminder: boolean }

/** Occurrences in the next `days` days (today included), plus later ones whose reminder is already active. */
export function nextDaysItems(events: CalendarEvent[], today: string, days: number = NEXT_DAYS): NextItem[] {
  const lastDay = dayKey(addDays(parseDayKey(today), days - 1));
  const reach = dayKey(addDays(parseDayKey(today), Math.max(0, ...events.flatMap((e) => e.remindDays ?? []))));
  const out: NextItem[] = [];
  expandEvents(events, today, reach > lastDay ? reach : lastDay).forEach((o) => {
    const daysAway = daysBetween(today, o.date);
    if (o.date <= lastDay) out.push({ ...o, daysAway, viaReminder: false });
    else if ((o.event.remindDays ?? []).some((d) => daysAway <= d)) out.push({ ...o, daysAway, viaReminder: true });
  });
  // A repeating event beyond the window shows once, not every cycle.
  const seen = new Set<string>();
  return out.filter((o) => { if (!o.viaReminder) return true; if (seen.has(o.event.id)) return false; seen.add(o.event.id); return true; });
}

/* ------------------------------------------------------------------ reminders */

export interface EventReminder {
  key: string;
  id: number;
  at: Date;
  eventId: string;
  title: string;
  /** Day of the occurrence and its time (if any), for the notification text. */
  date: string;
  time?: string;
  daysBefore: number;
}

/** Slots events may use under the platform limit once `otherPending` (fitness) reminders are counted. */
export const eventSlots = (otherPending: number): number => Math.max(MIN_EVENT_SLOTS, Math.min(MAX_EVENT_SLOTS, PENDING_LIMIT - otherPending));

const atTime = (day: string, hhmm: string): Date => {
  const [y, m, d] = ymd(day);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, min || 0);
};

/**
 * Local notifications to schedule: for each occurrence in the rolling window and each reminder offset, one firing at the
 * item's time (or `DEFAULT_REMIND_TIME` for all-day items) `daysBefore` days earlier. Only firings after `now`; the soonest
 * `limit` are kept, so the schedule rolls forward each time the app re-syncs. Legacy appointments do not remind here.
 */
export function reminderSchedule(events: CalendarEvent[], now: Date, limit: number, windowDays: number = REMINDER_WINDOW_DAYS): EventReminder[] {
  const from = dayKey(now);
  const to = dayKey(addDays(now, windowDays + Math.max(0, ...events.flatMap((e) => e.remindDays ?? []))));
  const out: Omit<EventReminder, 'id'>[] = [];
  expandEvents(events.filter((e) => !isLegacyId(e.id)), from, to).forEach((o) => {
    Array.from(new Set(o.event.remindDays ?? [])).forEach((daysBefore) => {
      const day = dayKey(addDays(parseDayKey(o.date), -daysBefore));
      const at = atTime(day, o.time || DEFAULT_REMIND_TIME);
      if (at.getTime() <= now.getTime() || at.getTime() > addDays(now, windowDays).getTime()) return;
      out.push({ key: `ev:${o.event.id}:${o.date}:${daysBefore}`, at, eventId: o.event.id, title: o.event.title, date: o.date, time: o.time, daysBefore });
    });
  });
  const kept = out.sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key)).slice(0, Math.max(0, limit));
  const used = new Set<number>();
  return kept.map((r) => { const id = reminderId(r.key, used); used.add(id); return { ...r, id }; });
}

/* ------------------------------------------------------------------ "needs an action" to-dos */

/** The to-do a needs-action event creates for the occurrence on `date`. */
export const actionTodoFor = (ev: CalendarEvent, date: string, id: string): TodoItem => ({
  id, name: ev.title, priority: 'medium', status: 'yet to start', category: 'General', isAppointment: false, dueDate: date, eventId: ev.id,
});

/**
 * Linked to-dos still to create: for every needs-action event, the next occurrence once its earliest reminder is due
 * (`today >= date - max(remindDays)`). Nothing is created when:
 * - an open (not done, not archived) to-do is already linked to the event, so a weekly event never piles up to-dos;
 * - a done to-do for that occurrence exists;
 * - the event's `actionDate` already says this occurrence got its to-do, so deleting the linked to-do does not bring it back.
 */
export function actionTodosToCreate(events: CalendarEvent[], todos: TodoItem[], today: string, makeId: () => string = newId): TodoItem[] {
  const out: TodoItem[] = [];
  events.forEach((ev) => {
    if (!ev.needsAction || isLegacyId(ev.id)) return;
    const date = nextOccurrence(ev, today);
    if (!date) return;
    const lead = Math.max(0, ...(ev.remindDays ?? []));
    if (daysBetween(today, date) > lead) return;
    if (ev.actionDate === date) return;
    if (todos.some((x) => x.eventId === ev.id && ((x.status !== 'done' && !x.archivedAt) || x.dueDate === date))) return;
    out.push(actionTodoFor(ev, date, makeId()));
  });
  return out;
}

/** The events with `actionDate` set for the occurrences that just got a to-do (persist this together with the new to-dos). */
export const stampActionDates = (events: CalendarEvent[], made: TodoItem[]): CalendarEvent[] =>
  events.map((e) => {
    const m = made.find((x) => x.eventId === e.id);
    return m?.dueDate ? { ...e, actionDate: m.dueDate } : e;
  });

/** Removing an event removes its to-dos that are not done; done ones stay as history without a link target. */
export const todosAfterEventRemoved = (todos: TodoItem[], eventId: string): TodoItem[] =>
  todos.filter((x) => x.eventId !== eventId || x.status === 'done');

/**
 * After an event is edited: its not-yet-started linked to-dos are dropped (they are recreated for the new date when due),
 * ones already in progress, blocked or done are kept, and open ones take the new title.
 */
export const todosAfterEventEdited = (todos: TodoItem[], ev: CalendarEvent): TodoItem[] =>
  todos
    .filter((x) => x.eventId !== ev.id || x.status !== 'yet to start')
    .map((x) => (x.eventId === ev.id && x.status !== 'done' ? { ...x, name: ev.title } : x));

/* ------------------------------------------------------------------ form helpers */

export const sortReminders = (days: number[]): number[] => Array.from(new Set(days)).sort((a, b) => a - b);

/** Validation of the add/edit form: `null` when fine, else an i18n key. */
export function validateEvent(ev: Pick<CalendarEvent, 'title' | 'date' | 'time' | 'kind'>): string | null {
  if (!ev.title.trim()) return 'calendar.errTitle';
  if (!isDayKey(ev.date) || Number.isNaN(parseDayKey(ev.date).getTime())) return 'calendar.errDate';
  if (ev.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(ev.time)) return 'calendar.errTime';
  return null;
}
