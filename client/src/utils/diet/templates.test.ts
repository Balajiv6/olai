import { describe, it, expect } from 'vitest';
import { buildDietTemplate, buildWorkoutTemplate, DIET_TEMPLATE_FOOD_IDS, WORKOUT_TEMPLATES } from './templates';
import { BUILTIN_IDS, dayTotals, foodIndex } from './foods';
import { sanitizeFitnessPlan } from './sanitize';

const labels = { breakfast: 'B', snack: 'S', lunch: 'L', dinner: 'D', day: (n: number) => `Day ${n}` };
let n = 0;
const makeId = () => `id${(n += 1)}`;

describe('diet template', () => {
  it('uses only built-in foods', () => {
    DIET_TEMPLATE_FOOD_IDS.forEach((id) => expect(BUILTIN_IDS.has(id)).toBe(true));
  });
  it('has seven high-protein days of roughly 1700-2300 kcal', () => {
    const days = buildDietTemplate(makeId, labels);
    expect(days).toHaveLength(7);
    expect(days[0].name).toBe('Day 1');
    expect(days[0].meals.map((m) => m.name)).toEqual(['B', 'S', 'L', 'S', 'D']);
    const idx = foodIndex([]);
    days.forEach((d) => {
      const t = dayTotals(d, idx);
      expect(t.missing).toBe(0);
      expect(t.kcal).toBeGreaterThan(1700);
      expect(t.kcal).toBeLessThan(2300);
      expect((t.proteinG * 4) / t.kcal).toBeGreaterThan(0.22);
    });
  });
  it('passes the import sanitizer untouched', () => {
    const diet = { days: buildDietTemplate(makeId, labels) };
    const r = sanitizeFitnessPlan({ diet });
    expect(r.dropped).toBe(0);
    expect(r.plan.diet).toEqual(diet);
  });
});

describe('workout templates', () => {
  it.each(WORKOUT_TEMPLATES)('%s: scheduled on distinct weekdays, with cardio, sanitizer-clean', (tid) => {
    const plan = buildWorkoutTemplate(tid, makeId, 'Mine', '2030-01-07');
    const wds = plan.days.flatMap((d) => d.weekdays);
    expect(new Set(wds).size).toBe(wds.length);
    expect(plan.days.every((d) => d.exercises.length >= 5)).toBe(true);
    expect(plan.cardio).toHaveLength(4);
    expect(plan.cardioStart).toBe('2030-01-07');
    const r = sanitizeFitnessPlan({ training: plan });
    expect(r.dropped).toBe(0);
    expect(r.plan.training).toEqual(plan);
  });
});
