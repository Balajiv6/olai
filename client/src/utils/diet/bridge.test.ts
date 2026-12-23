import { describe, it, expect } from 'vitest';
import type { DietPlan, TrainingPlan, WorkoutPlan } from '../../types';
import { hasDietPlan, hasTrainingPlan, legacyToPlan, planMealSlots, trainingAsWorkoutPlans, PLAN_WORKOUT_ID } from './bridge';
import { buildWeekSchedule } from '../fitnessHub';

const MON = '2030-01-07';
const diet: DietPlan = {
  days: [
    { id: 'd1', meals: [{ id: 'b1', name: 'Breakfast', time: '08:00', items: [{ foodId: 'oats', grams: 50 }, { foodId: 'banana', grams: 100 }] }] },
    { id: 'd2', meals: [{ id: 'b2', name: 'Lunch', items: [{ foodId: 'rice-white', grams: 100 }] }] },
  ],
};

describe('plan to rings', () => {
  it("today's meals as kcal slots with the plan meal ids", () => {
    expect(planMealSlots(diet, MON)).toEqual([{ id: 'b1', name: 'Breakfast', time: '08:00', kcal: 284 }]);
    expect(planMealSlots(diet, '2030-01-08')).toEqual([{ id: 'b2', name: 'Lunch', kcal: 130 }]);
    expect(planMealSlots(undefined, MON)).toEqual([]);
  });
  it('training days become one schedulable workout plan', () => {
    const t: TrainingPlan = { name: 'PPL', days: [{ id: 'push', name: 'Push', weekdays: [1, 4], exercises: [{ id: 'e', name: 'Bench', sets: 4, reps: '8', notes: 'n' }] }] };
    const plans = trainingAsWorkoutPlans(t);
    expect(plans[0].id).toBe(PLAN_WORKOUT_ID);
    expect(plans[0].workoutDays[0].exercises[0]).toEqual({ type: 'Bench', sets: '4', reps: '8', notes: 'n' });
    expect(buildWeekSchedule(plans)[4].map((w) => w.name)).toEqual(['Push']);
    expect(trainingAsWorkoutPlans({ days: [] })).toEqual([]);
    expect(hasTrainingPlan({ training: t })).toBe(true);
    expect(hasDietPlan({})).toBe(false);
  });
});

describe('legacyToPlan', () => {
  it('turns kcal meals into own foods and keeps exercises, all sanitizer-valid', () => {
    let n = 0;
    const legacy: WorkoutPlan[] = [{
      id: 'p', person: 'x', planName: 'Chest', createdAt: '', updatedAt: '',
      workoutDays: [{ id: 'old', name: '', dayOfWeek: 'Monday', exercises: [{ type: 'Bench', sets: 'four', reps: '8-12', notes: 'Slow' }, { type: ' ', sets: '3', reps: '' }] }],
    }];
    const out = legacyToPlan([{ id: 'm', name: 'Lunch', time: '13:00', kcal: 1300 }, { id: 'z', name: '', kcal: 0 }], legacy, () => `id${(n += 1)}`);
    const meal = out.diet!.days[0].meals[0];
    expect(meal).toMatchObject({ name: 'Lunch', time: '13:00' });
    expect(meal.items[0].grams).toBe(200);
    expect(out.diet!.customFoods![0]).toMatchObject({ name: 'Lunch', kcal: 650 });
    expect(out.training!.days[0]).toMatchObject({ name: 'Chest', weekdays: [1] });
    expect(out.training!.days[0].exercises).toEqual([{ id: expect.any(String), name: 'Bench', sets: 3, reps: '8-12', notes: 'Slow' }]);
    expect(legacyToPlan(undefined, undefined, () => 'x')).toEqual({});
  });
});
