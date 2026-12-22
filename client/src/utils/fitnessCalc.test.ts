import { describe, it, expect } from 'vitest';
import type { FitnessEntry } from '../types';
import {
  inToCm, calcBmi, calcBodyFat, recalcEntry, bmiTone, bodyFatTone, missingBodyFatFields, weightDelta,
} from './fitnessCalc';

const entry = (over: Partial<FitnessEntry> = {}): FitnessEntry => ({
  id: 'e', person: 'P', date: '2026-01-10', customFields: [], ...over,
});

describe('fitnessCalc', () => {
  it('converts inches to cm', () => expect(inToCm(10)).toBeCloseTo(25.4));

  describe('calcBmi', () => {
    it('computes BMI from inches and kg', () => expect(calcBmi(70, 80)).toBe(25.3));
    it('returns undefined without usable inputs', () => {
      expect(calcBmi(undefined, 80)).toBeUndefined();
      expect(calcBmi(70, undefined)).toBeUndefined();
      expect(calcBmi(-1, 80)).toBeUndefined();
    });
  });

  describe('calcBodyFat (U.S. Navy)', () => {
    it('male formula', () => expect(calcBodyFat('male', 70, 34, 15)).toBe(24));
    it('female formula needs hips', () => {
      expect(calcBodyFat('female', 65, 30, 13)).toBeUndefined();
      expect(calcBodyFat('female', 65, 30, 13, 38)).toBeTypeOf('number');
    });
    it('rejects missing data and non-positive circumference differences', () => {
      expect(calcBodyFat(undefined, 70, 34, 15)).toBeUndefined();
      expect(calcBodyFat('male', 70, 10, 15)).toBeUndefined();
      expect(calcBodyFat('female', 65, 1, 30, 1)).toBeUndefined();
      expect(calcBodyFat('male', 0, 34, 15)).toBeUndefined();
    });
  });

  it('recalcEntry fills bmi and bodyFat', () => {
    const r = recalcEntry(entry({ gender: 'male', height: 70, weight: 80, waist: 34, neck: 15 }));
    expect(r.bmi).toBe(25.3);
    expect(r.bodyFat).toBeTypeOf('number');
  });

  it('maps BMI to tones at the boundaries', () => {
    expect([17, 18.5, 24.9, 25, 29.9, 30].map(bmiTone)).toEqual(['info', 'ok', 'ok', 'warn', 'warn', 'bad']);
  });

  it('maps body fat to tones at the boundaries', () => {
    expect([10, 14, 20.9, 21, 30.9, 31].map(bodyFatTone)).toEqual(['info', 'ok', 'ok', 'warn', 'warn', 'bad']);
  });

  it('lists missing body-fat inputs, hips only for women', () => {
    expect(missingBodyFatFields({})).toEqual(['gender', 'height', 'waist', 'neck']);
    expect(missingBodyFatFields({ gender: 'female', height: 60, waist: 30, neck: 13 })).toEqual(['hips']);
    expect(missingBodyFatFields({ gender: 'male', height: 60, waist: 30, neck: 13 })).toEqual([]);
  });

  describe('weightDelta', () => {
    const list = [
      entry({ id: 'a', date: '2026-01-01', weight: 80 }),
      entry({ id: 'b', date: '2026-02-01' }),
      entry({ id: 'c', date: '2026-03-01', weight: 79.4 }),
    ];
    it('compares to the nearest earlier weighed entry', () => expect(weightDelta(list, list[2])).toBe(-0.6));
    it('is undefined for the first or an unweighed entry', () => {
      expect(weightDelta(list, list[0])).toBeUndefined();
      expect(weightDelta(list, list[1])).toBeUndefined();
    });
  });
});
