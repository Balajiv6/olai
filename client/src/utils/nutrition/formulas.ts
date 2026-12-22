/**
 * BMR formulas. This is the only file with formula coefficients: plugging in another formula means adding
 * one entry to `BMR_FORMULAS` (with golden test vectors) and an i18n label.
 */
export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';

export interface BmrInput { sex: Sex; age: number; heightCm: number; weightKg: number; bodyFatPct?: number }
/** kcal/day, `null` when a required input is missing or not a positive finite number. */
export type BmrFormula = (p: Partial<BmrInput>) => number | null;

const pos = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

export const mifflinStJeor: BmrFormula = ({ sex, age, heightCm, weightKg }) => {
  if ((sex !== 'male' && sex !== 'female') || !pos(age) || !pos(heightCm) || !pos(weightKg)) return null;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
};

export const katchMcArdle: BmrFormula = ({ weightKg, bodyFatPct }) => {
  if (!pos(weightKg) || !pos(bodyFatPct) || bodyFatPct >= 100) return null;
  return 370 + 21.6 * (weightKg * (1 - bodyFatPct / 100));
};

export const BMR_FORMULAS: Record<string, { labelKey: string; fn: BmrFormula }> = {
  'mifflin-st-jeor': { labelKey: 'fitnessHub.formulaMifflin', fn: mifflinStJeor },
  'katch-mcardle': { labelKey: 'fitnessHub.formulaKatch', fn: katchMcArdle },
};
export const DEFAULT_FORMULA_ID = 'mifflin-st-jeor';

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9 };
export const ACTIVITY_LEVELS = Object.keys(ACTIVITY_FACTORS) as ActivityLevel[];
