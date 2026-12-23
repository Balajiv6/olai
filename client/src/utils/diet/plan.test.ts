import { describe, it, expect } from 'vitest';
import type { PlanDay, TrainingDay, TrainingPlan, WorkoutSetLog } from '../../types';
import {
  cardioFor, duplicateDay, formatRest, planDayFor, planDayIndex, scaleDays, sessionProgress, setsDone, targetsForDay, toggleSet, trainingDaysFor,
  withTargetChange, MAX_LOG_ENTRIES,
} from './plan';

// 2030-01-07 is a Monday.
const MON = '2030-01-07';
const days = (n: number): PlanDay[] => Array.from({ length: n }, (_, i) => ({ id: `d${i}`, meals: [] }));

describe('planDayIndex', () => {
  it('weekday mapping: Day 1 = Monday, wrapping for shorter plans', () => {
    expect(planDayIndex({ days: days(7) }, MON)).toBe(0);
    expect(planDayIndex({ days: days(7) }, '2030-01-13')).toBe(6);
    expect(planDayIndex({ days: days(3) }, '2030-01-10')).toBe(0);
    expect(planDayFor({ days: days(7) }, '2030-01-09')?.id).toBe('d2');
  });
  it('rotating mapping counts days from the cycle start, also before it', () => {
    const d = { days: days(3), mapping: 'rotate' as const, cycleStart: '2030-01-10' };
    expect(planDayIndex(d, '2030-01-10')).toBe(0);
    expect(planDayIndex(d, '2030-01-14')).toBe(1);
    expect(planDayIndex(d, '2030-01-09')).toBe(2);
    expect(planDayIndex({ ...d, cycleStart: undefined }, '2030-01-09')).toBe(0);
  });
  it('-1 without days or with a bad key', () => {
    expect(planDayIndex({ days: [] }, MON)).toBe(-1);
    expect(planDayIndex(undefined, MON)).toBe(-1);
    expect(planDayIndex({ days: days(2) }, 'nope')).toBe(-1);
  });
});

describe('effective-dated targets', () => {
  const t1 = { from: '2030-01-01', kcal: 2400, proteinG: 166, carbsG: 286, fatG: 66 };
  const t2 = { from: '2030-02-01', kcal: 2100, proteinG: 180, carbsG: 210, fatG: 60 };
  it('a later change keeps the targets of earlier days', () => {
    const h = withTargetChange(withTargetChange(undefined, t1), t2);
    expect(targetsForDay(h, '2029-12-31')).toBeUndefined();
    expect(targetsForDay(h, '2030-01-31')?.kcal).toBe(2400);
    expect(targetsForDay(h, '2030-02-01')?.kcal).toBe(2100);
    expect(targetsForDay(h, '2031-01-01')?.kcal).toBe(2100);
  });
  it('a change on the same day replaces only that day, sorted', () => {
    const h = withTargetChange([t2, t1], { ...t2, kcal: 2000 });
    expect(h.map((x) => x.kcal)).toEqual([2400, 2000]);
  });
});

describe('days', () => {
  it('duplicates a day with fresh ids right after it', () => {
    let n = 0;
    const src: PlanDay[] = [{ id: 'a', name: 'A', meals: [{ id: 'm', name: 'B', items: [{ foodId: 'oats', grams: 50 }] }] }, { id: 'b', meals: [] }];
    const out = duplicateDay(src, 0, () => `n${(n += 1)}`);
    expect(out.map((d) => d.id)).toEqual(['a', 'n1', 'b']);
    expect(out[1].meals[0].id).toBe('n2');
    out[1].meals[0].items[0].grams = 99;
    expect(src[0].meals[0].items[0].grams).toBe(50);
    expect(duplicateDay(src, 5, () => 'x')).toBe(src);
  });
  it('scales grams toward a target, rounded to 5 g and bounded', () => {
    const d: PlanDay[] = [{ id: 'a', meals: [{ id: 'm', name: 'x', items: [{ foodId: 'f', grams: 100 }] }] }];
    expect(scaleDays(d, () => 1000, 1500)[0].meals[0].items[0].grams).toBe(150);
    expect(scaleDays(d, () => 1000, 9000)[0].meals[0].items[0].grams).toBe(200);
    expect(scaleDays(d, () => 0, 1500)).toEqual(d);
    expect(scaleDays(d, () => 1000, 0)).toBe(d);
  });
});

describe('training', () => {
  const day: TrainingDay = { id: 'push', name: 'Push', weekdays: [1, 4], exercises: [{ id: 'e1', name: 'Bench', sets: 3, reps: '8' }, { id: 'e2', name: 'Fly', sets: 2, reps: '12' }] };
  const plan: TrainingPlan = {
    days: [day, { id: 'pull', name: 'Pull', weekdays: [2], exercises: [] }],
    cardio: [{ week: 2, minutes: 40 }, { week: 1, minutes: 30 }], cardioStart: MON,
  };
  it('finds the days planned on a weekday', () => {
    expect(trainingDaysFor(plan, MON).map((d) => d.id)).toEqual(['push']);
    expect(trainingDaysFor(plan, '2030-01-12')).toEqual([]);
    expect(trainingDaysFor(undefined, MON)).toEqual([]);
  });
  it('cardio week follows the start date and stays on the last week', () => {
    expect(cardioFor(plan, '2030-01-06')).toBeNull();
    expect(cardioFor(plan, MON)?.week.minutes).toBe(30);
    expect(cardioFor(plan, '2030-01-14')?.week.minutes).toBe(40);
    expect(cardioFor(plan, '2030-06-01')?.index).toBe(1);
    expect(cardioFor({ ...plan, cardioStart: undefined }, MON)?.index).toBe(0);
    expect(cardioFor({ days: [] }, MON)).toBeNull();
  });
  it('ticks and unticks sets by date; the logged name survives a rename', () => {
    let log: WorkoutSetLog[] = toggleSet(undefined, { date: MON, dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1 });
    log = toggleSet(log, { date: MON, dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 2, weightKg: 60, reps: 8 });
    expect([...setsDone(log, MON, 'push', 'e1')].sort()).toEqual([1, 2]);
    expect(sessionProgress(log, MON, day)).toEqual({ done: 2, total: 5 });
    const renamed = { ...day, exercises: [{ ...day.exercises[0], name: 'Bench press' }, day.exercises[1]] };
    expect(sessionProgress(log, MON, renamed).done).toBe(2);
    expect(log[0].exercise).toBe('Bench');
    expect(log[1]).toMatchObject({ weightKg: 60, reps: 8, done: true });
    log = toggleSet(log, { date: MON, dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1 });
    expect([...setsDone(log, MON, 'push', 'e1')]).toEqual([2]);
    expect(setsDone(log, '2030-01-08', 'push', 'e1').size).toBe(0);
  });
  it('keeps the newest entries when the log is full', () => {
    const full: WorkoutSetLog[] = Array.from({ length: MAX_LOG_ENTRIES }, (_, i) => ({ date: '2020-01-01', dayId: 'd', exerciseId: `e${i}`, exercise: 'x', set: 1, done: true }));
    const out = toggleSet(full, { date: MON, dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1 });
    expect(out).toHaveLength(MAX_LOG_ENTRIES);
    expect(out[out.length - 1].date).toBe(MON);
  });
  it('formats rest', () => {
    expect([formatRest(45), formatRest(90), formatRest(150), formatRest(0), formatRest(undefined)]).toEqual(['45s', '1:30', '2:30', '', '']);
  });
});
