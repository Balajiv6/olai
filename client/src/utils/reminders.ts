import type { MealSlot, ReminderSettings } from '../types';
import { DEFAULT_REMINDERS, REMINDER_BUDGET } from '../constants/fitness';
import { addDays, hhmmToMinutes, isoWeekday } from './fitnessHub';

export type ReminderKind = 'water' | 'stand' | 'daily' | 'workout' | 'meal';

export interface PlannedReminder {
  /** Stable text key, e.g. `water@0900`, `workout@1-1730`, `meal:<id>`. */
  key: string;
  /** Stable positive int32 derived from `key`. */
  id: number;
  kind: ReminderKind;
  hour: number;
  minute: number;
  /** ISO weekday 1-7; absent = every day. */
  weekday?: number;
  titleKey: string;
  bodyKey: string;
  params?: Record<string, string>;
}

export interface ReminderContext { meals: MealSlot[]; workoutWeekdays: number[]; workoutNames?: string[] }

const TEXT: Record<ReminderKind, { titleKey: string; bodyKey: string }> = {
  water: { titleKey: 'fitnessHub.notifWaterTitle', bodyKey: 'fitnessHub.notifWaterBody' },
  stand: { titleKey: 'fitnessHub.notifStandTitle', bodyKey: 'fitnessHub.notifStandBody' },
  daily: { titleKey: 'fitnessHub.notifDailyTitle', bodyKey: 'fitnessHub.notifDailyBody' },
  workout: { titleKey: 'fitnessHub.notifWorkoutTitle', bodyKey: 'fitnessHub.notifWorkoutBody' },
  meal: { titleKey: 'fitnessHub.notifMealTitle', bodyKey: 'fitnessHub.notifMealBody' },
};

const p2 = (n: number) => String(n).padStart(2, '0');
const hhmm = (min: number) => `${p2(Math.floor(min / 60))}${p2(min % 60)}`;

/** FNV-1a 32 bit masked to 31 bits (positive int32), linear probing against `used`. */
export function reminderId(key: string, used: Set<number> = new Set()): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let id = (h & 0x7fffffff) || 1;
  while (used.has(id)) id = id >= 0x7fffffff ? 1 : id + 1;
  return id;
}

/** Minutes of the day from `start` to `end` inclusive, every `intervalMin`. A bad interval or window gives just the start. */
export function expandTimes(start: string, end: string, intervalMin: number): number[] {
  const s = hhmmToMinutes(start);
  const e = hhmmToMinutes(end);
  if (s === null) return [];
  if (e === null || e < s || !Number.isFinite(intervalMin) || intervalMin <= 0) return [s];
  const out: number[] = [];
  for (let m = s; m <= e; m += Math.floor(intervalMin)) out.push(m);
  return out;
}

/** Is the minute of day inside the quiet window (start inclusive, end exclusive; the window may cross midnight)? */
export function inQuiet(minuteOfDay: number, quiet: { start: string; end: string } | undefined): boolean {
  const s = hhmmToMinutes(quiet?.start);
  const e = hhmmToMinutes(quiet?.end);
  if (s === null || e === null || s === e) return false;
  return s < e ? minuteOfDay >= s && minuteOfDay < e : minuteOfDay >= s || minuteOfDay < e;
}

/** ISO weekday (1 Mon .. 7 Sun) to Capacitor weekday (1 Sun .. 7 Sat). */
export function toCapacitorWeekday(iso: number): number {
  return (iso % 7) + 1;
}

type Draft = Omit<PlannedReminder, 'id'>;

/** The reminders the settings produce: pure and deterministic (ordered by the next time each one is due after `now`). */
export function buildReminderSchedule(settings: ReminderSettings | undefined, ctx: ReminderContext, now: Date): PlannedReminder[] {
  if (!settings?.master) return [];
  const quiet = settings.quiet ?? DEFAULT_REMINDERS.quiet;
  const drafts: Draft[] = [];
  const add = (d: Draft) => { if (!inQuiet(d.hour * 60 + d.minute, quiet)) drafts.push(d); };
  const at = (min: number) => ({ hour: Math.floor(min / 60), minute: min % 60 });

  const w = settings.water;
  if (w?.on) expandTimes(w.start, w.end, w.intervalMin).forEach((m) => add({ key: `water@${hhmm(m)}`, kind: 'water', ...at(m), ...TEXT.water }));

  const s = settings.stand;
  if (s?.on) {
    expandTimes(s.start, s.end, s.intervalMin).forEach((m) => {
      if (s.weekdaysOnly) [1, 2, 3, 4, 5].forEach((wd) => add({ key: `stand@${wd}-${hhmm(m)}`, kind: 'stand', ...at(m), weekday: wd, ...TEXT.stand }));
      else add({ key: `stand@${hhmm(m)}`, kind: 'stand', ...at(m), ...TEXT.stand });
    });
  }

  const d = settings.daily;
  if (d?.on) {
    Array.from(new Set(d.times)).slice(0, 2).forEach((t) => {
      const m = hhmmToMinutes(t);
      if (m !== null) add({ key: `daily@${hhmm(m)}`, kind: 'daily', ...at(m), ...TEXT.daily });
    });
  }

  const wk = settings.workout;
  const wkMin = hhmmToMinutes(wk?.time);
  if (wk?.on && wkMin !== null) {
    Array.from(new Set(ctx.workoutWeekdays)).filter((n) => n >= 1 && n <= 7).sort((a, b) => a - b)
      .forEach((wd) => add({ key: `workout@${wd}-${hhmm(wkMin)}`, kind: 'workout', ...at(wkMin), weekday: wd, ...TEXT.workout }));
  }

  const ml = settings.meal;
  if (ml?.on) {
    ctx.meals.forEach((meal) => {
      const t = hhmmToMinutes(meal.time);
      if (t === null) return;
      const m = t - Math.max(0, ml.leadMin || 0);
      if (m < 0) return;
      add({ key: `meal:${meal.id}`, kind: 'meal', ...at(m), ...TEXT.meal, params: { meal: meal.name } });
    });
  }

  const used = new Set<number>();
  const items = drafts.sort((a, b) => a.key.localeCompare(b.key)).map((dr) => {
    const id = reminderId(dr.key, used);
    used.add(id);
    return { ...dr, id };
  });
  return items.sort((a, b) => nextDueAt(a, now).getTime() - nextDueAt(b, now).getTime() || a.key.localeCompare(b.key));
}

const matchesDay = (item: PlannedReminder, d: Date) => item.weekday === undefined || item.weekday === isoWeekday(d);

/** The first moment strictly after `now` at which the reminder fires. */
export function nextDueAt(item: PlannedReminder, now: Date): Date {
  for (let i = 0; i <= 8; i += 1) {
    const day = addDays(now, i);
    if (!matchesDay(item, day)) continue;
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), item.hour, item.minute);
    if (at.getTime() > now.getTime()) return at;
  }
  const fallback = addDays(now, 8);
  return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate(), item.hour, item.minute);
}

/** Every firing with `from < at <= to`, oldest first (used by the web engine and its catch-up). */
export function dueBetween(items: PlannedReminder[], from: Date, to: Date): { item: PlannedReminder; at: Date }[] {
  const out: { item: PlannedReminder; at: Date }[] = [];
  if (to.getTime() <= from.getTime()) return out;
  for (let day = new Date(from.getFullYear(), from.getMonth(), from.getDate()); day.getTime() <= to.getTime(); day = addDays(day, 1)) {
    items.forEach((item) => {
      if (!matchesDay(item, day)) return;
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), item.hour, item.minute);
      if (at.getTime() > from.getTime() && at.getTime() <= to.getTime()) out.push({ item, at });
    });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime() || a.item.key.localeCompare(b.item.key));
}

const slotOf = (i: PlannedReminder) => i.hour * 60 + i.minute;

/** Drops every second TIME SLOT of a kind (whole slots, across all weekdays), so weekday-only reminders keep an even rhythm. */
const everyOther = (items: PlannedReminder[], kind: ReminderKind): PlannedReminder[] => {
  const slots = Array.from(new Set(items.filter((i) => i.kind === kind).map(slotOf))).sort((a, b) => a - b);
  const drop = new Set(slots.filter((_, i) => i % 2 === 1));
  if (drop.size === 0) return items;
  return items.filter((i) => !(i.kind === kind && drop.has(slotOf(i))));
};

/** Kinds in the order they are dropped by the final hard cap (first = dropped first, last = kept longest). */
const DROP_ORDER: ReminderKind[] = ['water', 'stand', 'meal', 'workout', 'daily'];

/** Hard cap: removes items of the lowest-priority kinds first (latest in the day first) until `limit` is met. */
function hardCap(items: PlannedReminder[], limit: number): PlannedReminder[] {
  if (items.length <= limit) return items;
  const rank = (k: ReminderKind) => DROP_ORDER.indexOf(k);
  const order = [...items].sort((a, b) => rank(a.kind) - rank(b.kind) || slotOf(b) - slotOf(a) || b.key.localeCompare(a.key));
  const drop = new Set(order.slice(0, items.length - Math.max(0, limit)).map((i) => i.key));
  return items.filter((i) => !drop.has(i.key));
}

/**
 * Brings the schedule under the platform budget, in this order: space out water (twice), space out stand (twice), turn weekday-only stand
 * reminders into daily ones, then a hard cap that drops water, stand, meal, workout, daily in that order. `thinned` says what was spaced out,
 * `capped` how many reminders the hard cap dropped.
 */
export function thinToBudget(input: PlannedReminder[], limit: number = REMINDER_BUDGET): { items: PlannedReminder[]; thinned: ReminderKind[]; capped: number } {
  let items = input;
  const thinned = new Set<ReminderKind>();
  const steps: (() => PlannedReminder[])[] = [
    () => everyOther(items, 'water'), () => everyOther(items, 'water'),
    () => everyOther(items, 'stand'), () => everyOther(items, 'stand'),
    () => {
      const seen = new Set<string>();
      return items.flatMap((i) => {
        if (i.kind !== 'stand' || i.weekday === undefined) return [i];
        const k = `${i.hour}:${i.minute}`;
        if (seen.has(k)) return [];
        seen.add(k);
        return [{ ...i, key: `stand@${hhmm(i.hour * 60 + i.minute)}`, weekday: undefined }];
      });
    },
  ];
  const kinds: ReminderKind[] = ['water', 'water', 'stand', 'stand', 'stand'];
  for (let n = 0; n < steps.length && items.length > limit; n += 1) {
    const next = steps[n]();
    if (next.length !== items.length || next.some((x, i) => x !== items[i])) thinned.add(kinds[n]);
    items = next;
  }
  const before = items.length;
  items = hardCap(items, limit);
  const capped = before - items.length;
  if (items === input) return { items, thinned: [], capped: 0 };
  const used = new Set<number>();
  items = items.map((i) => {
    const id = reminderId(i.key, used);
    used.add(id);
    return id === i.id ? i : { ...i, id };
  });
  return { items, thinned: Array.from(thinned), capped };
}
