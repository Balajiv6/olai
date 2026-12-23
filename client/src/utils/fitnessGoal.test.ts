import { describe, it, expect } from 'vitest';
import {
  buildGoalPlan, buildMeals, buildWorkouts, defaultStartDate, foodAllowed, goalEndDate, goalFraction, goalNumbers, stepTarget, waterTargetMl, workoutKcal,
} from './fitnessGoal';
import { BUILTIN_FOODS } from './diet/foods';
import { dayNutrition, FIBRE_PER_100, fibreOf, fibreTarget, mealNutrients, shownTargets } from './diet/nutrition';
import { foodIndex, mealTotals } from './diet/foods';
import type { FitnessGoal } from '../types';

const goal: FitnessGoal = {
  kind: 'lose', currentKg: 83.4, targetKg: 78.4, sex: 'male', age: 36, heightCm: 175, startDate: '2027-01-01', gymDays: [1, 3, 5],
  walk: 'some', cuisines: ['western'], foods: ['chicken', 'fish', 'eggs', 'dairy'], diet: 'any', avoid: '', sameDaily: true,
};
const names = { breakfast: 'B', lunch: 'L', snack: 'S', dinner: 'D' };
const ids = () => { let n = 0; return () => `i${n += 1}`; };
const numbers = (g: Partial<FitnessGoal> = {}) => {
  const out = goalNumbers({ ...goal, ...g });
  if (!out.ok) throw new Error(JSON.stringify(out.errors));
  return out.value;
};

describe('defaults', () => {
  it('starts next 1 January in December, else today', () => {
    expect(defaultStartDate(new Date(2026, 11, 22))).toBe('2027-01-01');
    expect(defaultStartDate(new Date(2027, 2, 5))).toBe('2027-03-05');
  });

  it('sets steps from how much the person walks, more when losing weight', () => {
    expect(stepTarget({ walk: 'some', kind: 'lose' })).toBe(12000);
    expect(stepTarget({ walk: 'little', kind: 'fit' })).toBe(8000);
  });

  it('keeps water between 1.5 and 4 litres', () => {
    expect(waterTargetMl(83.4)).toBe(3000);
    expect(waterTargetMl(35)).toBe(1500);
    expect(waterTargetMl(200)).toBe(4000);
  });
});

describe('goalNumbers', () => {
  it('never tells someone losing weight to eat more than today', () => {
    for (const gymDays of [[], [1, 3, 5], [1, 2, 3, 4, 5, 6, 7]]) {
      for (const walk of ['little', 'some', 'lot'] as const) {
        const n = numbers({ gymDays, walk });
        expect(n.targetKcal).toBeLessThanOrEqual(n.currentKcal);
        expect(n.targetKcal).toBeGreaterThanOrEqual(1500);
        expect(n.weeks).toBeGreaterThan(0);
      }
    }
  });

  it('eats more to gain, and has no end date to stay fit', () => {
    const gain = numbers({ kind: 'gain', targetKg: 86 });
    expect(gain.targetKcal).toBeGreaterThan(gain.currentKcal);
    expect(numbers({ kind: 'fit', targetKg: 83.4 }).weeks).toBeNull();
  });

  it('rejects a goal weight on the wrong side, minors and missing answers', () => {
    expect(goalNumbers({ ...goal, targetKg: 90 })).toEqual({ ok: false, errors: { targetKg: 'range' } });
    expect(goalNumbers({ ...goal, age: 15 })).toMatchObject({ ok: false, errors: { age: 'minor' } });
    expect(goalNumbers({ ...goal, currentKg: NaN })).toMatchObject({ ok: false });
  });
});

describe('meals', () => {
  const eaten = (g: Partial<FitnessGoal>) => buildMeals({ ...goal, sameDaily: false, ...g }, 2000, names, ids())
    .flatMap((d) => d.meals.flatMap((m) => m.items.map((i) => i.foodId)));

  it('gives one day when the same food can repeat, else seven', () => {
    expect(buildMeals(goal, 2000, names, ids())).toHaveLength(1);
    expect(buildMeals({ ...goal, sameDaily: false }, 2000, names, ids())).toHaveLength(7);
  });

  it('lands near the calorie target', () => {
    const index = foodIndex([]);
    const total = buildMeals(goal, 2200, names, ids())[0].meals.reduce((sum, m) => sum + mealTotals(m, index).kcal, 0);
    expect(total).toBeGreaterThan(1900);
    expect(total).toBeLessThan(2500);
  });

  it('respects foods not ticked, vegetarian, vegan and avoided words', () => {
    expect(eaten({ foods: ['fish'] }).some((id) => /chicken|egg|beef|yogurt|curd|paneer|omelette/.test(id))).toBe(false);
    expect(eaten({ diet: 'vegetarian' }).some((id) => /chicken|fish|salmon|tuna|beef|turkey/.test(id))).toBe(false);
    expect(eaten({ diet: 'vegan' }).some((id) => /egg|omelette|yogurt|curd|paneer/.test(id))).toBe(false);
    expect(eaten({ avoid: 'rice, bananas' }).some((id) => /rice|banana/.test(id))).toBe(false);
    expect(foodAllowed('oats', { foods: [], diet: 'any', avoid: 'a' })).toBe(true);
  });
});

describe('variety and cheat meal', () => {
  const lunches = (g: Partial<FitnessGoal>) => buildMeals({ ...goal, ...g }, 2000, names, ids()).map((d) => d.meals[1].items.map((i) => i.foodId).join());

  it('keeps five days the same and changes the weekend', () => {
    const week = lunches({ menu: 'mix' });
    expect(week).toHaveLength(7);
    expect(new Set(week.slice(0, 5)).size).toBe(1);
    expect(week[5]).not.toBe(week[0]);
    expect(week[6]).not.toBe(week[5]);
  });

  it('puts one free dinner on the chosen day', () => {
    const week = buildMeals({ ...goal, menu: 'same', cheatDay: 6 }, 2000, { ...names, cheat: 'Cheat' }, ids());
    expect(week).toHaveLength(7);
    expect(week[5].meals[3]).toMatchObject({ name: 'Cheat', items: [{ foodId: 'cheat-meal', grams: 300 }] });
    expect(week.filter((d) => d.meals.some((m) => m.name === 'Cheat'))).toHaveLength(1);
  });

  it('estimates an hour of training by body weight', () => {
    expect(workoutKcal(83.4)).toBe(330);
  });
});

describe('nutrients', () => {
  it('has fibre only for foods of the table', () => {
    const ids_ = new Set(BUILTIN_FOODS.map((f) => f.id));
    expect(Object.keys(FIBRE_PER_100).filter((k) => !ids_.has(k))).toEqual([]);
    expect(fibreOf('oats', 50)).toBeCloseTo(5.3);
    expect(fibreOf('salmon', 100)).toBe(0);
    expect(fibreTarget(2200)).toBe(31);
  });

  it('sums the planned and the eaten part of a day', () => {
    const diet = { days: buildMeals(goal, 2200, names, ids()) };
    const first = diet.days[0].meals[0];
    const out = dayNutrition(diet, '2027-01-04', [first.id]);
    expect(out.eaten).toEqual(mealNutrients(first));
    expect(out.planned.proteinG).toBeGreaterThan(out.eaten.proteinG);
    expect(out.planned.fibreG).toBeGreaterThan(0);
    expect(dayNutrition(undefined, '2027-01-04').planned.kcal).toBe(0);
  });

  it('shows the first targets before the plan has started', () => {
    const later = { from: '2027-01-01', kcal: 2200, proteinG: 1, carbsG: 1, fatG: 1 };
    expect(shownTargets([later], '2026-12-23')).toBe(later);
    expect(shownTargets(undefined, '2026-12-23')).toBeUndefined();
  });
});

describe('workouts and plan', () => {
  it('follows the gym days, or gives home workouts', () => {
    expect(buildWorkouts([6, 2], ids()).map((d) => d.weekdays[0])).toEqual([2, 6]);
    const home = buildWorkouts([], ids());
    expect(home.map((d) => d.weekdays[0])).toEqual([1, 3, 5]);
    expect(home[0].name).toMatch(/Home/);
  });

  it('stores targets from the start date and drops later ones from a replaced plan', () => {
    const old = { from: '2027-06-01', kcal: 1, proteinG: 0, carbsG: 0, fatG: 0, goal: 'cut' as const };
    const out = buildGoalPlan(goal, {}, { diet: { days: [], targets: [old] } }, names, new Date(2026, 11, 22), ids())!;
    expect(out.fitnessPlan.diet?.targets?.map((t) => t.from)).toEqual(['2027-01-01']);
    expect(out.prefs.targets).toMatchObject({ stepsPerDay: 12000, waterMl: 3000, startedOn: '2027-01-01' });
    expect(out.prefs.profile?.birthDate).toBe('1990-12-22');
    expect(buildGoalPlan({ ...goal, age: 10 }, {}, undefined, names, new Date(), ids())).toBeNull();
  });

  it('counts the end date and progress toward the goal', () => {
    expect(goalEndDate(goal, 2)?.getDate()).toBe(15);
    expect(goalEndDate(goal, null)).toBeNull();
    expect(goalFraction(goal, 80.9)).toBeCloseTo(0.5);
    expect(goalFraction(goal, 90)).toBe(0);
    expect(goalFraction(goal, undefined)).toBe(0);
  });
});
