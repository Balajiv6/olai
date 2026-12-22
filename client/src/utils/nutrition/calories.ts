import type { MealSlot } from '../../types';
import { FLOOR_KCAL, KCAL_PER_KG, WATER_MAX_ML, WATER_MIN_ML, WATER_ML_PER_KG } from '../../constants/fitness';
import { ACTIVITY_FACTORS, BMR_FORMULAS, DEFAULT_FORMULA_ID, type ActivityLevel, type BmrInput } from './formulas';

export interface CalorieProfile extends BmrInput { activity: ActivityLevel }
export interface CalorieGoal { targetWeightKg?: number; paceKgPerWeek?: number /* magnitude, > 0 */ }
export interface CalorieOptions {
  formulaId?: string; kcalPerKg?: number; maxDeficitFraction?: number; maxLossKgPerWeek?: number;
  maxLossFractionPerWeek?: number; maxGainKgPerWeek?: number; floorKcal?: { male: number; female: number };
}
export interface Macros { proteinG: number; carbsG: number; fatG: number }
export type Direction = 'lose' | 'maintain' | 'gain';
export type MissingField = 'sex' | 'age' | 'heightCm' | 'weightKg' | 'activity' | 'bodyFatPct';
export interface CalorieTarget {
  bmr: number; tdee: number; targetKcal: number; dailyDeltaKcal: number; direction: Direction;
  appliedPaceKgPerWeek: number; clamped: ('rate' | 'deficit' | 'floor')[]; floorKcal: number; macros: Macros;
  formulaId: string; warnings: ('targetBmiLow' | 'targetBmiHigh')[];
}
export type CalorieResult = { ok: true; value: CalorieTarget } | { ok: false; missing: MissingField[] };

/** Adherence: within +-10% of the target costs nothing, then the score falls to 0 over a further 30%. */
export const ADHERENCE_BAND = 0.1;
export const ADHERENCE_FALLOFF = 0.3;
/** Deadband around the target weight: closer than this means maintain. */
export const MAINTAIN_DEADBAND_KG = 0.5;
export const DEFAULT_LOSE_PACE = 0.5;
export const DEFAULT_GAIN_PACE = 0.25;

const pos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const round10 = (n: number) => Math.round(n / 10) * 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function calcMacros(targetKcal: number, weightKg: number, direction: Direction): Macros {
  const kcal = pos(targetKcal) ? targetKcal : 0;
  const kg = pos(weightKg) ? weightKg : 0;
  const perKg = direction === 'maintain' ? 1.2 : 1.6;
  const proteinG = Math.min(perKg * kg, (kcal * 0.35) / 4);
  const fatG = (kcal * 0.25) / 9;
  const carbsG = Math.max(0, (kcal - proteinG * 4 - fatG * 9) / 4);
  return { proteinG: Math.round(proteinG), carbsG: Math.round(carbsG), fatG: Math.round(fatG) };
}

/** Daily water target in ml: `mlPerKg` per kg, rounded to 50, clamped to 1500..4000. */
export function calcWaterTarget(weightKg: number, mlPerKg: number = WATER_ML_PER_KG): number {
  const raw = pos(weightKg) && pos(mlPerKg) ? weightKg * mlPerKg : 0;
  return clamp(Math.round(raw / 50) * 50, WATER_MIN_ML, WATER_MAX_ML);
}

export function calcCalorieTarget(profile: Partial<CalorieProfile>, goal: CalorieGoal = {}, opts: CalorieOptions = {}): CalorieResult {
  const formulaId = opts.formulaId && BMR_FORMULAS[opts.formulaId] ? opts.formulaId : DEFAULT_FORMULA_ID;
  const rawBmr = BMR_FORMULAS[formulaId].fn(profile);
  const factor = profile.activity ? ACTIVITY_FACTORS[profile.activity] : undefined;
  if (rawBmr === null || !factor) {
    const missing: MissingField[] = [];
    if (formulaId === 'katch-mcardle') {
      if (!pos(profile.weightKg)) missing.push('weightKg');
      if (!pos(profile.bodyFatPct) || profile.bodyFatPct >= 100) missing.push('bodyFatPct');
    } else {
      if (profile.sex !== 'male' && profile.sex !== 'female') missing.push('sex');
      if (!pos(profile.age)) missing.push('age');
      if (!pos(profile.heightCm)) missing.push('heightCm');
      if (!pos(profile.weightKg)) missing.push('weightKg');
    }
    if (!factor) missing.push('activity');
    return { ok: false, missing };
  }

  const weightKg = profile.weightKg as number;
  const kcalPerKg = opts.kcalPerKg ?? KCAL_PER_KG;
  const maxDeficit = opts.maxDeficitFraction ?? 0.25;
  const maxLoss = opts.maxLossKgPerWeek ?? 1;
  const maxLossFrac = opts.maxLossFractionPerWeek ?? 0.01;
  const maxGain = opts.maxGainKgPerWeek ?? 0.5;
  const floorMap = opts.floorKcal ?? FLOOR_KCAL;
  // Katch-McArdle needs no sex, so it may be missing: then use the LOWER (safer for the user to be reminded of) floor rather than assuming male.
  const floorKcal = profile.sex === 'male' ? floorMap.male : profile.sex === 'female' ? floorMap.female : Math.min(floorMap.male, floorMap.female);

  const bmr = Math.round(rawBmr);
  const tdee = Math.round(rawBmr * factor);
  const diff = pos(goal.targetWeightKg) ? goal.targetWeightKg - weightKg : 0;
  const direction: Direction = Math.abs(diff) < MAINTAIN_DEADBAND_KG ? 'maintain' : diff < 0 ? 'lose' : 'gain';
  const clamped: CalorieTarget['clamped'] = [];

  let pace = 0;
  let delta = 0;
  let targetKcal = tdee;
  if (direction !== 'maintain') {
    const wanted = pos(goal.paceKgPerWeek) ? goal.paceKgPerWeek : direction === 'lose' ? DEFAULT_LOSE_PACE : DEFAULT_GAIN_PACE;
    const cap = direction === 'lose' ? Math.min(maxLoss, maxLossFrac * weightKg) : maxGain;
    pace = Math.min(wanted, cap);
    if (pace < wanted) clamped.push('rate');
    delta = (pace * kcalPerKg) / 7;
    if (direction === 'lose' && delta > maxDeficit * tdee) {
      delta = maxDeficit * tdee;
      clamped.push('deficit');
    }
    delta = Math.round(delta);
    targetKcal = round10(direction === 'lose' ? tdee - delta : tdee + delta);
    if (direction === 'lose' && targetKcal < floorKcal) {
      targetKcal = floorKcal;
      clamped.push('floor');
    }
  } else if (targetKcal < floorKcal) {
    targetKcal = floorKcal;
    clamped.push('floor');
  }

  const warnings: CalorieTarget['warnings'] = [];
  if (pos(goal.targetWeightKg) && pos(profile.heightCm)) {
    const m = profile.heightCm / 100;
    const bmi = goal.targetWeightKg / (m * m);
    if (bmi < 18.5) warnings.push('targetBmiLow');
    else if (bmi > 30) warnings.push('targetBmiHigh');
  }

  return {
    ok: true,
    value: {
      bmr, tdee, targetKcal, dailyDeltaKcal: targetKcal - tdee, direction,
      appliedPaceKgPerWeek: Math.round(pace * 100) / 100, clamped, floorKcal,
      macros: calcMacros(targetKcal, weightKg, direction), formulaId, warnings,
    },
  };
}

const SLOT_WEIGHTS: Record<string, number> = { breakfast: 25, lunch: 30, snack: 10, dinner: 30 };

/** kcal per slot id (breakfast/lunch/snack/dinner); multiples of 10, the last slot absorbs the remainder so the sum equals the target. */
export function suggestMealSplit(targetKcal: number, slots: string[]): number[] {
  if (slots.length === 0) return [];
  const total = pos(targetKcal) ? Math.round(targetKcal) : 0;
  const snackCount = slots.filter((s) => s === 'snack').length;
  const w = slots.map((s) => (s === 'snack' && snackCount > 1 ? SLOT_WEIGHTS.snack / 2 : SLOT_WEIGHTS[s] ?? 10));
  const sum = w.reduce((a, b) => a + b, 0);
  const out = w.map((x) => round10((total * x) / sum));
  const head = out.slice(0, -1).reduce((a, b) => a + b, 0);
  out[out.length - 1] = Math.max(0, total - head);
  return out;
}

/** Kcal eaten by ticked meals plus extras. */
export function eatenKcal(meals: MealSlot[], done: string[], extraKcal = 0): number {
  const ticked = meals.filter((m) => done.includes(m.id)).reduce((s, m) => s + (m.kcal || 0), 0);
  return ticked + (Number.isFinite(extraKcal) && extraKcal > 0 ? extraKcal : 0);
}

/** Day adherence 0..100 from "meals ticked" and "kcal near the target"; `null` when neither can be judged. */
export function dietAdherence(input: { meals: MealSlot[]; done: string[]; extraKcal?: number; targetKcal: number | null }): number | null {
  const { meals, done, extraKcal = 0, targetKcal } = input;
  const parts: number[] = [];
  if (meals.length > 0) parts.push((meals.filter((m) => done.includes(m.id)).length / meals.length) * 100);
  const eaten = eatenKcal(meals, done, extraKcal);
  if (pos(targetKcal) && eaten > 0) {
    const dev = Math.abs(eaten / targetKcal - 1);
    parts.push(clamp(100 - Math.max(0, dev - ADHERENCE_BAND) * (100 / ADHERENCE_FALLOFF), 0, 100));
  }
  if (parts.length === 0) return null;
  return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
}
