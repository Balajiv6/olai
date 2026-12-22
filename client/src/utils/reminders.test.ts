import { describe, it, expect } from 'vitest';
import {
  buildReminderSchedule, thinToBudget, inQuiet, expandTimes, reminderId, nextDueAt, dueBetween, toCapacitorWeekday,
  type PlannedReminder,
} from './reminders';
import { DEFAULT_REMINDERS, REMINDER_BUDGET } from '../constants/fitness';
import type { ReminderSettings } from '../types';

const NOW = new Date(2031, 4, 15, 10, 0); // Thursday
const ctx = { meals: [{ id: 'b', name: 'Breakfast', time: '08:00', kcal: 500 }, { id: 'l', name: 'Lunch', time: '13:00', kcal: 700 }, { id: 'n', name: 'Free', kcal: 100 }], workoutWeekdays: [1, 3, 5] };
const all = (over: Partial<ReminderSettings> = {}): ReminderSettings => ({
  master: true, quiet: { start: '22:00', end: '07:00' },
  water: { on: true, intervalMin: 60, start: '08:00', end: '21:00' },
  stand: { on: true, intervalMin: 60, start: '09:00', end: '17:00' },
  daily: { on: true, times: ['19:00'] },
  workout: { on: true, time: '17:30' },
  meal: { on: true, leadMin: 10 },
  ...over,
});

describe('expandTimes', () => {
  it('includes start and end', () => {
    expect(expandTimes('08:00', '10:00', 60)).toEqual([480, 540, 600]);
    expect(expandTimes('08:00', '10:30', 60)).toEqual([480, 540, 600]);
  });
  it('gives just the start for bad intervals or windows, nothing for a bad start', () => {
    expect(expandTimes('08:00', '10:00', 0)).toEqual([480]);
    expect(expandTimes('08:00', '10:00', NaN)).toEqual([480]);
    expect(expandTimes('10:00', '08:00', 30)).toEqual([600]);
    expect(expandTimes('08:00', 'x', 30)).toEqual([480]);
    expect(expandTimes('x', '10:00', 30)).toEqual([]);
  });
});

describe('inQuiet', () => {
  const q = { start: '22:00', end: '07:00' };
  it('handles windows across midnight, start inclusive and end exclusive', () => {
    expect(inQuiet(22 * 60, q)).toBe(true);
    expect(inQuiet(23 * 60 + 59, q)).toBe(true);
    expect(inQuiet(0, q)).toBe(true);
    expect(inQuiet(6 * 60 + 59, q)).toBe(true);
    expect(inQuiet(7 * 60, q)).toBe(false);
    expect(inQuiet(12 * 60, q)).toBe(false);
  });
  it('handles same-day windows and degenerate input', () => {
    expect(inQuiet(13 * 60, { start: '12:00', end: '14:00' })).toBe(true);
    expect(inQuiet(14 * 60, { start: '12:00', end: '14:00' })).toBe(false);
    expect(inQuiet(60, { start: '10:00', end: '10:00' })).toBe(false);
    expect(inQuiet(60, undefined)).toBe(false);
    expect(inQuiet(60, { start: 'x', end: 'y' })).toBe(false);
  });
});

describe('toCapacitorWeekday', () => {
  it('maps ISO Monday..Sunday to Capacitor 2..7,1', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(toCapacitorWeekday)).toEqual([2, 3, 4, 5, 6, 7, 1]);
  });
});

describe('reminderId', () => {
  it('is stable, positive and a 31 bit integer', () => {
    const id = reminderId('water@0900');
    expect(id).toBe(reminderId('water@0900'));
    expect(id).toBeGreaterThan(0);
    expect(id).toBeLessThanOrEqual(0x7fffffff);
    expect(Number.isInteger(id)).toBe(true);
  });
  it('probes past used ids', () => {
    const first = reminderId('x');
    expect(reminderId('x', new Set([first]))).toBe(first + 1);
    expect(reminderId('x', new Set([first, first + 1]))).toBe(first + 2);
  });
});

describe('buildReminderSchedule', () => {
  it('is empty when the master is off or settings are missing', () => {
    expect(buildReminderSchedule(undefined, ctx, NOW)).toEqual([]);
    expect(buildReminderSchedule({ ...all(), master: false }, ctx, NOW)).toEqual([]);
    expect(buildReminderSchedule({ master: true }, ctx, NOW)).toEqual([]);
  });
  it('produces each kind with static text keys, and ids are unique', () => {
    const items = buildReminderSchedule(all(), ctx, NOW);
    expect(items.filter((i) => i.kind === 'water')).toHaveLength(14);
    expect(items.filter((i) => i.kind === 'stand')).toHaveLength(9);
    expect(items.filter((i) => i.kind === 'daily')).toHaveLength(1);
    expect(items.filter((i) => i.kind === 'workout').map((i) => i.weekday)).toEqual(expect.arrayContaining([1, 3, 5]));
    expect(items.filter((i) => i.kind === 'meal')).toHaveLength(2);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    expect(items.every((i) => i.titleKey.startsWith('fitnessHub.notif') && i.bodyKey.startsWith('fitnessHub.notif'))).toBe(true);
  });
  it('the default load stays under the budget', () => {
    expect(buildReminderSchedule(all(), ctx, NOW).length).toBeLessThan(REMINDER_BUDGET);
  });
  it('ids are stable across runs and independent of other kinds', () => {
    const a = buildReminderSchedule(all(), ctx, NOW);
    const b = buildReminderSchedule(all({ water: { on: false, intervalMin: 60, start: '08:00', end: '21:00' } }), ctx, new Date(2032, 0, 1, 3));
    const idOf = (list: PlannedReminder[], key: string) => list.find((i) => i.key === key)?.id;
    expect(idOf(a, 'daily@1900')).toBe(idOf(b, 'daily@1900'));
    expect(idOf(a, 'meal:l')).toBe(idOf(b, 'meal:l'));
  });
  it('drops anything inside quiet hours', () => {
    const items = buildReminderSchedule(all({ water: { on: true, intervalMin: 60, start: '05:00', end: '23:00' } }), ctx, NOW);
    const water = items.filter((i) => i.kind === 'water').map((i) => i.hour);
    expect(Math.min(...water)).toBe(7);
    expect(Math.max(...water)).toBe(21);
  });
  it('meals use time minus lead, skip untimed meals and times that cross into the previous day', () => {
    const items = buildReminderSchedule(all({ meal: { on: true, leadMin: 15 } }), { ...ctx, meals: [...ctx.meals, { id: 'e', name: 'Early', time: '00:10', kcal: 1 }] }, NOW);
    const meals = items.filter((i) => i.kind === 'meal');
    expect(meals.map((m) => [m.key, m.hour, m.minute])).toEqual(expect.arrayContaining([['meal:b', 7, 45], ['meal:l', 12, 45]]));
    expect(meals.find((m) => m.key === 'meal:n')).toBeUndefined();
    expect(meals.find((m) => m.key === 'meal:e')).toBeUndefined();
    expect(meals.find((m) => m.key === 'meal:l')?.params).toEqual({ meal: 'Lunch' });
  });
  it('meal reminders inside quiet hours are dropped', () => {
    const items = buildReminderSchedule(all({ meal: { on: true, leadMin: 0 } }), { ...ctx, meals: [{ id: 'q', name: 'Late', time: '23:00', kcal: 1 }] }, NOW);
    expect(items.filter((i) => i.kind === 'meal')).toEqual([]);
  });
  it('workout fires only on the planned weekdays, deduplicated, ignoring invalid ones', () => {
    const items = buildReminderSchedule(all(), { ...ctx, workoutWeekdays: [5, 1, 1, 9, 0] }, NOW).filter((i) => i.kind === 'workout');
    expect(items.map((i) => i.weekday).sort()).toEqual([1, 5]);
    expect(items[0]).toMatchObject({ hour: 17, minute: 30 });
    expect(buildReminderSchedule(all(), { ...ctx, workoutWeekdays: [] }, NOW).some((i) => i.kind === 'workout')).toBe(false);
  });
  it('stand weekdays only emits Monday to Friday entries', () => {
    const items = buildReminderSchedule(all({ stand: { on: true, intervalMin: 120, start: '09:00', end: '13:00', weekdaysOnly: true } }), ctx, NOW).filter((i) => i.kind === 'stand');
    expect(items).toHaveLength(15);
    expect(items.every((i) => i.weekday !== undefined && i.weekday <= 5)).toBe(true);
  });
  it('daily allows at most two distinct valid times', () => {
    const items = buildReminderSchedule(all({ daily: { on: true, times: ['19:00', '19:00', 'x', '12:00', '20:00'] } }), ctx, NOW).filter((i) => i.kind === 'daily');
    expect(items.map((i) => i.key).sort()).toEqual(['daily@1900']);
    const two = buildReminderSchedule(all({ daily: { on: true, times: ['12:00', '19:00'] } }), ctx, NOW).filter((i) => i.kind === 'daily');
    expect(two).toHaveLength(2);
  });
  it('a kind that is off produces nothing; a bad workout time too', () => {
    const items = buildReminderSchedule(all({ water: { on: false, intervalMin: 60, start: '08:00', end: '21:00' }, workout: { on: true, time: 'zz' } }), ctx, NOW);
    expect(items.some((i) => i.kind === 'water' || i.kind === 'workout')).toBe(false);
  });
  it('uses the default quiet hours when none are set', () => {
    const items = buildReminderSchedule({ master: true, water: { on: true, intervalMin: 120, start: '05:00', end: '23:00' } }, ctx, NOW);
    expect(items.every((i) => i.hour >= 7 && i.hour < 22)).toBe(true);
    expect(DEFAULT_REMINDERS.quiet.start).toBe('22:00');
  });
  it('is ordered by the next time due after now', () => {
    const items = buildReminderSchedule(all(), ctx, NOW);
    const times = items.map((i) => nextDueAt(i, NOW).getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });
});

describe('nextDueAt and dueBetween', () => {
  const daily: PlannedReminder = { key: 'daily@1900', id: 1, kind: 'daily', hour: 19, minute: 0, titleKey: 't', bodyKey: 'b' };
  const weekly: PlannedReminder = { key: 'workout@1-1730', id: 2, kind: 'workout', hour: 17, minute: 30, weekday: 1, titleKey: 't', bodyKey: 'b' };
  it('next due today when still ahead, else tomorrow; strictly after now', () => {
    expect(nextDueAt(daily, NOW)).toEqual(new Date(2031, 4, 15, 19, 0));
    expect(nextDueAt(daily, new Date(2031, 4, 15, 19, 0))).toEqual(new Date(2031, 4, 16, 19, 0));
    expect(nextDueAt(daily, new Date(2031, 4, 15, 23, 59))).toEqual(new Date(2031, 4, 16, 19, 0));
  });
  it('weekly entries wait for their weekday', () => {
    expect(nextDueAt(weekly, NOW)).toEqual(new Date(2031, 4, 19, 17, 30));
  });
  it('dueBetween spans midnight and month edges, excludes from, includes to', () => {
    const items = [daily, { ...daily, key: 'daily@0030', hour: 0, minute: 30 }, weekly];
    const r = dueBetween(items, new Date(2031, 4, 31, 18, 0), new Date(2031, 5, 2, 1, 0));
    expect(r.map((x) => x.at)).toEqual([new Date(2031, 4, 31, 19, 0), new Date(2031, 5, 1, 0, 30), new Date(2031, 5, 1, 19, 0), new Date(2031, 5, 2, 0, 30)]);
    expect(dueBetween([daily], new Date(2031, 4, 15, 19, 0), new Date(2031, 4, 15, 19, 0))).toEqual([]);
    expect(dueBetween([daily], new Date(2031, 4, 15, 18, 0), new Date(2031, 4, 15, 19, 0)).map((x) => x.at)).toEqual([new Date(2031, 4, 15, 19, 0)]);
    expect(dueBetween([daily], NOW, new Date(2031, 4, 14))).toEqual([]);
  });
  it('dueBetween catches the weekly workout on its day', () => {
    const r = dueBetween([weekly], new Date(2031, 4, 15), new Date(2031, 4, 27));
    expect(r.map((x) => x.at)).toEqual([new Date(2031, 4, 19, 17, 30), new Date(2031, 4, 26, 17, 30)]);
  });
});

describe('thinToBudget', () => {
  const heavy = (): PlannedReminder[] => buildReminderSchedule(all({
    water: { on: true, intervalMin: 30, start: '07:00', end: '21:30' },
    stand: { on: true, intervalMin: 30, start: '09:00', end: '17:00', weekdaysOnly: true },
  }), ctx, NOW);
  it('leaves a schedule under the limit untouched', () => {
    const items = buildReminderSchedule(all(), ctx, NOW);
    const r = thinToBudget(items);
    expect(r.items).toBe(items);
    expect(r.thinned).toEqual([]);
  });
  it('thins water first, then stand, and never drops daily or workout', () => {
    const items = heavy();
    expect(items.length).toBeGreaterThan(REMINDER_BUDGET);
    const r = thinToBudget(items);
    expect(r.items.length).toBeLessThanOrEqual(REMINDER_BUDGET);
    expect(r.thinned[0]).toBe('water');
    expect(r.items.filter((i) => i.kind === 'daily')).toHaveLength(1);
    expect(r.items.filter((i) => i.kind === 'workout')).toHaveLength(3);
    expect(new Set(r.items.map((i) => i.id)).size).toBe(r.items.length);
  });
  it('turns weekday stand reminders into daily ones as the last resort', () => {
    const r = thinToBudget(heavy(), 25);
    expect(r.thinned).toEqual(expect.arrayContaining(['water', 'stand']));
    const stand = r.items.filter((i) => i.kind === 'stand');
    expect(stand.every((i) => i.weekday === undefined)).toBe(true);
    expect(new Set(stand.map((i) => i.key)).size).toBe(stand.length);
  });
  it('hard cap: even an extreme limit is met, keeping daily and workout longest', () => {
    const r = thinToBudget(heavy(), 4);
    expect(r.items.length).toBeLessThanOrEqual(4);
    expect(r.capped).toBeGreaterThan(0);
    expect(r.items.some((i) => i.kind === 'daily')).toBe(true);
    expect(r.items.some((i) => i.kind === 'workout')).toBe(true);
    expect(r.items.some((i) => i.kind === 'water' || i.kind === 'stand')).toBe(false);
    expect(thinToBudget(heavy(), 1).items).toHaveLength(1);
    expect(thinToBudget(heavy(), 1).items[0].kind).toBe('daily');
  });
  it('thins by time slot: weekday-only stand 09:00-17:00 every 30 min plus hourly water stays within budget and keeps whole slots', () => {
    const items = buildReminderSchedule(all({
      water: { on: true, intervalMin: 60, start: '08:00', end: '21:00' },
      stand: { on: true, intervalMin: 30, start: '09:00', end: '17:00', weekdaysOnly: true },
    }), ctx, NOW);
    expect(items.length).toBeGreaterThan(REMINDER_BUDGET);
    const r = thinToBudget(items);
    expect(r.items.length).toBeLessThanOrEqual(REMINDER_BUDGET);
    const stand = r.items.filter((i) => i.kind === 'stand' && i.weekday !== undefined);
    const bySlot = new Map<number, Set<number | undefined>>();
    stand.forEach((i) => bySlot.set(i.hour * 60 + i.minute, (bySlot.get(i.hour * 60 + i.minute) || new Set()).add(i.weekday)));
    bySlot.forEach((days) => expect(days.size).toBe(5)); // a slot is kept for all weekdays or dropped for all
  });
  it('everyOther drops whole slots across weekdays', () => {
    const items = buildReminderSchedule(all({
      water: { on: false, intervalMin: 60, start: '08:00', end: '21:00' },
      stand: { on: true, intervalMin: 60, start: '09:00', end: '12:00', weekdaysOnly: true },
      daily: { on: false, times: [] }, workout: { on: false, time: '17:30' }, meal: { on: false, leadMin: 0 },
    }), ctx, NOW);
    expect(items).toHaveLength(20); // 4 slots x 5 weekdays
    const r = thinToBudget(items, 10);
    expect(r.items.map((i) => i.hour).sort((a, b) => a - b)).toEqual([9, 9, 9, 9, 9, 11, 11, 11, 11, 11]);
    expect(r.capped).toBe(0);
  });
  it('reports capped = 0 when nothing was dropped', () => {
    expect(thinToBudget(buildReminderSchedule(all(), ctx, NOW)).capped).toBe(0);
  });
  it('does not flag kinds that were not present', () => {
    const items = buildReminderSchedule(all({ water: { on: false, intervalMin: 60, start: '08:00', end: '21:00' }, stand: { on: false, intervalMin: 60, start: '09:00', end: '17:00' } }), ctx, NOW);
    expect(thinToBudget(items, 1).thinned).toEqual([]);
  });
});
