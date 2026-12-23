import { describe, it, expect } from 'vitest';
import {
  bmr, calculatePlan, exerciseKcal, goalKcal, macroTargets, macroWarnings, metSessionKcal, neatFromSteps, tdee, validateCalc,
  STRENGTH_MET, DIET_GOALS, type CalcInput,
} from './energy';

/** Worked example from a coach's recomposition sheet: 83 kg, 179 cm, 36 y, male, fixed NEAT 180, 5 x 350 kcal sessions, TEF 200. */
const WORKED: CalcInput = { sex: 'male', age: 36, heightCm: 179, weightKg: 83, neatKcal: 180, sessionsPerWeek: 5, kcalPerSession: 350, goal: 'recomp' };

describe('bmr (Mifflin-St Jeor)', () => {
  it('matches the worked example (1774) and the female offset', () => {
    expect(Math.round(bmr('male', 83, 179, 36))).toBe(1774);
    expect(bmr('male', 83, 179, 36) - bmr('female', 83, 179, 36)).toBe(166);
  });
  it('is never negative or NaN', () => {
    expect(bmr('female', NaN, Infinity, 0)).toBe(0);
    expect(bmr('female', 1, 1, 400)).toBe(0);
  });
});

describe('neat, exercise and MET helpers', () => {
  it('0.04 kcal per step at 70 kg, linear in weight', () => {
    expect(neatFromSteps(10000, 70)).toBeCloseTo(400, 6);
    expect(neatFromSteps(10000, 140)).toBeCloseTo(800, 6);
    expect(neatFromSteps(-5, 70)).toBe(0);
    expect(neatFromSteps(NaN, 70)).toBe(0);
  });
  it('averages sessions over the week', () => {
    expect(exerciseKcal(5, 350)).toBe(250);
    expect(exerciseKcal(0, 350)).toBe(0);
    expect(exerciseKcal(Number.NaN, 350)).toBe(0);
  });
  it('net MET kcal: (MET - 1) x kg x hours, strength 3.5-6 MET', () => {
    expect(metSessionKcal(STRENGTH_MET.moderate, 83, 60)).toBeCloseTo(332, 6);
    expect(STRENGTH_MET.light).toBe(3.5);
    expect(STRENGTH_MET.vigorous).toBe(6);
    expect(metSessionKcal(0.5, 80, 60)).toBe(0);
  });
});

describe('tdee', () => {
  it('reproduces the worked example with its fixed TEF of 200: 2404', () => {
    const r = tdee({ bmr: bmr('male', 83, 179, 36), neatKcal: 180, exerciseKcal: exerciseKcal(5, 350), tefKcal: 200 });
    expect(r).toEqual({ bmr: 1774, neat: 180, exercise: 250, tef: 200, tdee: 2404 });
  });
  it('solves TEF as 10% of intake: intake = base / 0.9 (about 2% above the rounded worked example)', () => {
    const r = tdee({ bmr: bmr('male', 83, 179, 36), neatKcal: 180, exerciseKcal: 250 });
    expect(r.tdee).toBe(2449);
    expect(r.tef).toBe(245);
    expect(Math.abs(r.tef - 0.1 * r.tdee)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.tdee - 2404) / 2404).toBeLessThan(0.02);
  });
  it('is finite for junk input', () => {
    const r = tdee({ bmr: NaN, neatKcal: -1, exerciseKcal: Infinity, tefKcal: -5 });
    Object.values(r).forEach((v) => expect(Number.isFinite(v)).toBe(true));
  });
});

describe('goalKcal', () => {
  it('cut 15% by default, 10-25% selectable and clamped; maintain/recomp = TDEE; lean bulk +10%', () => {
    expect(goalKcal(2000, 'cut')).toBe(1700);
    expect(goalKcal(2000, 'cut', 0.25)).toBe(1500);
    expect(goalKcal(2000, 'cut', 0.5)).toBe(1500);
    expect(goalKcal(2000, 'cut', 0.05)).toBe(1800);
    expect(goalKcal(2000, 'maintain')).toBe(2000);
    expect(goalKcal(2404, 'recomp')).toBe(2400);
    expect(goalKcal(2000, 'leanBulk')).toBe(2200);
    expect(goalKcal(NaN, 'leanBulk')).toBe(0);
  });
});

describe('macroTargets', () => {
  it('protein by goal, fat 0.8 g/kg, carbs the rest', () => {
    const m = macroTargets(2400, 83, 'recomp');
    expect(m.proteinG).toBe(166);
    expect(m.fatG).toBe(66);
    expect(m.carbsG).toBe(286);
    expect(macroTargets(2400, 80, 'cut').proteinG).toBe(176);
    expect(macroTargets(2400, 80, 'maintain').proteinG).toBe(128);
    expect(macroTargets(2400, 80, 'leanBulk').proteinG).toBe(144);
  });
  it('lowers fat to its floor, then protein, when kcal are short; never negative', () => {
    const m = macroTargets(1200, 120, 'cut');
    expect(m.fatG).toBe(72);
    expect(m.proteinG).toBe(138);
    expect(m.carbsG).toBe(0);
    const tiny = macroTargets(100, 300, 'cut');
    expect(tiny.proteinG).toBe(0);
    expect(tiny.carbsG).toBe(0);
    expect(tiny.fatG).toBeGreaterThanOrEqual(0);
    expect(macroTargets(0, 80, 'maintain')).toEqual({ proteinG: 0, carbsG: 0, fatG: 0, kcal: 0 });
    expect(macroTargets(NaN, NaN, 'maintain')).toEqual({ proteinG: 0, carbsG: 0, fatG: 0, kcal: 0 });
  });
  it('rounded grams sum back to the target within 2 kcal over a wide grid', () => {
    for (let kcal = 1200; kcal <= 4000; kcal += 37) {
      for (let kg = 40; kg <= 150; kg += 7) {
        DIET_GOALS.forEach((g) => {
          const m = macroTargets(kcal, kg, g);
          [m.proteinG, m.carbsG, m.fatG].forEach((v) => { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); });
          expect(Math.abs(m.kcal - kcal)).toBeLessThanOrEqual(2);
        });
      }
    }
  });
});

describe('validateCalc and calculatePlan', () => {
  it('worked example: TDEE 2404 and a 2400 kcal recomposition target', () => {
    const r = calculatePlan({ ...WORKED, tefKcal: 200 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.bmr).toBe(1774);
    expect(r.value.tdee).toBe(2404);
    expect(r.value.targetKcal).toBe(2400);
    expect(r.value.warnings).toEqual([]);
    expect(r.value.macros.proteinG).toBe(166);
  });
  it('uses steps for NEAT when no fixed NEAT is given', () => {
    const r = calculatePlan({ sex: 'male', age: 36, heightCm: 179, weightKg: 83, steps: 12000, goal: 'maintain' });
    expect(r.ok && r.value.neat).toBe(569);
  });
  it('adults only: under 18 is a "minor" error and no result', () => {
    const r = calculatePlan({ ...WORKED, age: 16 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.age).toBe('minor');
  });
  it('rejects missing and unrealistic inputs field by field', () => {
    expect(validateCalc({ goal: 'cut' })).toEqual({ sex: 'required', age: 'required', heightCm: 'required', weightKg: 'required' });
    expect(validateCalc({ ...WORKED, age: 150, heightCm: 90, weightKg: 500, steps: -1, sessionsPerWeek: 30, kcalPerSession: 9000 }))
      .toEqual({ age: 'range', heightCm: 'range', weightKg: 'range', steps: 'range', sessionsPerWeek: 'range', kcalPerSession: 'range' });
    expect(validateCalc({ ...WORKED, age: -3 })).toEqual({ age: 'range' });
    expect(validateCalc({ ...WORKED, weightKg: NaN })).toEqual({ weightKg: 'required' });
  });
  it('clamps to the calorie floor (1200 women / 1500 men) with a warning', () => {
    const r = calculatePlan({ sex: 'female', age: 60, heightCm: 150, weightKg: 45, goal: 'cut', cutPct: 0.25 });
    expect(r.ok && r.value.targetKcal).toBe(1200);
    expect(r.ok && r.value.warnings).toContain('floor');
    const m = calculatePlan({ sex: 'male', age: 90, heightCm: 150, weightKg: 40, goal: 'cut', cutPct: 0.25 });
    expect(m.ok && m.value.targetKcal).toBe(1500);
  });
  it('warns on very high protein and very low fat for typed targets', () => {
    expect(macroWarnings({ proteinG: 260, fatG: 40 }, 80)).toEqual(['proteinHigh', 'fatLow']);
    expect(macroWarnings({ proteinG: 160, fatG: 70 }, 80)).toEqual([]);
    expect(macroWarnings({ proteinG: 999, fatG: 0 }, undefined)).toEqual([]);
  });
});
