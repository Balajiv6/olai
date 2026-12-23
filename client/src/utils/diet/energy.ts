/**
 * Energy and macro calculator for diet plans. Pure functions, every result finite (no NaN, no division by zero).
 * An estimate for healthy adults, not medical advice. Formulas and limits are documented in `docs/fitness-plans.md`.
 */
import type { DietGoal, FitnessSex } from '../../types';
import { FLOOR_KCAL } from '../../constants/fitness';

const fin = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Mifflin-St Jeor BMR in kcal/day: 10 kg + 6.25 cm - 5 age + 5 (male) or - 161 (female). Never negative. */
export function bmr(sex: FitnessSex, kg: number, cm: number, age: number): number {
  return Math.max(0, 10 * fin(kg) + 6.25 * fin(cm) - 5 * fin(age) + (sex === 'male' ? 5 : -161));
}

/** kcal per step for a 70 kg person; scaled linearly by body weight. */
export const KCAL_PER_STEP_70KG = 0.04;

/** Daily movement (NEAT) from steps: about 0.04 kcal per step at 70 kg, scaled linearly by weight (kg / 70). */
export function neatFromSteps(steps: number, kg: number): number {
  return Math.max(0, fin(steps)) * KCAL_PER_STEP_70KG * (Math.max(0, fin(kg)) / 70);
}

export type StrengthIntensity = 'light' | 'moderate' | 'vigorous';
/** Resistance training METs (Compendium of Physical Activities: about 3.5 light to 6 vigorous). */
export const STRENGTH_MET: Record<StrengthIntensity, number> = { light: 3.5, moderate: 5, vigorous: 6 };

/**
 * kcal of one session from a MET value: (MET - 1) x kg x hours. The resting MET is subtracted because BMR already
 * counts it (net, so nothing is counted twice).
 */
export function metSessionKcal(met: number, kg: number, minutes: number): number {
  return Math.max(0, fin(met) - 1) * Math.max(0, fin(kg)) * (Math.max(0, fin(minutes)) / 60);
}

/** Average daily exercise kcal: kcal per session x sessions per week / 7. */
export function exerciseKcal(sessionsPerWeek: number, kcalPerSession: number): number {
  return (Math.max(0, fin(sessionsPerWeek)) * Math.max(0, fin(kcalPerSession))) / 7;
}

/** Thermic effect of food as a share of the daily intake. */
export const TEF_FRACTION = 0.1;

export interface TdeeInput {
  bmr: number; neatKcal: number; exerciseKcal: number;
  /** Fixed TEF in kcal instead of the solved 10% (a coach's rounded number, for example). */
  tefKcal?: number;
}
export interface TdeeResult { bmr: number; neat: number; exercise: number; tef: number; tdee: number }

/**
 * TDEE = BMR + NEAT + exercise + TEF, where TEF is 10% of what is eaten at maintenance. Solving
 * intake = base + 0.1 x intake gives intake = base / 0.9, so TEF = intake - base. Values are rounded to whole kcal.
 */
export function tdee(i: TdeeInput): TdeeResult {
  const b = Math.max(0, fin(i.bmr));
  const neat = Math.max(0, fin(i.neatKcal));
  const exercise = Math.max(0, fin(i.exerciseKcal));
  const base = b + neat + exercise;
  const tef = typeof i.tefKcal === 'number' && Number.isFinite(i.tefKcal) && i.tefKcal >= 0 ? i.tefKcal : base / (1 - TEF_FRACTION) - base;
  return { bmr: Math.round(b), neat: Math.round(neat), exercise: Math.round(exercise), tef: Math.round(tef), tdee: Math.round(base + tef) };
}

export const DIET_GOALS: DietGoal[] = ['cut', 'maintain', 'recomp', 'leanBulk'];
export const CUT_MIN = 0.1;
export const CUT_MAX = 0.25;
export const CUT_DEFAULT = 0.15;
export const LEAN_BULK = 0.1;

/** Daily kcal for a goal, rounded to 10: cut = TDEE minus 10-25% (15% default), maintain and recomposition = TDEE, lean bulk = +10%. */
export function goalKcal(tdeeKcal: number, goal: DietGoal, cutPct: number = CUT_DEFAULT): number {
  const t = Math.max(0, fin(tdeeKcal));
  const factor = goal === 'cut' ? 1 - clamp(fin(cutPct) || CUT_DEFAULT, CUT_MIN, CUT_MAX) : goal === 'leanBulk' ? 1 + LEAN_BULK : 1;
  return Math.round((t * factor) / 10) * 10;
}

/** Protein grams per kg body weight by goal (1.6-2.2 g/kg). */
export const PROTEIN_G_PER_KG: Record<DietGoal, number> = { cut: 2.2, recomp: 2, leanBulk: 1.8, maintain: 1.6 };
export const FAT_G_PER_KG = 0.8;
export const FAT_FLOOR_G_PER_KG = 0.6;
export const PROTEIN_WARN_G_PER_KG = 2.5;

export interface MacroTargets { proteinG: number; carbsG: number; fatG: number; /** kcal of the rounded grams (within 2 kcal of the target). */ kcal: number }

/**
 * Macros for a kcal target: protein by goal (g/kg), fat 0.8 g/kg, carbs the remaining kcal (4/4/9 kcal per g).
 * When the kcal do not cover that, fat drops to its 0.6 g/kg floor first, then protein, then fat; nothing is ever negative.
 * Grams are whole numbers; carbs absorb the rounding, so the kcal of the grams stay within 2 kcal of the target.
 */
export function macroTargets(kcal: number, kg: number, goal: DietGoal): MacroTargets {
  const k = Math.max(0, fin(kcal));
  const w = Math.max(0, fin(kg));
  let p = PROTEIN_G_PER_KG[goal] * w;
  let f = FAT_G_PER_KG * w;
  if (4 * p + 9 * f > k) f = Math.max(FAT_FLOOR_G_PER_KG * w, (k - 4 * p) / 9);
  if (4 * p + 9 * f > k) p = Math.max(0, (k - 9 * f) / 4);
  if (4 * p + 9 * f > k) f = k / 9;
  const proteinG = Math.round(p);
  let fatG = Math.round(f);
  if (4 * proteinG + 9 * fatG > k) fatG = Math.max(0, Math.floor((k - 4 * proteinG) / 9));
  const carbsG = Math.max(0, Math.round((k - 4 * proteinG - 9 * fatG) / 4));
  return { proteinG, carbsG, fatG, kcal: 4 * proteinG + 4 * carbsG + 9 * fatG };
}

/* ------------------------------------------------------------------ validation and the whole calculation */

export const CALC_LIMITS = {
  age: { min: 18, max: 100 }, heightCm: { min: 120, max: 230 }, weightKg: { min: 35, max: 300 },
  steps: { min: 0, max: 60000 }, sessionsPerWeek: { min: 0, max: 14 }, kcalPerSession: { min: 0, max: 1500 },
} as const;
export type CalcField = keyof typeof CALC_LIMITS | 'sex';
export type CalcError = 'required' | 'range' | 'minor';

export interface CalcInput {
  sex?: FitnessSex; age?: number; heightCm?: number; weightKg?: number;
  steps?: number; sessionsPerWeek?: number; kcalPerSession?: number;
  goal: DietGoal; cutPct?: number;
  /** Fixed NEAT / TEF in kcal (overrides steps / the solved 10%). */
  neatKcal?: number; tefKcal?: number;
}
export type CalcWarning = 'floor' | 'proteinHigh' | 'fatLow';
export interface CalcResult extends TdeeResult {
  targetKcal: number; floorKcal: number; macros: MacroTargets; warnings: CalcWarning[]; goal: DietGoal;
}
export type CalcOutcome = { ok: true; value: CalcResult } | { ok: false; errors: Partial<Record<CalcField, CalcError>> };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Checks every input against `CALC_LIMITS`; under 18 is `minor` (the calculator is for adults only). */
export function validateCalc(i: CalcInput): Partial<Record<CalcField, CalcError>> {
  const errors: Partial<Record<CalcField, CalcError>> = {};
  if (i.sex !== 'male' && i.sex !== 'female') errors.sex = 'required';
  (['age', 'heightCm', 'weightKg'] as const).forEach((k) => {
    const v = i[k];
    if (!isNum(v)) errors[k] = 'required';
    else if (k === 'age' && v >= 0 && v < CALC_LIMITS.age.min) errors.age = 'minor';
    else if (v < CALC_LIMITS[k].min || v > CALC_LIMITS[k].max) errors[k] = 'range';
  });
  (['steps', 'sessionsPerWeek', 'kcalPerSession'] as const).forEach((k) => {
    const v = i[k];
    if (v === undefined) return;
    if (!isNum(v) || v < CALC_LIMITS[k].min || v > CALC_LIMITS[k].max) errors[k] = 'range';
  });
  return errors;
}

/** BMR, NEAT, exercise, TEF, TDEE, goal kcal (with the safety floor) and macros, or the input errors. */
export function calculatePlan(i: CalcInput): CalcOutcome {
  const errors = validateCalc(i);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const sex = i.sex as FitnessSex;
  const kg = i.weightKg as number;
  const b = bmr(sex, kg, i.heightCm as number, i.age as number);
  const neat = isNum(i.neatKcal) && i.neatKcal >= 0 ? i.neatKcal : neatFromSteps(i.steps ?? 0, kg);
  const ex = exerciseKcal(i.sessionsPerWeek ?? 0, i.kcalPerSession ?? 0);
  const t = tdee({ bmr: b, neatKcal: neat, exerciseKcal: ex, tefKcal: i.tefKcal });
  const floorKcal = FLOOR_KCAL[sex];
  const warnings: CalcWarning[] = [];
  let targetKcal = goalKcal(t.tdee, i.goal, i.cutPct);
  if (targetKcal < floorKcal) { targetKcal = floorKcal; warnings.push('floor'); }
  const macros = macroTargets(targetKcal, kg, i.goal);
  if (macros.proteinG / kg > PROTEIN_WARN_G_PER_KG) warnings.push('proteinHigh');
  if (macros.fatG / kg < FAT_FLOOR_G_PER_KG) warnings.push('fatLow');
  return { ok: true, value: { ...t, targetKcal, floorKcal, macros, warnings, goal: i.goal } };
}

/** Macro warnings for targets typed or imported by hand. */
export function macroWarnings(m: { proteinG: number; fatG: number }, kg: number | undefined): CalcWarning[] {
  if (!isNum(kg) || kg <= 0) return [];
  const out: CalcWarning[] = [];
  if (fin(m.proteinG) / kg > PROTEIN_WARN_G_PER_KG) out.push('proteinHigh');
  if (fin(m.fatG) / kg < FAT_FLOOR_G_PER_KG) out.push('fatLow');
  return out;
}
