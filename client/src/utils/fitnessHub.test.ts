import { describe, it, expect } from 'vitest';
import {
  dayKey, parseDayKey, addDays, isoWeekday, weekKeys, daysBetween, entryKey, hhmmToMinutes, parseLegacyWeekday, resolveProfile,
  stepsForDay, weekdaysOf, buildWeekSchedule, plannedForDate, unscheduledDays, isWorkoutDone, dayProgress, streak, pruneFitnessLog,
  progressForKey, isDayMetFor, weeklySummary, projectWeight, expectedFraction, nextBestAction, formatVolume, patchDay, formatClock, withWeekdays, workoutHistory,
  type CoachInput, type DayContext, type DayProgressInput,
} from './fitnessHub';
import type { FitnessDayLog, FitnessEntry, WalkSession, WorkoutPlan, MealSlot } from '../types';

// 2031-05-15 is a Thursday; its ISO week is Mon 12 .. Sun 18 May.
const TODAY = new Date(2031, 4, 15, 14, 0);

const walk = (start: Date, steps: number, healthKitSteps?: number): WalkSession => ({
  id: `w${start.getTime()}`, startTime: start.toISOString(), endTime: start.toISOString(), durationSec: 0, distanceKm: 0, avgPaceMinPerKm: 0, caloriesBurned: 0, steps, healthKitSteps, route: [],
});
const entry = (date: string, weight?: number, extra: Partial<FitnessEntry> = {}): FitnessEntry => ({ id: date, person: 'x', date, weight, customFields: [], ...extra });
const plan = (days: { id: string; name: string; weekdays?: number[]; dayOfWeek?: string; ex?: number }[]): WorkoutPlan => ({
  id: 'p1', person: 'x', planName: 'Plan', createdAt: '', updatedAt: '',
  workoutDays: days.map((d) => ({ id: d.id, name: d.name, weekdays: d.weekdays, dayOfWeek: d.dayOfWeek, exercises: Array.from({ length: d.ex ?? 2 }, () => ({ type: 'x', reps: '1', sets: '1' })) })),
});

describe('dates', () => {
  it('dayKey uses local parts, pads, and round-trips', () => {
    expect(dayKey(new Date(2031, 0, 5, 23, 59))).toBe('2031-01-05');
    expect(dayKey(new Date(2031, 11, 31, 0, 0))).toBe('2031-12-31');
    expect(dayKey(parseDayKey('2031-03-09'))).toBe('2031-03-09');
  });
  it('addDays crosses month, year and DST edges by calendar day', () => {
    expect(dayKey(addDays(new Date(2031, 0, 31), 1))).toBe('2031-02-01');
    expect(dayKey(addDays(new Date(2031, 11, 31), 1))).toBe('2032-01-01');
    expect(dayKey(addDays(new Date(2031, 2, 29, 12), 1))).toBe('2031-03-30');
    expect(dayKey(addDays(new Date(2031, 9, 25, 23), 1))).toBe('2031-10-26');
    expect(dayKey(addDays(new Date(2031, 9, 26, 23), 1))).toBe('2031-10-27');
  });
  it('isoWeekday maps Sunday to 7', () => {
    expect(isoWeekday(new Date(2031, 4, 18))).toBe(7);
    expect(isoWeekday(new Date(2031, 4, 12))).toBe(1);
    expect(isoWeekday(TODAY)).toBe(4);
  });
  it('weekKeys is Monday to Sunday, also across a month edge', () => {
    expect(weekKeys(TODAY)).toEqual(['2031-05-12', '2031-05-13', '2031-05-14', '2031-05-15', '2031-05-16', '2031-05-17', '2031-05-18']);
    expect(weekKeys(new Date(2031, 4, 18))[0]).toBe('2031-05-12');
    expect(weekKeys(new Date(2031, 4, 1))).toEqual(['2031-04-28', '2031-04-29', '2031-04-30', '2031-05-01', '2031-05-02', '2031-05-03', '2031-05-04']);
  });
  it('daysBetween is whole calendar days, also over DST', () => {
    expect(daysBetween('2031-03-28', '2031-03-31')).toBe(3);
    expect(daysBetween('2031-10-25', '2031-10-27')).toBe(2);
    expect(daysBetween('2031-05-15', '2031-05-10')).toBe(-5);
  });
  it('entryKey keeps date-only strings and converts timestamps to local days', () => {
    expect(entryKey('2031-05-01')).toBe('2031-05-01');
    expect(entryKey(new Date(2031, 4, 2, 0, 5).toISOString())).toBe('2031-05-02');
  });
  it('hhmmToMinutes validates', () => {
    expect(hhmmToMinutes('07:30')).toBe(450);
    expect(hhmmToMinutes('7:05')).toBe(425);
    expect(hhmmToMinutes('24:00')).toBeNull();
    expect(hhmmToMinutes('12:60')).toBeNull();
    expect(hhmmToMinutes('x')).toBeNull();
    expect(hhmmToMinutes(undefined)).toBeNull();
  });
  it('parseLegacyWeekday understands English names', () => {
    expect(parseLegacyWeekday('Sunday')).toBe(7);
    expect(parseLegacyWeekday(' tue ')).toBe(2);
    expect(parseLegacyWeekday('Leg day')).toBeUndefined();
    expect(parseLegacyWeekday()).toBeUndefined();
  });
});

describe('resolveProfile', () => {
  it('prefers prefs, then the latest entry (inches to cm)', () => {
    const entries = [entry('2031-01-01', 82, { height: 70, age: 33, gender: 'female' }), entry('2031-03-01', 80, { height: 71, age: 34, gender: 'male', bodyFat: 18 })];
    expect(resolveProfile(undefined, entries, TODAY)).toEqual({ sex: 'male', age: 34, heightCm: 180.3, weightKg: 80, bodyFatPct: 18 });
    expect(resolveProfile({ profile: { sex: 'female', heightCm: 170, activity: 'light' } }, entries, TODAY)).toMatchObject({ sex: 'female', heightCm: 170, activity: 'light', age: 34 });
  });
  it('computes age from the birth date, before and after the birthday', () => {
    expect(resolveProfile({ profile: { birthDate: '2000-05-15' } }, [], TODAY).age).toBe(31);
    expect(resolveProfile({ profile: { birthDate: '2000-05-16' } }, [], TODAY).age).toBe(30);
    expect(resolveProfile({ profile: { birthDate: '2000-06-01' } }, [], TODAY).age).toBe(30);
    expect(resolveProfile({ profile: { birthDate: 'garbage' } }, [], TODAY).age).toBeUndefined();
    expect(resolveProfile({ profile: { birthDate: '2031-05-15' } }, [], TODAY).age).toBeUndefined();
  });
  it('is empty without data', () => {
    expect(resolveProfile(undefined, [], TODAY)).toEqual({});
  });
});

describe('stepsForDay', () => {
  const key = '2031-05-15';
  const sessions = [walk(new Date(2031, 4, 15, 7), 1000), walk(new Date(2031, 4, 15, 18), 500, 700), walk(new Date(2031, 4, 14, 23), 9999)];
  it('Health wins and walks are never added on top', () => {
    expect(stepsForDay({ healthSteps: 8000, steps: 100 }, sessions, key)).toEqual({ steps: 8000, source: 'health' });
    expect(stepsForDay({ healthSteps: 0 }, sessions, key)).toEqual({ steps: 0, source: 'health' });
  });
  it('manual plus that day walks', () => {
    expect(stepsForDay({ steps: 3000 }, sessions, key)).toEqual({ steps: 4700, source: 'manual' });
  });
  it('walks only, preferring a session healthKitSteps', () => {
    expect(stepsForDay(undefined, sessions, key)).toEqual({ steps: 1700, source: 'walks' });
  });
  it('none without anything and ignores other days', () => {
    expect(stepsForDay(undefined, sessions, '2031-05-10')).toEqual({ steps: 0, source: 'none' });
    expect(stepsForDay({}, [], key)).toEqual({ steps: 0, source: 'none' });
  });
});

describe('workout schedule', () => {
  const plans = [plan([
    { id: 'a', name: 'Push', weekdays: [1, 4] },
    { id: 'b', name: 'Legs', dayOfWeek: 'Saturday', ex: 4 },
    { id: 'c', name: 'Loose', dayOfWeek: 'whenever' },
    { id: 'd', name: 'Bad', weekdays: [0, 9, 3.5] },
  ])];
  it('weekdaysOf prefers weekdays, falls back to the legacy name, drops invalid values', () => {
    expect(weekdaysOf({ weekdays: [4, 1, 4] })).toEqual([1, 4]);
    expect(weekdaysOf({ dayOfWeek: 'Saturday' })).toEqual([6]);
    expect(weekdaysOf({ weekdays: [], dayOfWeek: 'Sunday' })).toEqual([7]);
    expect(weekdaysOf({ weekdays: [0, 9] })).toEqual([]);
  });
  it('builds the week map and planned-for-date', () => {
    const s = buildWeekSchedule(plans);
    expect(s[1].map((w) => w.name)).toEqual(['Push']);
    expect(s[6]).toEqual([{ planId: 'p1', dayId: 'b', name: 'Legs', exercises: 4 }]);
    expect(s[2]).toEqual([]);
    expect(plannedForDate(plans, TODAY).map((w) => w.dayId)).toEqual(['a']);
    expect(plannedForDate(plans, new Date(2031, 4, 17)).map((w) => w.dayId)).toEqual(['b']);
  });
  it('lists unscheduled days and marks done by plan and day id', () => {
    expect(unscheduledDays(plans).map((d) => d.dayId)).toEqual(['c', 'd']);
    expect(isWorkoutDone({ workouts: [{ planId: 'p1', dayId: 'a' }] }, { planId: 'p1', dayId: 'a' })).toBe(true);
    expect(isWorkoutDone({ workouts: [{ planId: 'p1', dayId: 'a' }] }, { planId: 'p1', dayId: 'b' })).toBe(false);
    expect(isWorkoutDone(undefined, { planId: 'p1', dayId: 'a' })).toBe(false);
  });
  it('uses the plan name when a day has no name', () => {
    expect(buildWeekSchedule([plan([{ id: 'z', name: '', weekdays: [2] }])])[2][0].name).toBe('Plan');
  });
});

const base: DayProgressInput = {
  steps: 5000, stepGoal: 10000, waterMl: 1150, waterTarget: 2300, eatenKcal: 0, kcalTarget: null, mealsExist: false, adherence: null,
  workoutPlanned: false, workoutDone: false,
};

describe('dayProgress', () => {
  it('scores the mean of enabled targets', () => {
    const p = dayProgress(base);
    expect(p.steps.fraction).toBe(0.5);
    expect(p.water.fraction).toBe(0.5);
    expect(p.calories.fraction).toBeNull();
    expect(p.workout.fraction).toBeNull();
    expect(p.score).toBe(50);
  });
  it('caps each target at 1 for the score but not for the fraction', () => {
    const p = dayProgress({ ...base, steps: 30000 });
    expect(p.steps.fraction).toBe(3);
    expect(p.score).toBe(75);
  });
  it('is null when no target is enabled', () => {
    expect(dayProgress({ ...base, stepGoal: null, waterTarget: null }).score).toBeNull();
  });
  it('counts the workout only on planned days', () => {
    expect(dayProgress({ ...base, workoutPlanned: true }).score).toBe(33);
    expect(dayProgress({ ...base, workoutPlanned: true, workoutDone: true }).score).toBe(67);
  });
  it('calories join the score once meals exist or food was logged, preferring adherence', () => {
    expect(dayProgress({ ...base, kcalTarget: 2000 }).score).toBe(50);
    expect(dayProgress({ ...base, kcalTarget: 2000, mealsExist: true, adherence: 90, eatenKcal: 500 }).score).toBe(63);
    expect(dayProgress({ ...base, kcalTarget: 2000, eatenKcal: 1000 }).score).toBe(50);
  });
  it('flags calories more than 10 percent over', () => {
    expect(dayProgress({ ...base, kcalTarget: 2000, eatenKcal: 2200 }).calories).toMatchObject({ over: false, overBy: 0 });
    expect(dayProgress({ ...base, kcalTarget: 2000, eatenKcal: 2300 }).calories).toMatchObject({ over: true, overBy: 300 });
  });
  it('treats a zero or missing target as disabled', () => {
    expect(dayProgress({ ...base, stepGoal: 0 }).steps.fraction).toBeNull();
  });
});

describe('streak', () => {
  const log = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, {}]));
  const met = (set: string[]) => (k: string) => set.includes(k);
  it('is zero without logs', () => {
    expect(streak(undefined, TODAY, () => true)).toBe(0);
    expect(streak({}, TODAY, () => true)).toBe(0);
  });
  it('counts consecutive met days up to yesterday', () => {
    const days = ['2031-05-12', '2031-05-13', '2031-05-14'];
    expect(streak(log(days), TODAY, met(days))).toBe(3);
  });
  it('today adds one when met and never breaks the streak while pending', () => {
    const days = ['2031-05-13', '2031-05-14'];
    expect(streak(log([...days, '2031-05-15']), TODAY, met(days))).toBe(2);
    expect(streak(log([...days, '2031-05-15']), TODAY, met([...days, '2031-05-15']))).toBe(3);
  });
  it('stops at a miss and at a day without a log', () => {
    expect(streak(log(['2031-05-12', '2031-05-13', '2031-05-14']), TODAY, met(['2031-05-12', '2031-05-14']))).toBe(1);
    expect(streak(log(['2031-05-12', '2031-05-14']), TODAY, () => true)).toBe(1);
  });
  it('starts at the first logged day (no earlier misses)', () => {
    expect(streak(log(['2031-05-14']), TODAY, () => true)).toBe(1);
  });
  it('only today logged and met', () => {
    expect(streak(log(['2031-05-15']), TODAY, () => true)).toBe(1);
  });
});

describe('pruneFitnessLog and patchDay', () => {
  it('drops old days and keeps the same object when nothing is old', () => {
    const log = { '2029-01-01': { steps: 1 }, '2031-05-01': { steps: 2 } };
    expect(pruneFitnessLog(log, TODAY)).toEqual({ '2031-05-01': { steps: 2 } });
    const fresh = { '2031-05-01': { steps: 2 } };
    expect(pruneFitnessLog(fresh, TODAY)).toBe(fresh);
    expect(pruneFitnessLog(undefined, TODAY)).toEqual({});
    expect(pruneFitnessLog(log, TODAY, 10)).toEqual({});
  });
  it('patchDay is immutable', () => {
    const log = { a: { steps: 1 } };
    const next = patchDay(log, 'a', { waterMl: 250 });
    expect(next).toEqual({ a: { steps: 1, waterMl: 250 } });
    expect(log).toEqual({ a: { steps: 1 } });
    expect(patchDay(undefined, 'b', { steps: 2 })).toEqual({ b: { steps: 2 } });
  });
});

describe('progressForKey, isDayMetFor and weeklySummary', () => {
  const meals: MealSlot[] = [{ id: 'm1', name: 'B', kcal: 1000 }, { id: 'm2', name: 'D', kcal: 1000 }];
  const plans = [plan([{ id: 'a', name: 'Push', weekdays: [1, 4] }])];
  const log: Record<string, FitnessDayLog> = {
    '2031-05-12': { steps: 10000, waterMl: 2300, mealsDone: ['m1', 'm2'], workouts: [{ planId: 'p1', dayId: 'a' }] },
    '2031-05-13': { steps: 4000, waterMl: 500 },
    '2031-05-15': { healthSteps: 12000, waterMl: 2400, mealsDone: ['m1'] },
  };
  const ctx: DayContext = { log, sessions: [], plans, meals, stepGoal: 10000, waterTarget: 2300, kcalTarget: 2000 };
  it('scores a fully met day at 100 and a poor day low', () => {
    expect(progressForKey(ctx, '2031-05-12').score).toBe(100);
    expect(progressForKey(ctx, '2031-05-13').score).toBeLessThan(80);
    expect(isDayMetFor(ctx)('2031-05-12')).toBe(true);
    expect(isDayMetFor(ctx)('2031-05-13')).toBe(false);
    expect(isDayMetFor(ctx)('2031-05-20')).toBe(false);
  });
  it('summarises the week without counting future days', () => {
    const s = weeklySummary(TODAY, ctx, [entry('2031-05-09', 80), entry('2031-05-14', 79.2)]);
    expect(s.avgSteps).toBe(Math.round((10000 + 4000 + 0 + 12000) / 4));
    expect(s.stepGoalDays).toBe(2);
    expect(s.workoutsDone).toBe(1);
    expect(s.workoutsPlanned).toBe(2);
    expect(s.waterGoalDays).toBe(2);
    expect(s.dietAdherence).not.toBeNull();
    expect(s.weightChangeKg).toBe(-0.8);
    expect(s.days).toHaveLength(7);
    expect(s.days[6].future).toBe(true);
    expect(s.days[0].metGoal).toBe(true);
  });
  it('weekly summary with no data', () => {
    const s = weeklySummary(TODAY, { ...ctx, log: undefined, plans: [], meals: [], stepGoal: null, waterTarget: null, kcalTarget: null }, []);
    expect(s).toMatchObject({ avgSteps: 0, stepGoalDays: 0, workoutsDone: 0, workoutsPlanned: 0, dietAdherence: null, waterGoalDays: 0, weightChangeKg: null });
  });
  it('weight change uses the first weigh-in of the week when nothing came before', () => {
    expect(weeklySummary(TODAY, ctx, [entry('2031-05-13', 80), entry('2031-05-15', 79)]).weightChangeKg).toBe(-1);
    expect(weeklySummary(TODAY, ctx, [entry('2031-05-13', 80)]).weightChangeKg).toBeNull();
  });
});

describe('projectWeight', () => {
  const targets = { weightKg: 70, startWeightKg: 80 };
  const series = (pairs: [string, number][]) => pairs.map(([d, w]) => entry(d, w));
  it('none without weights, none without a target', () => {
    expect(projectWeight([], targets, TODAY).status).toBe('none');
    const r = projectWeight(series([['2031-05-10', 79]]), {}, TODAY);
    expect(r).toMatchObject({ status: 'none', currentKg: 79, startKg: 79, targetKg: null });
  });
  it('reached within 0.1 kg', () => {
    const r = projectWeight(series([['2031-05-10', 70.05]]), targets, TODAY);
    expect(r.status).toBe('reached');
    expect(r.progressFraction).toBe(1);
  });
  it('insufficient with fewer than 3 entries or less than 7 days span', () => {
    expect(projectWeight(series([['2031-05-01', 79], ['2031-05-14', 78]]), targets, TODAY).status).toBe('insufficient');
    expect(projectWeight(series([['2031-05-10', 79], ['2031-05-12', 78.8], ['2031-05-14', 78.6]]), targets, TODAY).status).toBe('insufficient');
  });
  it('ignores entries older than 28 days for the forecast', () => {
    expect(projectWeight(series([['2031-03-01', 85], ['2031-05-01', 79], ['2031-05-14', 78]]), targets, TODAY).status).toBe('insufficient');
  });
  it('toward with an ETA from the least squares slope', () => {
    const r = projectWeight(series([['2031-05-01', 79], ['2031-05-08', 78.5], ['2031-05-15', 78]]), targets, TODAY);
    expect(r.status).toBe('toward');
    expect(r.slopeKgPerWeek).toBe(-0.5);
    expect(r.remainingKg).toBe(-8);
    expect(r.progressFraction).toBe(0.2);
    expect(dayKey(r.etaDate as Date)).toBe('2031-09-04');
  });
  it('away when moving the wrong way, flat when steady', () => {
    expect(projectWeight(series([['2031-05-01', 79], ['2031-05-08', 79.5], ['2031-05-15', 80]]), targets, TODAY).status).toBe('away');
    expect(projectWeight(series([['2031-05-01', 79], ['2031-05-08', 79.01], ['2031-05-15', 79]]), targets, TODAY).status).toBe('flat');
  });
  it('toward but far when the ETA is beyond two years', () => {
    const r = projectWeight(series([['2031-05-01', 79.0], ['2031-05-08', 78.9], ['2031-05-15', 78.8]]), { weightKg: 60 }, TODAY);
    expect(r.status).toBe('toward');
    expect(r.far).toBe(true);
    expect(r.etaDate).toBeNull();
  });
  it('gaining toward a higher target', () => {
    const r = projectWeight(series([['2031-05-01', 60], ['2031-05-08', 60.5], ['2031-05-15', 61]]), { weightKg: 65, startWeightKg: 60 }, TODAY);
    expect(r.status).toBe('toward');
    expect(r.progressFraction).toBe(0.2);
  });
  it('same start and target gives a zero fraction when not there', () => {
    expect(projectWeight(series([['2031-05-15', 75]]), { weightKg: 70, startWeightKg: 70 }, TODAY).progressFraction).toBe(0);
  });
});

describe('expectedFraction and nextBestAction', () => {
  const at = (h: number, m = 0) => new Date(2031, 4, 15, h, m);
  it('expectedFraction is clamped and accepts HH:mm or minutes', () => {
    expect(expectedFraction(at(6), '08:00', '20:00')).toBe(0);
    expect(expectedFraction(at(14), '08:00', '20:00')).toBe(0.5);
    expect(expectedFraction(at(23), 480, 1200)).toBe(1);
    expect(expectedFraction(at(10), '20:00', '08:00')).toBe(1);
    expect(expectedFraction(at(10), 'x', 'y')).toBeCloseTo(600 / 1440, 5);
  });
  const input = (over: Partial<CoachInput> = {}): CoachInput => ({
    now: at(10), hasTargets: true, hasProfile: true,
    workout: { planned: false, done: false }, waterFraction: 0.3, steps: { fraction: 0.2, remaining: 8000 }, meals: [], allMet: false, ...over,
  });
  it('setup when there are neither targets nor a profile', () => {
    expect(nextBestAction(input({ hasTargets: false, hasProfile: false }))).toEqual({ kind: 'setup', params: {}, cta: 'targets' });
    expect(nextBestAction(input({ hasTargets: false })).kind).not.toBe('setup');
  });
  it('workout once within an hour of the workout time, default 17:30', () => {
    const w = { planned: true, done: false, name: 'Push' };
    expect(nextBestAction(input({ now: at(16, 29), workout: w, waterFraction: 1, steps: { fraction: 1, remaining: 0 } })).kind).toBe('idle');
    expect(nextBestAction(input({ now: at(16, 30), workout: w })).kind).toBe('workout');
    expect(nextBestAction(input({ now: at(16, 30), workout: w })).params).toEqual({ name: 'Push' });
    expect(nextBestAction(input({ now: at(8, 45), workout: { ...w, time: '09:30' } })).cta).toBe('workout');
    expect(nextBestAction(input({ now: at(18), workout: { ...w, done: true } })).kind).not.toBe('workout');
  });
  it('water beats steps when behind the expected pace by more than 0.2', () => {
    const r = nextBestAction(input({ now: at(14), waterFraction: 0.1 }));
    expect(r).toEqual({ kind: 'water', params: {}, cta: 'drink' });
    expect(nextBestAction(input({ now: at(14), waterFraction: 0.6, steps: { fraction: 0.6, remaining: 4000 } })).kind).toBe('idle');
  });
  it('steps only after midday', () => {
    expect(nextBestAction(input({ now: at(11, 30), waterFraction: 1 })).kind).toBe('idle');
    const r = nextBestAction(input({ now: at(15), waterFraction: 1 }));
    expect(r).toEqual({ kind: 'steps', params: { count: 8000 }, cta: 'walk' });
  });
  it('meal when a planned time passed by 30 minutes and it is not ticked', () => {
    const meals = [{ id: 'b', name: 'Breakfast', time: '08:00', done: true }, { id: 'l', name: 'Lunch', time: '12:30', done: false }, { id: 'n', name: 'Free', done: false }];
    const calm = { waterFraction: 1, steps: { fraction: 1, remaining: 0 }, meals };
    expect(nextBestAction(input({ ...calm, now: at(12, 59) })).kind).toBe('idle');
    expect(nextBestAction(input({ ...calm, now: at(13) }))).toEqual({ kind: 'meal', params: { meal: 'Lunch' }, cta: 'meal' });
  });
  it('done when everything is met, with no CTA', () => {
    expect(nextBestAction(input({ waterFraction: 1, steps: { fraction: 1, remaining: 0 }, allMet: true }))).toEqual({ kind: 'done', params: {}, cta: null });
  });
  it('disabled targets never trigger water or steps', () => {
    expect(nextBestAction(input({ now: at(20), waterFraction: null, steps: { fraction: null, remaining: 0 } })).kind).toBe('idle');
  });
  it('honours a custom waking window', () => {
    expect(nextBestAction(input({ now: at(9), window: { start: '06:00', end: '10:00' }, waterFraction: 0.3 })).kind).toBe('water');
  });
});

describe('formatVolume', () => {
  it('uses ml below a litre and litres with one decimal above', () => {
    expect(formatVolume(250, 'en')).toMatch(/250\s?mL/i);
    expect(formatVolume(1200, 'en')).toMatch(/1\.2\s?L/);
    expect(formatVolume(1000, 'en')).toMatch(/^1\s?L/);
    expect(formatVolume(NaN, 'en')).toMatch(/^0\s?mL/i);
    expect(formatVolume(2300, 'nl')).toMatch(/2,3/);
  });
});

describe('formatClock', () => {
  it('formats HH:mm for the locale and tolerates bad input', () => {
    expect(formatClock('17:30', 'en-GB')).toBe('17:30');
    expect(formatClock('17:30', 'en-US')).toMatch(/5:30\s?PM/);
    expect(formatClock('nope', 'en')).toBe('nope');
    expect(formatClock(undefined, 'en')).toBe('');
  });
});

describe('withWeekdays', () => {
  const plans = [plan([{ id: 'a', name: 'Push', dayOfWeek: 'Monday' }, { id: 'b', name: 'Legs', weekdays: [2] }])];
  it('writes the weekdays, drops the legacy hint and leaves other days untouched', () => {
    const next = withWeekdays(plans, 'p1', 'a', [4, 1, 4, 9]);
    expect(next[0].workoutDays[0].weekdays).toEqual([1, 4]);
    expect(next[0].workoutDays[0].dayOfWeek).toBeUndefined();
    expect(next[0].workoutDays[1]).toBe(plans[0].workoutDays[1]);
    expect(plans[0].workoutDays[0].dayOfWeek).toBe('Monday');
  });
  it('an empty list really unschedules a legacy day', () => {
    const next = withWeekdays(plans, 'p1', 'a', []);
    expect(weekdaysOf(next[0].workoutDays[0])).toEqual([]);
    expect(withWeekdays(plans, 'other', 'a', [1])[0]).toBe(plans[0]);
  });
});

describe('workoutHistory', () => {
  const plans = [plan([{ id: 'a', name: 'Push', weekdays: [1, 4] }])];
  const log: Record<string, FitnessDayLog> = { '2031-05-12': { workouts: [{ planId: 'p1', dayId: 'a' }] } };
  it('returns four Monday-first weeks ending with the current one', () => {
    const rows = workoutHistory(TODAY, log, plans);
    expect(rows).toHaveLength(4);
    expect(rows[3].map((c) => c.key)).toEqual(weekKeys(TODAY));
    expect(rows[0][0].key).toBe('2031-04-21');
  });
  it('marks planned, done and future cells', () => {
    const cur = workoutHistory(TODAY, log, plans)[3];
    expect(cur[0]).toMatchObject({ planned: true, done: true, future: false });
    expect(cur[3]).toMatchObject({ planned: true, done: false, future: false });
    expect(cur[1]).toMatchObject({ planned: false, done: false });
    expect(cur[4].future).toBe(true);
    expect(workoutHistory(TODAY, undefined, [])[3].every((c) => !c.planned && !c.done)).toBe(true);
  });
});
