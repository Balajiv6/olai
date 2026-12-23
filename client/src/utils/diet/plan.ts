/**
 * Plan helpers: which plan day applies to a date, effective-dated daily targets, the per-set workout log and the
 * cardio progression. Dates are local `YYYY-MM-DD` keys; `today` is always a parameter. Pure functions.
 */
import type { CardioWeek, DietPlan, DietTargetChange, PlanDay, TrainingDay, TrainingPlan, WorkoutSetLog } from '../../types';
import { daysBetween, isoWeekday, parseDayKey } from '../fitnessHub';

export const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const MAX_TARGET_CHANGES = 400;
export const MAX_LOG_ENTRIES = 20000;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Index of the plan day for `key`: Day 1 = Monday when `mapping` is `weekday` (default), else rotating from `cycleStart`. -1 without days. */
export function planDayIndex(diet: Pick<DietPlan, 'days' | 'mapping' | 'cycleStart'> | undefined, key: string): number {
  const n = diet?.days?.length ?? 0;
  if (n === 0 || !DAY_KEY.test(key)) return -1;
  if (diet?.mapping === 'rotate') {
    const start = diet.cycleStart && DAY_KEY.test(diet.cycleStart) ? diet.cycleStart : key;
    return mod(daysBetween(start, key), n);
  }
  return mod(isoWeekday(parseDayKey(key)) - 1, n);
}

export function planDayFor(diet: DietPlan | undefined, key: string): PlanDay | undefined {
  const i = planDayIndex(diet, key);
  return i < 0 ? undefined : diet?.days[i];
}

/** Targets in force on `key`: the latest change whose `from` is on or before it; undefined before the first one. */
export function targetsForDay(history: DietTargetChange[] | undefined, key: string): DietTargetChange | undefined {
  let best: DietTargetChange | undefined;
  for (const h of history || []) if (h.from <= key && (!best || h.from > best.from)) best = h;
  return best;
}

/** Adds a change (replacing one with the same `from`), sorted, capped to the newest `MAX_TARGET_CHANGES`. Earlier days are untouched. */
export function withTargetChange(history: DietTargetChange[] | undefined, change: DietTargetChange): DietTargetChange[] {
  const rest = (history || []).filter((h) => h.from !== change.from);
  return [...rest, change].sort((a, b) => a.from.localeCompare(b.from)).slice(-MAX_TARGET_CHANGES);
}

/** Copy of a day with fresh ids, inserted after the original. */
export function duplicateDay(days: PlanDay[], index: number, makeId: () => string): PlanDay[] {
  const src = days[index];
  if (!src) return days;
  const copy: PlanDay = { ...src, id: makeId(), meals: src.meals.map((m) => ({ ...m, id: makeId(), items: m.items.map((it) => ({ ...it })) })) };
  return [...days.slice(0, index + 1), copy, ...days.slice(index + 1)];
}

/** Scales every item of each day so the day total is about `targetKcal` (factor 0.5-2, grams rounded to 5 g, at least 5 g). */
export function scaleDays(days: PlanDay[], dayKcal: (d: PlanDay) => number, targetKcal: number): PlanDay[] {
  if (!(targetKcal > 0)) return days;
  return days.map((d) => {
    const total = dayKcal(d);
    if (!(total > 0)) return d;
    const f = Math.min(2, Math.max(0.5, targetKcal / total));
    return { ...d, meals: d.meals.map((m) => ({ ...m, items: m.items.map((it) => ({ ...it, grams: Math.max(5, Math.round((it.grams * f) / 5) * 5) })) })) };
  });
}

/* ------------------------------------------------------------------ training */

export function trainingDaysFor(training: TrainingPlan | undefined, key: string): TrainingDay[] {
  if (!training || !DAY_KEY.test(key)) return [];
  const wd = isoWeekday(parseDayKey(key));
  return training.days.filter((d) => d.weekdays.includes(wd));
}

/** Cardio week in force on `key` (week 1 starts on `cardioStart`; after the last week the last one stays); null before the start or without one. */
export function cardioFor(training: TrainingPlan | undefined, key: string): { week: CardioWeek; index: number } | null {
  const weeks = [...(training?.cardio || [])].sort((a, b) => a.week - b.week);
  if (weeks.length === 0 || !DAY_KEY.test(key)) return null;
  const start = training?.cardioStart && DAY_KEY.test(training.cardioStart) ? training.cardioStart : null;
  if (!start) return { week: weeks[0], index: 0 };
  const diff = daysBetween(start, key);
  if (diff < 0) return null;
  const index = Math.min(weeks.length - 1, Math.floor(diff / 7));
  return { week: weeks[index], index };
}

const same = (e: WorkoutSetLog, date: string, dayId: string, exerciseId: string, set: number) =>
  e.date === date && e.dayId === dayId && e.exerciseId === exerciseId && e.set === set;

/** Set numbers (1-based) ticked done on `date` for one exercise of a training day. */
export function setsDone(log: WorkoutSetLog[] | undefined, date: string, dayId: string, exerciseId: string): Set<number> {
  return new Set((log || []).filter((e) => e.done && e.date === date && e.dayId === dayId && e.exerciseId === exerciseId).map((e) => e.set));
}

/**
 * Ticks or unticks one set. The exercise name is copied into the entry, so renaming or deleting the exercise later never
 * changes what was logged. Keeps the newest `MAX_LOG_ENTRIES` entries. Returns a new array.
 */
export function toggleSet(
  log: WorkoutSetLog[] | undefined,
  entry: { date: string; dayId: string; exerciseId: string; exercise: string; set: number; weightKg?: number; reps?: number },
): WorkoutSetLog[] {
  const list = log || [];
  const exists = list.some((e) => e.done && same(e, entry.date, entry.dayId, entry.exerciseId, entry.set));
  const rest = list.filter((e) => !same(e, entry.date, entry.dayId, entry.exerciseId, entry.set));
  if (exists) return rest;
  const next = [...rest, { ...entry, done: true }];
  if (next.length <= MAX_LOG_ENTRIES) return next;
  return [...next].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_LOG_ENTRIES);
}

/** Done and total sets of a training day on `date`. */
export function sessionProgress(log: WorkoutSetLog[] | undefined, date: string, day: TrainingDay): { done: number; total: number } {
  const total = day.exercises.reduce((n, e) => n + Math.max(0, e.sets), 0);
  const done = day.exercises.reduce((n, e) => n + [...setsDone(log, date, day.id, e.id)].filter((s) => s >= 1 && s <= e.sets).length, 0);
  return { done, total };
}

/** Seconds as `m:ss` (or `s` under a minute) for the rest column. */
export function formatRest(sec: number | undefined): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '';
  const s = Math.round(sec);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
