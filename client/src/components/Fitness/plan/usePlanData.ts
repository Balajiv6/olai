import { useCallback, useRef } from 'react';
import { useAppData } from '../../../context/AppContext';
import type { DietPlan, FitnessPlanData, TrainingPlan } from '../../../types';

const EMPTY: FitnessPlanData = {};

/** Reads and writes `AppData.fitnessPlan` with immutable updates; quick successive writes build on the latest value. */
export function usePlanData() {
  const { data, updateData } = useAppData();
  const plan = data?.fitnessPlan ?? EMPTY;
  const ref = useRef<FitnessPlanData>(plan);
  ref.current = plan;

  const setPlan = useCallback((update: (prev: FitnessPlanData) => FitnessPlanData) => {
    const next = update(ref.current);
    ref.current = next;
    return updateData({ fitnessPlan: next });
  }, [updateData]);

  const setDiet = useCallback((update: (prev: DietPlan) => DietPlan) => setPlan((p) => ({ ...p, diet: update(p.diet ?? { days: [] }) })), [setPlan]);
  const setTraining = useCallback((update: (prev: TrainingPlan) => TrainingPlan) => setPlan((p) => ({ ...p, training: update(p.training ?? { days: [] }) })), [setPlan]);

  return { plan, setPlan, setDiet, setTraining };
}

export type PlanData = ReturnType<typeof usePlanData>;
