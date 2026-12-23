/**
 * Bridges between the diet/training plan (`AppData.fitnessPlan`) and the older Fitness shapes (`MealSlot`, `WorkoutPlan`)
 * that the rings, coach, streak and "Today's plan" read. One plan feeds everything; nothing is stored twice. Pure functions.
 */
import type { CustomFood, DietPlan, FitnessPlanData, MealSlot, PlanMeal, TrainingDay, TrainingPlan, WorkoutPlan } from '../../types';
import { weekdaysOf } from '../fitnessHub';
import { foodIndex, mealTotals } from './foods';
import { planDayFor } from './plan';
import { sanitizeFitnessPlan } from './sanitize';

/** Id of the single derived workout plan; the day log stores `{ planId, dayId }` with it. */
export const PLAN_WORKOUT_ID = 'plan';

/** Today's plan meals as kcal slots (ids are the plan meal ids, so ticks in the day log keep working). */
export function planMealSlots(diet: DietPlan | undefined, key: string): MealSlot[] {
  const day = planDayFor(diet, key);
  if (!day) return [];
  const index = foodIndex(diet?.customFoods);
  return day.meals.map((m) => ({ id: m.id, name: m.name, ...(m.time ? { time: m.time } : {}), kcal: Math.round(mealTotals(m, index).kcal) }));
}

/** The training plan as one `WorkoutPlan`, so the weekly schedule, workout ring and history read it. */
export function trainingAsWorkoutPlans(training: TrainingPlan | undefined): WorkoutPlan[] {
  if (!training || training.days.length === 0) return [];
  return [{
    id: PLAN_WORKOUT_ID, person: '', planName: training.name || '', createdAt: '', updatedAt: '',
    workoutDays: training.days.map((d) => ({
      id: d.id, name: d.name, weekdays: [...d.weekdays],
      exercises: d.exercises.map((e) => ({ type: e.name, sets: String(e.sets), reps: e.reps, ...(e.notes ? { notes: e.notes } : {}) })),
    })),
  }];
}

export const hasDietPlan = (p: FitnessPlanData | undefined): boolean => (p?.diet?.days.length ?? 0) > 0;
export const hasTrainingPlan = (p: FitnessPlanData | undefined): boolean => (p?.training?.days.length ?? 0) > 0;

/**
 * Converts the older kcal-only meals and workout plans into a plan, once, on request. Each meal becomes one own food
 * named after it (kcal only, macros unknown = 0). Exercises keep name, sets, reps and notes. Validated by the sanitizer.
 */
export function legacyToPlan(meals: MealSlot[] | undefined, plans: WorkoutPlan[] | undefined, makeId: () => string): FitnessPlanData {
  const customFoods: CustomFood[] = [];
  const planMeals: PlanMeal[] = (meals || []).filter((m) => m.kcal > 0 || m.name).map((m) => {
    const kcal = Math.max(0, Math.round(m.kcal || 0));
    const grams = 100 * Math.max(1, Math.ceil(kcal / 900));
    const id = `c-${makeId()}`.slice(0, 40);
    customFoods.push({ id, name: m.name || 'Meal', kcal: Math.round((kcal / (grams / 100)) * 10) / 10, proteinG: 0, carbsG: 0, fatG: 0 });
    return { id: makeId(), name: m.name || 'Meal', ...(m.time ? { time: m.time } : {}), items: kcal > 0 ? [{ foodId: id, grams }] : [] };
  });
  const days: TrainingDay[] = (plans || []).flatMap((p) => (p.workoutDays || []).map((d) => ({
    id: makeId(), name: d.name || p.planName || 'Workout', weekdays: weekdaysOf(d),
    exercises: (d.exercises || []).filter((e) => (e.type || '').trim()).map((e) => ({
      id: makeId(), name: e.type, sets: Math.min(20, Math.max(1, parseInt(e.sets, 10) || 3)), reps: e.reps || '', ...(e.notes ? { notes: e.notes } : {}),
    })),
  })));
  const raw: FitnessPlanData = {
    ...(planMeals.length ? { diet: { days: [{ id: makeId(), meals: planMeals }], ...(customFoods.length ? { customFoods } : {}) } } : {}),
    ...(days.length ? { training: { days } } : {}),
  };
  return sanitizeFitnessPlan(raw).plan;
}
