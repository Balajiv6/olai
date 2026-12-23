import { describe, it, expect } from 'vitest';
import {
  applyImportedPlan, buildPlanFile, parsePlanFile, planCounts, sanitizeFitnessPlan, MAX_PLAN_FILE_BYTES, PLAN_CAPS, PLAN_FILE_KIND,
} from './sanitize';
import type { FitnessPlanData } from '../../types';

const good: FitnessPlanData = {
  diet: {
    days: [{ id: 'd1', name: 'Day 1', meals: [{ id: 'm1', name: 'Breakfast', time: '08:00', items: [{ foodId: 'oats', grams: 50 }, { foodId: 'myfood', grams: 120 }] }] }],
    customFoods: [{ id: 'myfood', name: 'House curry', kcal: 150, proteinG: 10, carbsG: 8, fatG: 9, servingG: 200 }],
    targets: [{ from: '2030-01-01', kcal: 2400, proteinG: 166, carbsG: 286, fatG: 66, goal: 'recomp' }],
    mapping: 'rotate', cycleStart: '2030-01-01', calc: { steps: 8000, sessionsPerWeek: 4, kcalPerSession: 300, goal: 'cut', cutPct: 0.15 },
  },
  training: {
    name: 'PPL', days: [{ id: 'push', name: 'Push', weekdays: [1, 4], exercises: [{ id: 'e1', name: 'Bench', sets: 4, reps: '6-10', restSec: 120, notes: 'Slow', group: 'Chest' }] }],
    cardio: [{ week: 1, minutes: 30, speed: 4, incline: 15, notes: 'Walk' }], cardioStart: '2030-01-06', notes: ['Warm up'],
  },
  log: [{ date: '2030-01-07', dayId: 'push', exerciseId: 'e1', exercise: 'Bench', set: 1, done: true, weightKg: 60, reps: 8 }],
};

describe('sanitizeFitnessPlan', () => {
  it('keeps a valid plan exactly', () => {
    const r = sanitizeFitnessPlan(JSON.parse(JSON.stringify(good)));
    expect(r.plan).toEqual(good);
    expect(r.dropped).toBe(0);
  });
  it('returns an empty plan for non-objects', () => {
    expect(sanitizeFitnessPlan('x')).toEqual({ plan: {}, dropped: 1 });
    expect(sanitizeFitnessPlan(undefined)).toEqual({ plan: {}, dropped: 0 });
  });
  it('drops invalid foods, items pointing at unknown foods and out-of-range values', () => {
    const r = sanitizeFitnessPlan({
      diet: {
        customFoods: [
          { id: 'bad id!', name: 'x', kcal: 1, proteinG: 0, carbsG: 0, fatG: 0 },
          { id: 'f2', name: 'Too much', kcal: 100, proteinG: 60, carbsG: 60, fatG: 0 },
          { id: 'oats', name: 'Shadows a built-in', kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 },
          { id: 'f3', name: '', kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 },
          { id: 'f4', name: 'Fine', kcal: 100, proteinG: 1, carbsG: 1, fatG: 1, servingG: -2 },
          { id: 'f4', name: 'Dup', kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 },
          'nope',
        ],
        days: [{ meals: [{ name: 'M', time: '25:00', items: [{ foodId: 'f2', grams: 10 }, { foodId: 'f4', grams: 5000 }, { foodId: 'f4', grams: 10 }, { foodId: 'banana', grams: NaN }, 3] }] }, 7],
        targets: [{ from: 'soon', kcal: 2000, proteinG: 1, carbsG: 1, fatG: 1 }, { from: '2030-01-01', kcal: 50, proteinG: 1, carbsG: 1, fatG: 1 }],
        mapping: 'random', cycleStart: '2030-13-01',
      },
    });
    const d = r.plan.diet!;
    expect(d.customFoods).toEqual([{ id: 'f4', name: 'Fine', kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 }]);
    expect(d.days).toHaveLength(1);
    expect(d.days[0].meals[0].items).toEqual([{ foodId: 'f4', grams: 10 }]);
    expect(d.days[0].meals[0].time).toBeUndefined();
    expect(d.targets).toBeUndefined();
    expect(d.mapping).toBeUndefined();
    expect(d.cycleStart).toBeUndefined();
    expect(r.dropped).toBe(13);
  });
  it('caps counts and string lengths, regenerates bad or duplicate ids, strips control characters', () => {
    const r = sanitizeFitnessPlan({
      diet: { days: Array.from({ length: 40 }, () => ({ id: 'same', name: 'N'.repeat(500), meals: [] })) },
      training: { days: [{ id: '__proto__', name: 'Push\u0000day', weekdays: [9, 1, 1, 'x'], exercises: Array.from({ length: 60 }, (_, i) => ({ id: 'e', name: `E${i}`, sets: 3, reps: 10 })) }] },
    });
    expect(r.plan.diet!.days).toHaveLength(PLAN_CAPS.days);
    expect(new Set(r.plan.diet!.days.map((d) => d.id)).size).toBe(PLAN_CAPS.days);
    expect(r.plan.diet!.days[0].name).toHaveLength(PLAN_CAPS.name);
    const t = r.plan.training!.days[0];
    expect(t.id).not.toBe('__proto__');
    expect(t.name).toBe('Push day');
    expect(t.weekdays).toEqual([1]);
    expect(t.exercises).toHaveLength(PLAN_CAPS.exercisesPerDay);
    expect(new Set(t.exercises.map((e) => e.id)).size).toBe(PLAN_CAPS.exercisesPerDay);
    expect(t.exercises[0].reps).toBe('10');
  });
  it('drops invalid exercises, cardio weeks and log entries', () => {
    const r = sanitizeFitnessPlan({
      training: {
        days: [{ name: '' }, { name: 'Legs', exercises: [{ name: 'Squat', sets: 0 }, { name: '', sets: 3 }, { name: 'Lunge', sets: 3, restSec: 5000 }] }],
        cardio: [{ week: 0, minutes: 10 }, { week: 1, minutes: 9999 }, { week: 2, minutes: 20, speed: 99 }],
      },
      log: [{ date: 'x' }, { date: '2030-01-01', dayId: 'd', exerciseId: 'e', set: 1.5 }, { date: '2030-01-01', dayId: 'd', exerciseId: 'e', set: 2, done: 'yes', weightKg: -1 }],
    });
    expect(r.plan.training!.days).toHaveLength(1);
    expect(r.plan.training!.days[0].exercises).toEqual([{ id: expect.any(String), name: 'Lunge', sets: 3, reps: '' }]);
    expect(r.plan.training!.cardio).toEqual([{ week: 2, minutes: 20 }]);
    expect(r.plan.log).toEqual([{ date: '2030-01-01', dayId: 'd', exerciseId: 'e', exercise: '', set: 2, done: false }]);
  });
});

describe('plan file', () => {
  it('exports diet and training but never the workout log', () => {
    const f = buildPlanFile(good);
    expect(f.kind).toBe(PLAN_FILE_KIND);
    expect(f.v).toBe(1);
    expect('log' in f).toBe(false);
    expect(buildPlanFile(undefined)).toEqual({ kind: PLAN_FILE_KIND, v: 1 });
  });
  it('parses its own export with counts', () => {
    const r = parsePlanFile(JSON.stringify(buildPlanFile(good)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.counts).toEqual({ days: 1, meals: 1, items: 2, foods: 1, trainingDays: 1, exercises: 1, cardioWeeks: 1 });
    expect(r.dropped).toBe(0);
    expect(r.plan.diet?.days[0].meals[0].items).toHaveLength(2);
  });
  it('accepts a file without `kind` but with a diet or training', () => {
    expect(parsePlanFile(JSON.stringify({ training: good.training })).ok).toBe(true);
  });
  it('rejects too large, broken, foreign and empty files', () => {
    expect(parsePlanFile('x'.repeat(MAX_PLAN_FILE_BYTES + 1))).toEqual({ ok: false, error: 'tooLarge' });
    expect(parsePlanFile('{nope')).toEqual({ ok: false, error: 'notJson' });
    expect(parsePlanFile('[1,2]')).toEqual({ ok: false, error: 'wrongKind' });
    expect(parsePlanFile(JSON.stringify({ kind: 'family-share', diet: good.diet }))).toEqual({ ok: false, error: 'wrongKind' });
    expect(parsePlanFile(JSON.stringify({ income: [] }))).toEqual({ ok: false, error: 'wrongKind' });
    expect(parsePlanFile(JSON.stringify({ diet: { days: [] } }))).toEqual({ ok: false, error: 'empty' });
  });
  it('counts an empty plan as zero', () => {
    expect(planCounts({})).toEqual({ days: 0, meals: 0, items: 0, foods: 0, trainingDays: 0, exercises: 0, cardioWeeks: 0 });
  });
  it('applying replaces days, foods and training, merges targets by date and keeps the log', () => {
    const incoming = {
      diet: { days: [{ id: 'n', meals: [] }], targets: [{ from: '2030-01-01', kcal: 2000, proteinG: 1, carbsG: 1, fatG: 1 }, { from: '2031-01-01', kcal: 2100, proteinG: 1, carbsG: 1, fatG: 1 }] },
      training: { days: [] },
    };
    const out = applyImportedPlan(good, incoming);
    expect(out.diet!.days.map((d) => d.id)).toEqual(['n']);
    expect(out.diet!.customFoods).toBeUndefined();
    expect(out.diet!.mapping).toBeUndefined();
    expect(out.diet!.calc).toEqual(good.diet!.calc);
    expect(out.diet!.targets!.map((t) => t.kcal)).toEqual([2000, 2100]);
    expect(out.training).toEqual({ days: [] });
    expect(out.log).toEqual(good.log);
    expect(applyImportedPlan(undefined, { training: { days: [] } })).toEqual({ training: { days: [] } });
    expect(applyImportedPlan(good, {}).diet).toEqual(good.diet);
  });
});
