import { describe, it, expect } from 'vitest';
import type { CustomFood, PlanDay } from '../../types';
import {
  BUILTIN_FOODS, BUILTIN_IDS, dayTotals, foodIndex, gramStep, gramsForServings, itemTotals, mealTotals, per100FromPortion, roundTotals,
  searchFoods, servingsFromGrams,
} from './foods';

/**
 * Two days of a real 7-day sheet (rows: name, grams, protein, carbs, fat, kcal for the portion; sheet day totals 1470.2
 * and 1771 kcal). Per-100 g values are derived from each row, then the day is rebuilt from food id + grams.
 */
type SheetRow = [name: string, grams: number, p: number, c: number, f: number, kcal: number];
const DAY_ONE: SheetRow[] = [
  ['Boiled egg', 50, 6.3, 0.6, 5.3, 78], ['Egg whites', 66, 7.2, 0.4, 0.2, 34], ['Cooked poha', 100, 2.9, 35, 0.2, 130],
  ['Fruits', 100, 0.7, 15.02, 0.2, 58], ['Almond', 10, 3, 3, 7, 77],
  ['Baked sweet potato', 100, 2.3, 24, 0.2, 90], ['Cooked chicken breast', 200, 74, 0, 8.6, 330], ['Cooked carrot', 25, 0.6, 6.4, 0.1, 8.5],
  ['Cooked cauliflower', 50, 2.5, 5.5, 0.6, 11], ['Cooked broccoli', 25, 0.7, 1.9, 0.1, 8.5],
  ['Almond', 10, 3, 3, 7, 77], ['Fruits', 100, 0.7, 15.02, 0.2, 58], ['Cooked green gram', 80, 14, 39, 0.8, 83.2],
  ['Protein powder', 30, 42, 2, 5, 114], ['Idli', 156, 6.4, 48, 1.6, 232], ['Coconut chutney', 50, 0.8, 3, 2.7, 81],
];
const DAY_TWO: SheetRow[] = [
  ['Boiled egg', 50, 6.3, 0.6, 5.3, 78], ['Egg whites', 66, 7.2, 0.4, 0.2, 34], ['Idli', 156, 6.4, 48, 1.6, 232],
  ['Fruits', 100, 0.7, 15.02, 0.2, 58], ['Cooked rice', 200, 8.6, 90, 0.8, 260], ['Tamarind curry', 100, 0.9, 6, 0.1, 75],
  ['Cooked chicken breast', 200, 74, 0, 8.6, 330], ['Cooked carrot', 25, 0.6, 6.4, 0.1, 8.5], ['Cooked cauliflower', 50, 2.5, 5.5, 0.6, 11],
  ['Cooked broccoli', 25, 0.7, 1.9, 0.1, 8.5], ['Fruits', 100, 0.7, 15.02, 0.2, 58], ['Protein powder', 30, 42, 2, 5, 114], ['Dosa', 291, 11.7, 87, 11.1, 504],
];

function rebuild(rows: SheetRow[]): { day: PlanDay; foods: CustomFood[] } {
  const foods: CustomFood[] = rows.map(([name, grams, p, c, f, kcal], i) => ({ id: `s${i}`, name, ...per100FromPortion(grams, { kcal, proteinG: p, carbsG: c, fatG: f }) }));
  const day: PlanDay = { id: 'd', meals: [{ id: 'm', name: 'All', items: rows.map(([, grams], i) => ({ foodId: `s${i}`, grams })) }] };
  return { day, foods };
}

describe('meal and day totals against a real sheet', () => {
  it('day one: 1470.2 kcal within 1 kcal, macros within 1 g', () => {
    const { day, foods } = rebuild(DAY_ONE);
    const t = dayTotals(day, foodIndex(foods));
    expect(Math.abs(t.kcal - 1470.2)).toBeLessThanOrEqual(1);
    expect(Math.abs(t.proteinG - 167)).toBeLessThanOrEqual(1);
    expect(Math.abs(t.fatG - 40)).toBeLessThanOrEqual(1);
    expect(t.missing).toBe(0);
  });
  it('day two: 1771 kcal within 1 kcal', () => {
    const { day, foods } = rebuild(DAY_TWO);
    expect(Math.abs(dayTotals(day, foodIndex(foods)).kcal - 1771)).toBeLessThanOrEqual(1);
  });
  it('each row comes back within 1 kcal of the sheet', () => {
    const { foods } = rebuild(DAY_ONE);
    DAY_ONE.forEach(([, grams, , , , kcal], i) => expect(Math.abs(itemTotals(foods[i], grams).kcal - kcal)).toBeLessThanOrEqual(1));
  });
});

describe('built-in food table', () => {
  it('has about 100 foods with unique ids and plausible values', () => {
    expect(BUILTIN_FOODS.length).toBeGreaterThanOrEqual(100);
    expect(BUILTIN_IDS.size).toBe(BUILTIN_FOODS.length);
    BUILTIN_FOODS.forEach((f) => {
      expect(f.proteinG + f.carbsG + f.fatG).toBeLessThanOrEqual(100);
      const est = 4 * f.proteinG + 4 * f.carbsG + 9 * f.fatG;
      expect(Math.abs(est - f.kcal)).toBeLessThanOrEqual(Math.max(25, f.kcal * 0.15));
    });
  });
  it('covers the common foods of a typical plan', () => {
    ['egg-boiled', 'egg-white', 'poha', 'oats', 'rice-white', 'chapati', 'idli', 'dosa', 'upma', 'chicken-breast', 'prawns', 'fish-white', 'paneer',
      'curd', 'greek-yogurt', 'milk-whole', 'whey', 'almonds', 'fruit-mixed', 'banana', 'sweet-potato', 'potato', 'broccoli', 'carrot', 'cauliflower',
      'chickpeas', 'green-gram', 'dal', 'lentils', 'oil'].forEach((id) => expect(BUILTIN_IDS.has(id)).toBe(true));
  });
});

describe('food helpers', () => {
  const custom: CustomFood[] = [{ id: 'c1', name: 'Grandma chicken curry', kcal: 180, proteinG: 15, carbsG: 4, fatG: 11, servingG: 250 }];
  it('custom foods override and come first in search; every word must match', () => {
    const idx = foodIndex(custom);
    expect(idx.get('c1')?.custom).toBe(true);
    expect(idx.get('banana')?.kcal).toBe(89);
    const hits = searchFoods('chicken', custom);
    expect(hits[0].id).toBe('c1');
    expect(hits.map((h) => h.id)).toContain('chicken-breast');
    expect(searchFoods('chicken curry', custom).map((h) => h.id)).toEqual(['c1', 'chicken-curry']);
    expect(searchFoods('', undefined, 5)).toHaveLength(5);
    expect(searchFoods('zzzz', custom)).toEqual([]);
  });
  it('totals scale linearly and ignore unknown foods', () => {
    expect(itemTotals({ kcal: 200, proteinG: 10, carbsG: 20, fatG: 5 }, 50)).toEqual({ kcal: 100, proteinG: 5, carbsG: 10, fatG: 2.5 });
    expect(itemTotals(undefined, 100).kcal).toBe(0);
    expect(itemTotals({ kcal: 200, proteinG: 10, carbsG: 20, fatG: 5 }, -10).kcal).toBe(0);
    const m = mealTotals({ id: 'm', name: 'x', items: [{ foodId: 'banana', grams: 100 }, { foodId: 'gone', grams: 50 }] }, foodIndex([]));
    expect(m.kcal).toBe(89);
    expect(m.missing).toBe(1);
    expect(dayTotals(undefined, foodIndex([])).kcal).toBe(0);
    expect(roundTotals({ kcal: 99.5, proteinG: 1.4, carbsG: 2.6, fatG: 0.5 })).toEqual({ kcal: 100, proteinG: 1, carbsG: 3, fatG: 1 });
  });
  it('servings and grams', () => {
    expect(gramsForServings({ servingG: 50 }, 3)).toBe(150);
    expect(gramsForServings(undefined, 1.5)).toBe(150);
    expect(gramsForServings({ servingG: 50 }, -1)).toBe(0);
    expect(servingsFromGrams({ servingG: 39 }, 156)).toBe(4);
    expect(servingsFromGrams({}, 156)).toBeNull();
    expect(per100FromPortion(0, { kcal: 1, proteinG: 1, carbsG: 1, fatG: 1 })).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
    expect(per100FromPortion(200, { kcal: 330, proteinG: 74, carbsG: 0, fatG: 8.6 })).toEqual({ kcal: 165, proteinG: 37, carbsG: 0, fatG: 4.3 });
    expect([gramStep(10), gramStep(100), gramStep(300)]).toEqual([1, 5, 10]);
  });
});
