import { describe, it, expect } from 'vitest';
import {
  calcCalorieTarget, calcMacros, calcWaterTarget, suggestMealSplit, dietAdherence, eatenKcal, ADHERENCE_BAND, ADHERENCE_FALLOFF,
  type CalorieProfile, type CalorieResult,
} from './calories';
import { BMR_FORMULAS, DEFAULT_FORMULA_ID, katchMcArdle, mifflinStJeor, ACTIVITY_LEVELS } from './formulas';
import type { MealSlot } from '../../types';

const ok = (r: CalorieResult) => {
  if (!r.ok) throw new Error(`expected ok, missing ${r.missing.join(',')}`);
  return r.value;
};
const man: CalorieProfile = { sex: 'male', age: 35, heightCm: 180, weightKg: 80, activity: 'moderate' };

describe('formulas', () => {
  it('Mifflin-St Jeor by hand', () => {
    expect(mifflinStJeor({ sex: 'male', age: 35, heightCm: 180, weightKg: 80 })).toBe(1755);
    expect(mifflinStJeor({ sex: 'female', age: 30, heightCm: 165, weightKg: 65 })).toBeCloseTo(1370.25, 5);
  });
  it('returns null for missing, zero, negative or NaN inputs', () => {
    expect(mifflinStJeor({ sex: 'male', age: 0, heightCm: 180, weightKg: 80 })).toBeNull();
    expect(mifflinStJeor({ sex: 'male', age: 30, heightCm: -1, weightKg: 80 })).toBeNull();
    expect(mifflinStJeor({ sex: 'male', age: 30, heightCm: 180, weightKg: NaN })).toBeNull();
    expect(mifflinStJeor({ age: 30, heightCm: 180, weightKg: 80 })).toBeNull();
  });
  it('Katch-McArdle needs body fat', () => {
    expect(katchMcArdle({ weightKg: 80 })).toBeNull();
    expect(katchMcArdle({ weightKg: 80, bodyFatPct: 100 })).toBeNull();
    expect(katchMcArdle({ weightKg: 80, bodyFatPct: 20 })).toBeCloseTo(370 + 21.6 * 64, 5);
  });
  it('registry has a default and every entry has a label key', () => {
    expect(BMR_FORMULAS[DEFAULT_FORMULA_ID]).toBeDefined();
    Object.values(BMR_FORMULAS).forEach((f) => expect(f.labelKey).toMatch(/^fitnessHub\./));
    expect(ACTIVITY_LEVELS).toHaveLength(5);
  });
});

describe('calcCalorieTarget golden vectors', () => {
  it('male lose 8 kg at 0.5 kg/week: no clamp', () => {
    const v = ok(calcCalorieTarget(man, { targetWeightKg: 72, paceKgPerWeek: 0.5 }));
    expect(v.bmr).toBe(1755);
    expect(v.tdee).toBe(2720);
    expect(v.dailyDeltaKcal).toBe(-550);
    expect(v.targetKcal).toBe(2170);
    expect(v.direction).toBe('lose');
    expect(v.clamped).toEqual([]);
    expect(v.macros).toEqual({ proteinG: 128, carbsG: 279, fatG: 60 });
  });
  it('female at 1.0 kg/week: rate capped to 1 percent of body weight, then the 25 percent deficit cap', () => {
    const v = ok(calcCalorieTarget({ sex: 'female', age: 30, heightCm: 165, weightKg: 65, activity: 'sedentary' }, { targetWeightKg: 55, paceKgPerWeek: 1 }));
    expect(v.bmr).toBe(1370);
    expect(v.tdee).toBe(1644);
    expect(v.appliedPaceKgPerWeek).toBe(0.65);
    expect(v.dailyDeltaKcal).toBe(-414); // always targetKcal - tdee (the target is rounded to 10)
    expect(v.dailyDeltaKcal).toBe(v.targetKcal - v.tdee);
    expect(v.targetKcal).toBe(1230);
    expect(v.clamped).toEqual(['rate', 'deficit']);
  });
  it('low calorie result is raised to the sex floor', () => {
    const v = ok(calcCalorieTarget({ sex: 'female', age: 40, heightCm: 160, weightKg: 50, activity: 'sedentary' }, { targetWeightKg: 45 }));
    expect(v.bmr).toBe(1139);
    expect(v.tdee).toBe(1367);
    expect(v.targetKcal).toBe(1200);
    expect(v.floorKcal).toBe(1200);
    expect(v.clamped).toContain('floor');
    expect(v.dailyDeltaKcal).toBe(-167); // 1200 - 1367
    expect(v.dailyDeltaKcal).toBe(v.targetKcal - v.tdee);
  });
  it('uses the male floor of 1500 for a male', () => {
    const v = ok(calcCalorieTarget({ sex: 'male', age: 60, heightCm: 160, weightKg: 55, activity: 'sedentary' }, { targetWeightKg: 50, paceKgPerWeek: 0.5 }));
    expect(v.targetKcal).toBeGreaterThanOrEqual(1500);
  });
  it('maintain without a goal equals TDEE', () => {
    const v = ok(calcCalorieTarget(man));
    expect(v.direction).toBe('maintain');
    expect(v.targetKcal).toBe(2720);
    expect(v.dailyDeltaKcal).toBe(0);
    expect(v.macros.proteinG).toBe(96);
  });
  it('target within the 0.5 kg deadband is maintain', () => {
    expect(ok(calcCalorieTarget(man, { targetWeightKg: 79.6 })).direction).toBe('maintain');
  });
  it('gain at the default 0.25 kg/week adds 275 kcal', () => {
    const v = ok(calcCalorieTarget({ sex: 'male', age: 25, heightCm: 175, weightKg: 70, activity: 'light' }, { targetWeightKg: 75 }));
    expect(v.direction).toBe('gain');
    expect(v.dailyDeltaKcal).toBe(v.targetKcal - v.tdee);
    expect(v.dailyDeltaKcal).toBe(279);
    expect(v.targetKcal).toBe(2580);
  });
  it('caps a gain pace at 0.5 kg/week', () => {
    const v = ok(calcCalorieTarget({ sex: 'male', age: 25, heightCm: 175, weightKg: 70, activity: 'light' }, { targetWeightKg: 75, paceKgPerWeek: 2 }));
    expect(v.appliedPaceKgPerWeek).toBe(0.5);
    expect(v.clamped).toContain('rate');
  });
  it('warns about unhealthy target BMI only when the height is known', () => {
    expect(ok(calcCalorieTarget(man, { targetWeightKg: 55 })).warnings).toEqual(['targetBmiLow']);
    expect(ok(calcCalorieTarget(man, { targetWeightKg: 100 })).warnings).toEqual(['targetBmiHigh']);
    expect(ok(calcCalorieTarget(man, { targetWeightKg: 72 })).warnings).toEqual([]);
  });
});

describe('calcCalorieTarget inputs', () => {
  it('lists every missing field', () => {
    const r = calcCalorieTarget({});
    expect(r).toEqual({ ok: false, missing: ['sex', 'age', 'heightCm', 'weightKg', 'activity'] });
  });
  it('lists only what is missing', () => {
    expect(calcCalorieTarget({ ...man, age: undefined })).toEqual({ ok: false, missing: ['age'] });
    expect(calcCalorieTarget({ ...man, activity: undefined })).toEqual({ ok: false, missing: ['activity'] });
  });
  it('unknown formula id falls back to the default', () => {
    expect(ok(calcCalorieTarget(man, {}, { formulaId: 'nope' })).formulaId).toBe(DEFAULT_FORMULA_ID);
  });
  it('Katch-McArdle reports missing body fat, and works with it', () => {
    expect(calcCalorieTarget(man, {}, { formulaId: 'katch-mcardle' })).toEqual({ ok: false, missing: ['bodyFatPct'] });
    expect(calcCalorieTarget({ ...man, weightKg: NaN, bodyFatPct: 0 }, {}, { formulaId: 'katch-mcardle' })).toEqual({ ok: false, missing: ['weightKg', 'bodyFatPct'] });
    const v = ok(calcCalorieTarget({ ...man, bodyFatPct: 20 }, {}, { formulaId: 'katch-mcardle' }));
    expect(v.formulaId).toBe('katch-mcardle');
    expect(v.bmr).toBe(Math.round(370 + 21.6 * 64));
  });
  it('never throws on NaN, negative or zero numbers', () => {
    for (const bad of [NaN, -5, 0, Infinity]) {
      expect(() => calcCalorieTarget({ ...man, weightKg: bad, age: bad, heightCm: bad })).not.toThrow();
      expect(calcCalorieTarget({ ...man, weightKg: bad }).ok).toBe(false);
    }
    expect(ok(calcCalorieTarget(man, { targetWeightKg: NaN, paceKgPerWeek: -1 })).direction).toBe('maintain');
  });
  it('a negative pace uses the default pace', () => {
    expect(ok(calcCalorieTarget(man, { targetWeightKg: 70, paceKgPerWeek: -1 })).appliedPaceKgPerWeek).toBe(0.5);
  });
  it('raises a maintain target below the floor to the floor', () => {
    const v = ok(calcCalorieTarget({ sex: 'female', age: 80, heightCm: 140, weightKg: 35, activity: 'sedentary' }));
    expect(v.targetKcal).toBe(1200);
    expect(v.clamped).toEqual(['floor']);
    expect(v.dailyDeltaKcal).toBe(v.targetKcal - v.tdee);
    expect(v.dailyDeltaKcal).toBeGreaterThan(0); // lifted up to the floor
  });
  it('Katch-McArdle without a stored sex uses the lower safety floor, not the male 1500', () => {
    const p = { weightKg: 40, bodyFatPct: 20, activity: 'sedentary' as const };
    const v = ok(calcCalorieTarget(p, { targetWeightKg: 35 }, { formulaId: 'katch-mcardle' }));
    expect(v.floorKcal).toBe(1200);
    expect(v.targetKcal).toBe(1200);
    expect(v.clamped).toContain('floor');
    expect(v.dailyDeltaKcal).toBe(v.targetKcal - v.tdee);
    expect(ok(calcCalorieTarget({ ...p, sex: 'male' }, { targetWeightKg: 35 }, { formulaId: 'katch-mcardle' })).floorKcal).toBe(1500);
  });
  it('options override the safety constants', () => {
    const v = ok(calcCalorieTarget(man, { targetWeightKg: 60, paceKgPerWeek: 1 }, { maxLossKgPerWeek: 2, maxLossFractionPerWeek: 0.05, maxDeficitFraction: 0.5 }));
    expect(v.appliedPaceKgPerWeek).toBe(1);
    expect(v.dailyDeltaKcal).toBe(-1100);
  });
});

describe('calcMacros', () => {
  it('uses 1.6 g/kg protein, 25 percent fat and the carb remainder', () => {
    expect(calcMacros(2000, 80, 'lose')).toEqual({ proteinG: 128, carbsG: 247, fatG: 56 });
  });
  it('caps protein at 35 percent of kcal', () => {
    expect(calcMacros(1200, 120, 'lose').proteinG).toBe(105);
  });
  it('is all zeros for invalid input', () => {
    expect(calcMacros(NaN, -1, 'gain')).toEqual({ proteinG: 0, carbsG: 0, fatG: 0 });
  });
});

describe('calcWaterTarget', () => {
  it('33 ml per kg, rounded to 50 and clamped', () => {
    expect(calcWaterTarget(70)).toBe(2300);
    expect(calcWaterTarget(40)).toBe(1500);
    expect(calcWaterTarget(150)).toBe(4000);
    expect(calcWaterTarget(NaN)).toBe(1500);
    expect(calcWaterTarget(70, 40)).toBe(2800);
  });
});

describe('suggestMealSplit', () => {
  it('sums to the target for 3, 4 and 5 slots', () => {
    for (const slots of [['breakfast', 'lunch', 'dinner'], ['breakfast', 'lunch', 'snack', 'dinner'], ['breakfast', 'snack', 'lunch', 'snack', 'dinner']]) {
      for (const target of [1200, 1873, 2000, 2170]) {
        const split = suggestMealSplit(target, slots);
        expect(split).toHaveLength(slots.length);
        expect(split.reduce((a, b) => a + b, 0)).toBe(target);
      }
    }
  });
  it('weights lunch and dinner above breakfast and snacks', () => {
    const [b, l, s, d] = suggestMealSplit(2000, ['breakfast', 'lunch', 'snack', 'dinner']);
    expect(l).toBeGreaterThan(b);
    expect(s).toBeLessThan(b);
    expect(d).toBeGreaterThanOrEqual(l - 10);
  });
  it('handles empty slots, invalid targets and unknown slot names', () => {
    expect(suggestMealSplit(2000, [])).toEqual([]);
    expect(suggestMealSplit(NaN, ['lunch'])).toEqual([0]);
    expect(suggestMealSplit(1000, ['x', 'y']).reduce((a, b) => a + b, 0)).toBe(1000);
  });
});

describe('dietAdherence', () => {
  const meals: MealSlot[] = [
    { id: 'a', name: 'A', kcal: 500 }, { id: 'b', name: 'B', kcal: 700 }, { id: 'c', name: 'C', kcal: 800 },
  ];
  it('exports the band constants', () => {
    expect(ADHERENCE_BAND).toBe(0.1);
    expect(ADHERENCE_FALLOFF).toBe(0.3);
  });
  it('is null when nothing can be judged', () => {
    expect(dietAdherence({ meals: [], done: [], targetKcal: null })).toBeNull();
    expect(dietAdherence({ meals: [], done: [], targetKcal: 2000 })).toBeNull();
  });
  it('scores plan completion and kcal closeness as a mean', () => {
    expect(dietAdherence({ meals, done: ['a', 'b', 'c'], targetKcal: 2000 })).toBe(100);
    // plan 2/3 = 67, eaten 1200 vs 2000 is 40% under: 100 - 30*3.33 = 0
    expect(dietAdherence({ meals, done: ['a', 'b'], targetKcal: 2000 })).toBe(33);
    // within the band: kcal part is 100
    expect(dietAdherence({ meals, done: ['a', 'b', 'c'], targetKcal: 2100 })).toBe(100);
  });
  it('counts extra kcal and degrades inside the falloff', () => {
    expect(eatenKcal(meals, ['a'], 250)).toBe(750);
    expect(eatenKcal(meals, [], NaN)).toBe(0);
    // eaten 2000+300 vs 2000 => 15% over => kcal part 100 - 5*3.33 = 83
    expect(dietAdherence({ meals, done: ['a', 'b', 'c'], extraKcal: 300, targetKcal: 2000 })).toBe(92);
  });
  it('uses only the kcal part when there is no plan but extras were logged', () => {
    expect(dietAdherence({ meals: [], done: [], extraKcal: 2000, targetKcal: 2000 })).toBe(100);
  });
  it('uses only the plan part without a target', () => {
    expect(dietAdherence({ meals, done: ['a'], targetKcal: null })).toBe(33);
  });
});
