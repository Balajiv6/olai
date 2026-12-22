import { useMemo } from 'react';
import { useAppData } from '../../context/AppContext';
import { useFitnessLog, useFitnessPrefs } from '../../hooks/useFitnessLog';
import { DAILY_STEP_GOAL } from '../../constants/fitness';
import type { FitnessEntry, FitnessPrefs, MealSlot, WalkSession, WorkoutPlan } from '../../types';
import {
  dayKey, isDayMetFor, plannedForDate, progressForKey, projectWeight, resolveProfile, streak, stepsForDay, isWorkoutDone, weeklySummary,
  type DayContext,
} from '../../utils/fitnessHub';
import { calcCalorieTarget, calcWaterTarget, type CalorieResult } from '../../utils/nutrition/calories';

const NONE: never[] = [];

/** Everything the Fitness page and its sheets derive from the stored data for one moment in time. */
export function useFitnessModel(now: Date) {
  const { data } = useAppData();
  const { prefs, setPrefs } = useFitnessPrefs();
  const { log, setDay } = useFitnessLog();

  const entries: FitnessEntry[] = data?.fitnessEntries ?? NONE;
  const sessions: WalkSession[] = data?.walkSessions ?? NONE;
  const plans: WorkoutPlan[] = data?.workoutPlans ?? NONE;
  const meals: MealSlot[] = prefs.meals ?? NONE;
  const key = dayKey(now);

  return useMemo(() => {
    const targets: NonNullable<FitnessPrefs['targets']> = prefs.targets || {};
    const profile = resolveProfile(prefs, entries, now);
    const stepGoal = targets.stepsPerDay ?? DAILY_STEP_GOAL;
    const waterTarget = targets.waterMl ?? (profile.weightKg ? calcWaterTarget(profile.weightKg) : null);
    const calorie: CalorieResult = calcCalorieTarget(profile, { targetWeightKg: targets.weightKg, paceKgPerWeek: targets.paceKgPerWeek }, { formulaId: prefs.calories?.formulaId });
    const manual = prefs.calories?.mode === 'manual' && (prefs.calories.manualKcal ?? 0) > 0 ? (prefs.calories.manualKcal as number) : null;
    const kcalTarget = manual ?? (calorie.ok ? calorie.value.targetKcal : null);
    const ctx: DayContext = { log, sessions, plans, meals, stepGoal, waterTarget, kcalTarget };
    const progress = progressForKey(ctx, key);
    const dayLog = log?.[key];
    const planned = plannedForDate(plans, now);
    const workoutDone = planned.length > 0 && planned.every((w) => isWorkoutDone(dayLog, w));
    const steps = stepsForDay(dayLog, sessions, key);
    return {
      key, prefs, setPrefs, setDay, log, dayLog, entries, sessions, plans, meals, targets, profile, stepGoal, waterTarget, calorie, kcalTarget,
      ctx, progress, planned, workoutDone, steps,
      glassMl: prefs.glassMl || 250,
      weight: projectWeight(entries, targets, now),
      week: weeklySummary(now, ctx, entries),
      streak: streak(log, now, isDayMetFor(ctx)),
      hasTargets: Object.values(targets).some((v) => v !== undefined),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` is reduced to minute resolution through `key` plus the minute below
  }, [prefs, entries, sessions, plans, meals, log, key, setPrefs, setDay, Math.floor(now.getTime() / 60000)]);
}

export type FitnessModel = ReturnType<typeof useFitnessModel>;
