import type { FitnessEntry } from '../types';
import type { Tone } from '../components/ui/types';

export const inToCm = (inches: number) => inches * 2.54;

/** BMI from height in inches and weight in kg. */
export function calcBmi(heightIn?: number, weight?: number): number | undefined {
  if (!heightIn || !weight || heightIn <= 0) return undefined;
  const heightCm = inToCm(heightIn);
  return Math.round((weight / Math.pow(heightCm / 100, 2)) * 10) / 10;
}

/** U.S. Navy circumference method; all lengths in inches. */
export function calcBodyFat(
  gender?: 'male' | 'female',
  heightIn?: number,
  waistIn?: number,
  neckIn?: number,
  hipsIn?: number,
): number | undefined {
  if (!gender || !heightIn || !waistIn || !neckIn || heightIn <= 0) return undefined;
  const heightCm = inToCm(heightIn);
  const waistCm = inToCm(waistIn);
  const neckCm = inToCm(neckIn);

  if (gender === 'male') {
    const diff = waistCm - neckCm;
    if (diff <= 0) return undefined;
    const bf = 86.010 * Math.log10(diff) - 70.041 * Math.log10(heightCm) + 36.76;
    return Math.round(bf * 10) / 10;
  }
  if (!hipsIn) return undefined;
  const hipsCm = inToCm(hipsIn);
  const diff = waistCm + hipsCm - neckCm;
  if (diff <= 0) return undefined;
  const bf = 163.205 * Math.log10(diff) - 97.684 * Math.log10(heightCm) - 78.387;
  return Math.round(bf * 10) / 10;
}

export function recalcEntry(entry: FitnessEntry): FitnessEntry {
  return {
    ...entry,
    bmi: calcBmi(entry.height, entry.weight),
    bodyFat: calcBodyFat(entry.gender, entry.height, entry.waist, entry.neck, entry.hips),
  };
}

/** Chip tone for a BMI value (text always accompanies it). */
export function bmiTone(bmi: number): Tone {
  return bmi < 18.5 ? 'info' : bmi < 25 ? 'ok' : bmi < 30 ? 'warn' : 'bad';
}

/** Chip tone for a body-fat percentage. */
export function bodyFatTone(bf: number): Tone {
  return bf < 14 ? 'info' : bf < 21 ? 'ok' : bf < 31 ? 'warn' : 'bad';
}

/** Which inputs are missing so body fat could not be calculated. */
export function missingBodyFatFields(e: Pick<FitnessEntry, 'gender' | 'height' | 'waist' | 'neck' | 'hips'>): string[] {
  const missing: string[] = [];
  if (!e.gender) missing.push('gender');
  if (!e.height) missing.push('height');
  if (!e.waist) missing.push('waist');
  if (!e.neck) missing.push('neck');
  if (e.gender === 'female' && !e.hips) missing.push('hips');
  return missing;
}

/** Weight change of an entry vs the nearest earlier entry that has a weight (1 decimal); undefined when not comparable. */
export function weightDelta(entries: FitnessEntry[], entry: FitnessEntry): number | undefined {
  if (!entry.weight) return undefined;
  const prev = entries
    .filter((e) => e.weight && e.weight > 0 && e.date < entry.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!prev) return undefined;
  return Math.round((entry.weight - (prev.weight as number)) * 10) / 10;
}
