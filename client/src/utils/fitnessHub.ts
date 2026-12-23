import type { FitnessDayLog, FitnessEntry, FitnessPrefs, MealSlot, WalkSession, WorkoutPlan } from '../types';
import { FITNESS_LOG_KEEP_DAYS, STREAK_MIN_SCORE, WEIGHT_FORECAST_DAYS } from '../constants/fitness';
import { dietAdherence, eatenKcal, type CalorieProfile } from './nutrition/calories';
import type { ActivityLevel } from './nutrition/formulas';
import { inToCm } from './fitnessCalc';
import { valueForMonth } from './planHistory';

/* ------------------------------------------------------------------ dates (always local, never toISOString) */

const p2 = (n: number) => String(n).padStart(2, '0');

/** Local `YYYY-MM-DD` from date parts. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

/** Local midnight of a `YYYY-MM-DD` key. */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Calendar-day arithmetic that survives DST (adds days to the date part, not milliseconds). */
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** ISO weekday: 1 = Monday .. 7 = Sunday. */
export function isoWeekday(d: Date): number {
  return d.getDay() === 0 ? 7 : d.getDay();
}

/** Monday..Sunday keys of the ISO week containing `today`. */
export function weekKeys(today: Date): string[] {
  const monday = addDays(today, -(isoWeekday(today) - 1));
  return Array.from({ length: 7 }, (_, i) => dayKey(addDays(monday, i)));
}

/** Whole calendar days from key `a` to key `b` (DST safe). */
export function daysBetween(a: string, b: string): number {
  const pa = parseDayKey(a);
  const pb = parseDayKey(b);
  return Math.round((Date.UTC(pb.getFullYear(), pb.getMonth(), pb.getDate()) - Date.UTC(pa.getFullYear(), pa.getMonth(), pa.getDate())) / 86400000);
}

/** Day key of a stored entry date: date-only strings as they are, timestamps in local time. */
export function entryKey(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : dayKey(new Date(date));
}

export function hhmmToMinutes(hhmm: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h > 23 || mi > 59 ? null : h * 60 + mi;
}

const WEEKDAY_NAMES: Record<string, number> = {
  monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7,
  mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7,
};

/** English weekday name (legacy `dayOfWeek`) to ISO 1-7, `undefined` when not recognised. */
export function parseLegacyWeekday(name?: string): number | undefined {
  return name ? WEEKDAY_NAMES[name.trim().toLowerCase()] : undefined;
}

/* ------------------------------------------------------------------ profile */

export interface ResolvedProfile extends Partial<Omit<CalorieProfile, 'activity'>> { activity?: ActivityLevel }

function ageFrom(birthDate: string, today: Date): number | undefined {
  const b = parseDayKey(birthDate.slice(0, 10));
  if (Number.isNaN(b.getTime())) return undefined;
  let age = today.getFullYear() - b.getFullYear();
  if (today.getMonth() < b.getMonth() || (today.getMonth() === b.getMonth() && today.getDate() < b.getDate())) age -= 1;
  return age > 0 ? age : undefined;
}

/** Preferences win; otherwise the latest measurement supplies height (inches to cm), age, gender, weight and body fat. */
export function resolveProfile(prefs: FitnessPrefs | undefined, entries: FitnessEntry[], today: Date): ResolvedProfile {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const last = <K extends keyof FitnessEntry>(k: K) => [...sorted].reverse().find((e) => typeof e[k] === 'number' && (e[k] as number) > 0)?.[k] as number | undefined;
  const p = prefs?.profile;
  const gender = [...sorted].reverse().find((e) => e.gender)?.gender;
  const heightIn = last('height');
  const out: ResolvedProfile = {
    sex: p?.sex ?? gender,
    age: (p?.birthDate ? ageFrom(p.birthDate, today) : undefined) ?? last('age'),
    heightCm: p?.heightCm ?? (heightIn !== undefined ? Math.round(inToCm(heightIn) * 10) / 10 : undefined),
    weightKg: last('weight'),
    bodyFatPct: last('bodyFat'),
    activity: p?.activity,
  };
  (Object.keys(out) as (keyof ResolvedProfile)[]).forEach((k) => { if (out[k] === undefined) delete out[k]; });
  return out;
}

/* ------------------------------------------------------------------ steps */

export type StepsSource = 'health' | 'manual' | 'walks' | 'none';

/** One rule for the day's steps: Health total when present, else manual total plus walk sessions (never walks on top of Health). */
export function stepsForDay(day: FitnessDayLog | undefined, sessions: WalkSession[], key: string): { steps: number; source: StepsSource } {
  if (typeof day?.healthSteps === 'number') return { steps: day.healthSteps, source: 'health' };
  const todays = sessions.filter((s) => dayKey(new Date(s.startTime)) === key);
  const walks = todays.reduce((n, s) => n + (s.healthKitSteps ?? s.steps ?? 0), 0);
  const manual = typeof day?.steps === 'number' ? day.steps : undefined;
  if (manual !== undefined) return { steps: manual + walks, source: 'manual' };
  return { steps: walks, source: todays.length > 0 ? 'walks' : 'none' };
}

/* ------------------------------------------------------------------ workout schedule */

export interface PlannedWorkout { planId: string; dayId: string; name: string; exercises: number }
type WeekSchedule = Record<1 | 2 | 3 | 4 | 5 | 6 | 7, PlannedWorkout[]>;

/** Valid ISO weekdays of a workout day: `weekdays`, else the legacy English `dayOfWeek`, else none. */
export function weekdaysOf(day: { weekdays?: number[]; dayOfWeek?: string }): number[] {
  const own = (day.weekdays || []).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
  if (own.length > 0) return Array.from(new Set(own)).sort((a, b) => a - b);
  const legacy = parseLegacyWeekday(day.dayOfWeek);
  return legacy ? [legacy] : [];
}

export function buildWeekSchedule(plans: WorkoutPlan[]): WeekSchedule {
  const out: WeekSchedule = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  plans.forEach((plan) => (plan.workoutDays || []).forEach((day) => {
    weekdaysOf(day).forEach((wd) => out[wd as 1].push({ planId: plan.id, dayId: day.id, name: day.name || plan.planName, exercises: (day.exercises || []).length }));
  }));
  return out;
}

export function plannedForDate(plans: WorkoutPlan[], date: Date): PlannedWorkout[] {
  return buildWeekSchedule(plans)[isoWeekday(date) as 1];
}

export function unscheduledDays(plans: WorkoutPlan[]): PlannedWorkout[] {
  return plans.flatMap((plan) => (plan.workoutDays || [])
    .filter((d) => weekdaysOf(d).length === 0)
    .map((d) => ({ planId: plan.id, dayId: d.id, name: d.name || plan.planName, exercises: (d.exercises || []).length })));
}

export const isWorkoutDone = (day: FitnessDayLog | undefined, w: { planId: string; dayId: string }): boolean =>
  (day?.workouts || []).some((x) => x.planId === w.planId && x.dayId === w.dayId);

/* ------------------------------------------------------------------ day progress and streak */

export interface RingValue { value: number; target: number | null; fraction: number | null }
export interface DayProgressInput {
  steps: number; stepGoal: number | null;
  waterMl: number; waterTarget: number | null;
  eatenKcal: number; kcalTarget: number | null; mealsExist: boolean; adherence: number | null;
  workoutPlanned: boolean; workoutDone: boolean;
}
export interface DayProgress {
  steps: RingValue; water: RingValue;
  calories: RingValue & { over: boolean; overBy: number };
  workout: { fraction: number | null; planned: boolean; done: boolean };
  score: number | null;
}

const frac = (value: number, target: number | null): number | null => (target && target > 0 ? Math.max(0, value) / target : null);

/** Fractions per ring (uncapped, for display) and the day score: mean of the enabled targets, each capped at 1. */
export function dayProgress(i: DayProgressInput): DayProgress {
  const steps = { value: i.steps, target: i.stepGoal, fraction: frac(i.steps, i.stepGoal) };
  const water = { value: i.waterMl, target: i.waterTarget, fraction: frac(i.waterMl, i.waterTarget) };
  const calFraction = frac(i.eatenKcal, i.kcalTarget);
  const overBy = i.kcalTarget && calFraction !== null && calFraction > 1.1 ? Math.round(i.eatenKcal - i.kcalTarget) : 0;
  const calories = { value: i.eatenKcal, target: i.kcalTarget, fraction: calFraction, over: overBy > 0, overBy };
  const workout = { fraction: i.workoutPlanned ? (i.workoutDone ? 1 : 0) : null, planned: i.workoutPlanned, done: i.workoutDone };

  const parts: number[] = [];
  if (steps.fraction !== null) parts.push(Math.min(1, steps.fraction));
  if (water.fraction !== null) parts.push(Math.min(1, water.fraction));
  if (calFraction !== null && (i.mealsExist || i.eatenKcal > 0)) {
    parts.push(i.mealsExist && i.adherence !== null ? Math.min(1, i.adherence / 100) : Math.min(1, calFraction));
  }
  if (workout.fraction !== null) parts.push(workout.fraction);
  const score = parts.length === 0 ? null : Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
  return { steps, water, calories, workout, score };
}

/**
 * Consecutive past days (ending yesterday) whose score is at least `STREAK_MIN_SCORE`; today adds one once met and never breaks
 * the streak while in progress. Days without any log are misses; counting starts at the first logged day.
 */
export function streak(logsByDay: Record<string, unknown> | undefined, today: Date, isDayMet: (key: string) => boolean): number {
  const keys = Object.keys(logsByDay || {}).sort();
  if (keys.length === 0) return 0;
  const first = keys[0];
  const todayKey = dayKey(today);
  let n = 0;
  for (let back = 1; back <= FITNESS_LOG_KEEP_DAYS; back += 1) {
    const k = dayKey(addDays(today, -back));
    if (k < first || !(k in (logsByDay || {})) || !isDayMet(k)) break;
    n += 1;
  }
  if (todayKey in (logsByDay || {}) && isDayMet(todayKey)) n += 1;
  return n;
}

/** Drops detail older than `keep` days; returns the same object when nothing is pruned. */
export function pruneFitnessLog(log: Record<string, FitnessDayLog> | undefined, today: Date, keep = FITNESS_LOG_KEEP_DAYS): Record<string, FitnessDayLog> {
  const src = log || {};
  const cut = dayKey(addDays(today, -keep));
  const old = Object.keys(src).filter((k) => k < cut);
  if (old.length === 0) return src;
  return Object.fromEntries(Object.entries(src).filter(([k]) => k >= cut));
}

/** Score a stored day against the user's targets (used for the streak, week summary and water/step goals). */
export interface DayContext {
  log: Record<string, FitnessDayLog> | undefined; sessions: WalkSession[]; plans: WorkoutPlan[]; meals: MealSlot[];
  stepGoal: number | null; waterTarget: number | null; kcalTarget: number | null;
  /** Step goal of a given day (`YYYY-MM-DD`) when the goal changed over time; missing = `stepGoal` for every day. */
  stepGoalFor?: (key: string) => number | null;
  /** Meals planned on a given day when they differ by day (diet plan); missing = `meals` for every day. */
  mealsFor?: (key: string) => MealSlot[];
}
const goalOf = (ctx: DayContext, key: string): number | null => (ctx.stepGoalFor ? ctx.stepGoalFor(key) : ctx.stepGoal);
const mealsOf = (ctx: DayContext, key: string): MealSlot[] => (ctx.mealsFor ? ctx.mealsFor(key) : ctx.meals);

/** Daily step goal on a day: the effective-dated `stepsPerDayHistory` over the stored `stepsPerDay`, else the default. */
export function stepGoalForDay(targets: FitnessPrefs['targets'] | undefined, key: string, fallback: number): number {
  return valueForMonth(targets?.stepsPerDay ?? fallback, targets?.stepsPerDayHistory, key.slice(0, 7));
}
export function progressForKey(ctx: DayContext, key: string): DayProgress & { adherence: number | null } {
  const day = ctx.log?.[key];
  const date = parseDayKey(key);
  const planned = plannedForDate(ctx.plans, date);
  const done = (day?.workouts || []).length > 0 && planned.some((w) => isWorkoutDone(day, w));
  const meals = mealsOf(ctx, key);
  const adherence = dietAdherence({ meals, done: day?.mealsDone || [], extraKcal: day?.extraKcal, targetKcal: ctx.kcalTarget });
  const p = dayProgress({
    steps: stepsForDay(day, ctx.sessions, key).steps, stepGoal: goalOf(ctx, key),
    waterMl: day?.waterMl || 0, waterTarget: ctx.waterTarget,
    eatenKcal: eatenKcal(meals, day?.mealsDone || [], day?.extraKcal), kcalTarget: ctx.kcalTarget,
    mealsExist: meals.length > 0, adherence,
    workoutPlanned: planned.length > 0, workoutDone: done,
  });
  return { ...p, adherence };
}

export const isDayMetFor = (ctx: DayContext) => (key: string): boolean => (progressForKey(ctx, key).score ?? 0) >= STREAK_MIN_SCORE;

/* ------------------------------------------------------------------ weekly summary */

export interface WeeklySummary {
  avgSteps: number; stepGoalDays: number; workoutsDone: number; workoutsPlanned: number;
  dietAdherence: number | null; waterGoalDays: number; weightChangeKg: number | null;
  days: { key: string; steps: number; metGoal: boolean; future: boolean; hasData: boolean }[];
}

export function weeklySummary(today: Date, ctx: DayContext, entries: FitnessEntry[]): WeeklySummary {
  const keys = weekKeys(today);
  const todayKey = dayKey(today);
  const days = keys.map((key) => {
    const steps = stepsForDay(ctx.log?.[key], ctx.sessions, key).steps;
    const goal = goalOf(ctx, key);
    return { key, steps, metGoal: !!goal && steps >= goal, future: key > todayKey, hasData: steps > 0 };
  });
  const elapsed = days.filter((d) => !d.future);
  const avgSteps = elapsed.length ? Math.round(elapsed.reduce((n, d) => n + d.steps, 0) / elapsed.length) : 0;

  let workoutsDone = 0;
  let workoutsPlanned = 0;
  const adherences: number[] = [];
  let waterGoalDays = 0;
  keys.forEach((key) => {
    const planned = plannedForDate(ctx.plans, parseDayKey(key));
    workoutsPlanned += planned.length;
    if (key > todayKey) return;
    const day = ctx.log?.[key];
    workoutsDone += planned.filter((w) => isWorkoutDone(day, w)).length;
    if (ctx.waterTarget && (day?.waterMl || 0) >= ctx.waterTarget) waterGoalDays += 1;
    if (day) {
      const a = dietAdherence({ meals: mealsOf(ctx, key), done: day.mealsDone || [], extraKcal: day.extraKcal, targetKcal: ctx.kcalTarget });
      if (a !== null) adherences.push(a);
    }
  });

  const weighed = entries.filter((e) => e.weight && e.weight > 0).map((e) => ({ k: entryKey(e.date), w: e.weight as number })).sort((a, b) => a.k.localeCompare(b.k));
  const inWeek = weighed.filter((e) => e.k >= keys[0] && e.k <= keys[6]);
  const before = [...weighed].reverse().find((e) => e.k < keys[0]);
  let weightChangeKg: number | null = null;
  if (inWeek.length > 0) {
    const base = before ?? (inWeek.length > 1 ? inWeek[0] : undefined);
    if (base) weightChangeKg = Math.round((inWeek[inWeek.length - 1].w - base.w) * 10) / 10;
  }
  return {
    avgSteps, stepGoalDays: days.filter((d) => d.metGoal).length, workoutsDone, workoutsPlanned,
    dietAdherence: adherences.length ? Math.round(adherences.reduce((a, b) => a + b, 0) / adherences.length) : null,
    waterGoalDays, weightChangeKg, days,
  };
}

/* ------------------------------------------------------------------ weight projection */

export type WeightStatus = 'reached' | 'toward' | 'away' | 'flat' | 'insufficient' | 'none';
export interface WeightProjection {
  currentKg: number | null; startKg: number | null; targetKg: number | null; remainingKg: number | null;
  progressFraction: number; slopeKgPerWeek: number | null; etaDate: Date | null; status: WeightStatus; far?: boolean;
}
const MAX_ETA_DAYS = 730;

export function projectWeight(entries: FitnessEntry[], targets: FitnessPrefs['targets'] | undefined, today: Date): WeightProjection {
  const weighed = entries.filter((e) => e.weight && e.weight > 0).map((e) => ({ k: entryKey(e.date), w: e.weight as number })).sort((a, b) => a.k.localeCompare(b.k));
  const targetKg = targets?.weightKg && targets.weightKg > 0 ? targets.weightKg : null;
  const none: WeightProjection = { currentKg: null, startKg: null, targetKg, remainingKg: null, progressFraction: 0, slopeKgPerWeek: null, etaDate: null, status: 'none' };
  if (weighed.length === 0) return none;
  const currentKg = weighed[weighed.length - 1].w;
  const startKg = targets?.startWeightKg ?? weighed[0].w;
  if (targetKg === null) return { ...none, currentKg, startKg };
  const remainingKg = Math.round((targetKg - currentKg) * 100) / 100;
  const span = targetKg - startKg;
  const progressFraction = span === 0 ? (Math.abs(remainingKg) <= 0.1 ? 1 : 0) : Math.min(1, Math.max(0, (currentKg - startKg) / span));
  const base = { currentKg, startKg, targetKg, remainingKg, progressFraction, slopeKgPerWeek: null, etaDate: null };
  if (Math.abs(remainingKg) <= 0.1) return { ...base, progressFraction: 1, status: 'reached' };

  const todayKey = dayKey(today);
  const recent = weighed.filter((e) => daysBetween(e.k, todayKey) <= WEIGHT_FORECAST_DAYS && e.k <= todayKey);
  if (recent.length < 3 || daysBetween(recent[0].k, recent[recent.length - 1].k) < 7) return { ...base, status: 'insufficient' };

  const xs = recent.map((e) => daysBetween(recent[0].k, e.k));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = recent.reduce((a, b) => a + b.w, 0) / recent.length;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slopeKgPerWeek = den === 0 ? 0 : (xs.reduce((s, x, i) => s + (x - mx) * (recent[i].w - my), 0) / den) * 7;
  const slope = { ...base, slopeKgPerWeek: Math.round(slopeKgPerWeek * 100) / 100 };
  if (Math.abs(slopeKgPerWeek) < 0.05) return { ...slope, status: 'flat' };
  if (Math.sign(slopeKgPerWeek) !== Math.sign(remainingKg)) return { ...slope, status: 'away' };
  const days = Math.ceil((remainingKg / slopeKgPerWeek) * 7);
  if (days > MAX_ETA_DAYS) return { ...slope, status: 'toward', far: true };
  return { ...slope, status: 'toward', etaDate: addDays(today, days) };
}

/* ------------------------------------------------------------------ assistant */

/** Share of the waking window already elapsed, 0..1 (window as minutes since midnight or `HH:mm`). */
export function expectedFraction(now: Date, windowStart: number | string, windowEnd: number | string): number {
  const s = typeof windowStart === 'string' ? hhmmToMinutes(windowStart) ?? 0 : windowStart;
  const e = typeof windowEnd === 'string' ? hhmmToMinutes(windowEnd) ?? 1440 : windowEnd;
  if (e <= s) return 1;
  return Math.min(1, Math.max(0, (now.getHours() * 60 + now.getMinutes() - s) / (e - s)));
}

export type CoachKind = 'setup' | 'workout' | 'water' | 'steps' | 'meal' | 'done' | 'idle';
export type CoachCta = 'targets' | 'workout' | 'drink' | 'walk' | 'meal';
export interface CoachInput {
  now: Date;
  hasTargets: boolean; hasProfile: boolean;
  workout: { planned: boolean; done: boolean; name?: string; time?: string };
  waterFraction: number | null;
  steps: { fraction: number | null; remaining: number };
  meals: { id: string; name: string; time?: string; done: boolean }[];
  allMet: boolean;
  window?: { start: string; end: string };
}
export interface CoachAction { kind: CoachKind; params: Record<string, string | number>; cta: CoachCta | null }

export const COACH_LAG = 0.2;
export const MEAL_GRACE_MIN = 30;
export const WORKOUT_LEAD_MIN = 60;

/** The single most useful next step, by fixed priority (see the design spec 19.4). */
export function nextBestAction(i: CoachInput): CoachAction {
  const w = i.window ?? { start: '08:00', end: '21:00' };
  const nowMin = i.now.getHours() * 60 + i.now.getMinutes();
  const expected = expectedFraction(i.now, w.start, w.end);

  if (!i.hasTargets && !i.hasProfile) return { kind: 'setup', params: {}, cta: 'targets' };
  if (i.workout.planned && !i.workout.done) {
    const at = hhmmToMinutes(i.workout.time ?? '17:30') ?? 17 * 60 + 30;
    if (nowMin >= at - WORKOUT_LEAD_MIN) return { kind: 'workout', params: { name: i.workout.name ?? '' }, cta: 'workout' };
  }
  if (i.waterFraction !== null && i.waterFraction < expected - COACH_LAG) return { kind: 'water', params: {}, cta: 'drink' };
  if (i.steps.fraction !== null && nowMin >= 12 * 60 && i.steps.fraction < expected - COACH_LAG) {
    return { kind: 'steps', params: { count: Math.max(0, Math.round(i.steps.remaining)) }, cta: 'walk' };
  }
  const meal = i.meals.find((m) => {
    const at = hhmmToMinutes(m.time);
    return at !== null && !m.done && nowMin >= at + MEAL_GRACE_MIN;
  });
  if (meal) return { kind: 'meal', params: { meal: meal.name }, cta: 'meal' };
  if (i.allMet) return { kind: 'done', params: {}, cta: null };
  return { kind: 'idle', params: {}, cta: null };
}

/* ------------------------------------------------------------------ display */

/** Litres with one decimal from 1000 ml, otherwise millilitres, in the given locale. */
export function formatVolume(ml: number, locale?: string): string {
  const safe = Number.isFinite(ml) ? ml : 0;
  try {
    return safe >= 1000
      ? new Intl.NumberFormat(locale, { style: 'unit', unit: 'liter', unitDisplay: 'short', maximumFractionDigits: 1 }).format(safe / 1000)
      : new Intl.NumberFormat(locale, { style: 'unit', unit: 'milliliter', unitDisplay: 'short', maximumFractionDigits: 0 }).format(safe);
  } catch {
    return safe >= 1000 ? `${Math.round(safe / 100) / 10} L` : `${Math.round(safe)} ml`;
  }
}

/** Immutable patch of one day in the log. */
export function patchDay(log: Record<string, FitnessDayLog> | undefined, key: string, patch: Partial<FitnessDayLog>): Record<string, FitnessDayLog> {
  return { ...(log || {}), [key]: { ...(log?.[key] || {}), ...patch } };
}

/** `HH:mm` as a short local clock string (`timeStyle: 'short'`). */
export function formatClock(hhmm: string | undefined, locale?: string): string {
  const m = hhmmToMinutes(hhmm);
  if (m === null) return hhmm || '';
  try {
    return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(2000, 0, 1, Math.floor(m / 60), m % 60));
  } catch {
    return hhmm || '';
  }
}

/** New plans with one workout day assigned to exactly `weekdays` (the legacy `dayOfWeek` hint is dropped once edited). */
export function withWeekdays(plans: WorkoutPlan[], planId: string, dayId: string, weekdays: number[]): WorkoutPlan[] {
  const clean = Array.from(new Set(weekdays.filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))).sort((a, b) => a - b);
  return plans.map((p) => (p.id !== planId ? p : {
    ...p,
    workoutDays: (p.workoutDays || []).map((d) => (d.id !== dayId ? d : { ...d, weekdays: clean, dayOfWeek: undefined })),
  }));
}

export interface HistoryCell { key: string; planned: boolean; done: boolean; future: boolean }

/** `weeks` rows of seven days (Mon-Sun), oldest first, the last row being the current week. */
export function workoutHistory(today: Date, log: Record<string, FitnessDayLog> | undefined, plans: WorkoutPlan[], weeks = 4): HistoryCell[][] {
  const todayKey = dayKey(today);
  return Array.from({ length: weeks }, (_, w) => {
    const monday = addDays(today, -(isoWeekday(today) - 1) - 7 * (weeks - 1 - w));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const key = dayKey(date);
      const planned = plannedForDate(plans, date);
      return { key, planned: planned.length > 0, done: planned.length > 0 && planned.every((x) => isWorkoutDone(log?.[key], x)), future: key > todayKey };
    });
  });
}
