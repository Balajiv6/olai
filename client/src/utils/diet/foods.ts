/**
 * Built-in generic food table and meal arithmetic. Values are APPROXIMATE generic values per 100 g (cooked where the
 * name says so), rounded from common public food tables; brands and recipes differ. Pure functions, no React.
 */
import type { CustomFood, FoodPer100, PlanDay, PlanMeal } from '../../types';

export interface Food extends FoodPer100 { id: string; name: string; servingG?: number; custom?: boolean }
export interface Totals { kcal: number; proteinG: number; carbsG: number; fatG: number }

type Row = [id: string, name: string, kcal: number, p: number, c: number, f: number, servingG?: number];

/* id, name, kcal, protein, carbs, fat per 100 g, grams of one piece/serving */
const ROWS: Row[] = [
  // eggs and dairy
  ['egg-boiled', 'Egg, boiled', 155, 12.6, 1.1, 10.6, 50],
  ['egg-white', 'Egg white', 52, 10.9, 0.7, 0.2, 33],
  ['omelette', 'Omelette', 154, 10.6, 0.6, 11.7, 60],
  ['milk-whole', 'Milk, whole', 61, 3.2, 4.8, 3.3, 250],
  ['milk-skim', 'Milk, skimmed', 35, 3.4, 5, 0.1, 250],
  ['soy-milk', 'Soy drink, unsweetened', 33, 3.3, 0.6, 1.8, 250],
  ['curd', 'Curd / plain yogurt', 61, 3.5, 4.7, 3.3, 100],
  ['greek-yogurt', 'Greek yogurt, low fat', 73, 10, 3.9, 1.9, 150],
  ['paneer', 'Paneer', 296, 18.3, 3.6, 23, 50],
  ['cottage-cheese', 'Cottage cheese', 98, 11.1, 3.4, 4.3, 100],
  ['cheese', 'Cheese, hard', 403, 24.9, 1.3, 33.1, 20],
  ['butter', 'Butter', 717, 0.9, 0.1, 81, 10],
  ['ghee', 'Ghee', 900, 0, 0, 100, 5],
  ['whey', 'Whey protein powder', 390, 78, 8, 6, 30],
  // grains and breakfast
  ['oats', 'Oats, dry', 389, 16.9, 66.3, 6.9, 40],
  ['oatmeal', 'Oatmeal, cooked with water', 71, 2.5, 12, 1.5, 250],
  ['muesli', 'Muesli', 363, 9.7, 66, 5.9, 50],
  ['granola', 'Granola', 471, 10, 64, 20, 50],
  ['cornflakes', 'Corn flakes', 357, 7.5, 84, 0.4, 30],
  ['poha', 'Poha, cooked', 130, 2.6, 24, 2.5, 150],
  ['upma', 'Upma', 130, 3.5, 19, 4.5, 150],
  ['idli', 'Idli', 149, 4.1, 30.8, 1, 39],
  ['dosa', 'Dosa, plain', 168, 3.9, 29, 3.7, 90],
  ['chapati', 'Chapati / roti', 297, 9.6, 50, 7.5, 40],
  ['paratha', 'Paratha, plain', 326, 6.4, 45, 13.2, 80],
  ['rice-white', 'Rice, white, cooked', 130, 2.7, 28.2, 0.3, 150],
  ['rice-brown', 'Rice, brown, cooked', 123, 2.7, 25.6, 1, 150],
  ['khichdi', 'Khichdi', 120, 4, 20, 3, 200],
  ['quinoa', 'Quinoa, cooked', 120, 4.4, 21.3, 1.9, 150],
  ['pasta', 'Pasta, cooked', 158, 5.8, 30.9, 0.9, 180],
  ['noodles', 'Noodles, cooked', 138, 4.5, 25, 2.1, 180],
  ['bread-white', 'Bread, white', 265, 9, 49, 3.2, 30],
  ['bread-wholegrain', 'Bread, wholegrain', 247, 13, 41, 3.4, 35],
  ['rice-cake', 'Rice cake, puffed', 387, 8, 81, 2.8, 9],
  ['semolina', 'Semolina, dry', 360, 12.7, 72.8, 1.1, 40],
  ['wheat-flour', 'Wheat flour, whole', 340, 13.2, 72, 2.5, 30],
  // pulses and plant protein (cooked)
  ['chickpeas', 'Chickpeas, cooked', 164, 8.9, 27.4, 2.6, 100],
  ['green-gram', 'Green gram (moong), cooked', 105, 7, 19, 0.4, 100],
  ['dal', 'Dal (lentil curry)', 104, 6, 14, 3, 150],
  ['lentils', 'Lentils, cooked', 116, 9, 20.1, 0.4, 100],
  ['kidney-beans', 'Kidney beans, cooked', 127, 8.7, 22.8, 0.5, 100],
  ['black-beans', 'Black beans, cooked', 132, 8.9, 23.7, 0.5, 100],
  ['soya-chunks', 'Soya chunks, dry', 345, 52, 33, 0.5, 30],
  ['tofu', 'Tofu, firm', 76, 8, 1.9, 4.8, 100],
  ['peas', 'Green peas, cooked', 81, 5.4, 14.5, 0.4, 80],
  ['hummus', 'Hummus', 166, 7.9, 14.3, 9.6, 30],
  ['sambar', 'Sambar', 65, 3, 9, 2, 150],
  // meat and fish (cooked)
  ['chicken-breast', 'Chicken breast, cooked', 165, 31, 0, 3.6, 150],
  ['chicken-thigh', 'Chicken thigh, cooked', 209, 26, 0, 10.9, 120],
  ['chicken-curry', 'Chicken curry', 150, 14, 5, 8, 200],
  ['turkey-breast', 'Turkey breast, cooked', 135, 30, 0, 1, 120],
  ['beef-lean', 'Beef, lean, cooked', 217, 26, 0, 11.8, 120],
  ['lamb', 'Lamb / mutton, cooked', 294, 25.6, 0, 20.9, 120],
  ['prawns', 'Prawns, cooked', 99, 24, 0.2, 0.3, 120],
  ['fish-white', 'Fish, white, cooked', 105, 23, 0, 0.9, 150],
  ['salmon', 'Salmon, cooked', 206, 22, 0, 12.4, 120],
  ['tuna-canned', 'Tuna, canned in water', 116, 25.5, 0, 0.8, 100],
  ['sardines', 'Sardines, canned', 208, 24.6, 0, 11.5, 90],
  // vegetables
  ['broccoli', 'Broccoli, cooked', 35, 2.4, 7.2, 0.4, 100],
  ['carrot', 'Carrot, cooked', 35, 0.8, 8.2, 0.2, 80],
  ['cauliflower', 'Cauliflower, cooked', 23, 1.8, 4.1, 0.5, 100],
  ['spinach', 'Spinach, cooked', 23, 3, 3.8, 0.3, 100],
  ['green-beans', 'Green beans, cooked', 35, 1.9, 7.9, 0.3, 100],
  ['cabbage', 'Cabbage, cooked', 23, 1.3, 5.5, 0.1, 100],
  ['okra', 'Okra, cooked', 22, 1.9, 4.5, 0.2, 100],
  ['mushrooms', 'Mushrooms', 22, 3.1, 3.3, 0.3, 80],
  ['tomato', 'Tomato', 18, 0.9, 3.9, 0.2, 120],
  ['cucumber', 'Cucumber', 15, 0.7, 3.6, 0.1, 100],
  ['onion', 'Onion', 40, 1.1, 9.3, 0.1, 80],
  ['bell-pepper', 'Bell pepper', 31, 1, 6, 0.3, 120],
  ['lettuce', 'Lettuce / salad leaves', 15, 1.4, 2.9, 0.2, 50],
  ['beetroot', 'Beetroot, cooked', 44, 1.7, 10, 0.2, 80],
  ['pumpkin', 'Pumpkin, cooked', 20, 0.7, 4.9, 0.1, 100],
  ['mixed-veg', 'Mixed vegetables, cooked', 50, 2.5, 9, 0.5, 150],
  ['sweet-potato', 'Sweet potato, baked', 90, 2, 20.7, 0.2, 150],
  ['potato', 'Potato, boiled', 87, 1.9, 20.1, 0.1, 150],
  ['sweet-corn', 'Sweet corn, cooked', 96, 3.4, 21, 1.5, 80],
  ['avocado', 'Avocado', 160, 2, 8.5, 14.7, 70],
  // fruit
  ['fruit-mixed', 'Fruit, mixed', 58, 0.7, 15, 0.2, 100],
  ['banana', 'Banana', 89, 1.1, 22.8, 0.3, 118],
  ['apple', 'Apple', 52, 0.3, 13.8, 0.2, 180],
  ['orange', 'Orange', 47, 0.9, 11.8, 0.1, 130],
  ['pear', 'Pear', 57, 0.4, 15, 0.1, 170],
  ['papaya', 'Papaya', 43, 0.5, 10.8, 0.3, 150],
  ['mango', 'Mango', 60, 0.8, 15, 0.4, 150],
  ['grapes', 'Grapes', 69, 0.7, 18.1, 0.2, 100],
  ['watermelon', 'Watermelon', 30, 0.6, 7.6, 0.2, 200],
  ['pineapple', 'Pineapple', 50, 0.5, 13.1, 0.1, 150],
  ['guava', 'Guava', 68, 2.6, 14.3, 1, 100],
  ['pomegranate', 'Pomegranate', 83, 1.7, 18.7, 1.2, 100],
  ['kiwi', 'Kiwi', 61, 1.1, 14.7, 0.5, 75],
  ['berries', 'Berries, mixed', 50, 0.8, 12, 0.3, 100],
  ['dates', 'Dates, dried', 282, 2.5, 75, 0.4, 8],
  // nuts, seeds, fats
  ['almonds', 'Almonds', 579, 21.2, 21.6, 49.9, 1.2],
  ['peanuts', 'Peanuts', 567, 25.8, 16.1, 49.2, 30],
  ['cashews', 'Cashews', 553, 18.2, 30.2, 43.9, 30],
  ['walnuts', 'Walnuts', 654, 15.2, 13.7, 65.2, 30],
  ['peanut-butter', 'Peanut butter', 588, 25, 20, 50, 16],
  ['chia', 'Chia seeds', 486, 16.5, 42.1, 30.7, 10],
  ['flax', 'Flax seeds', 534, 18.3, 28.9, 42.2, 10],
  ['pumpkin-seeds', 'Pumpkin seeds', 559, 30.2, 10.7, 49, 10],
  ['coconut', 'Coconut, fresh', 354, 3.3, 15.2, 33.5, 30],
  ['coconut-chutney', 'Coconut chutney', 162, 1.6, 6, 15, 50],
  ['oil', 'Cooking oil', 884, 0, 0, 100, 5],
  ['olive-oil', 'Olive oil', 884, 0, 0, 100, 5],
  ['coconut-oil', 'Coconut oil', 892, 0, 0, 99, 5],
  // other
  ['honey', 'Honey', 304, 0.3, 82.4, 0, 20],
  ['sugar', 'Sugar', 387, 0, 100, 0, 5],
  ['dark-chocolate', 'Dark chocolate', 546, 4.9, 61, 31, 20],
  ['cheat-meal', 'Cheat meal, your choice', 250, 10, 28, 11],
  ['coffee-black', 'Coffee, black', 2, 0.3, 0, 0, 240],
  ['tea-milk', 'Tea with milk', 40, 1.5, 5, 1.5, 150],
];

export const BUILTIN_FOODS: Food[] = ROWS.map(([id, name, kcal, proteinG, carbsG, fatG, servingG]) => ({
  id, name, kcal, proteinG, carbsG, fatG, ...(servingG ? { servingG } : {}),
}));
export const BUILTIN_IDS: ReadonlySet<string> = new Set(BUILTIN_FOODS.map((f) => f.id));

const fin = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
export const ZERO: Totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };

/** Built-in plus custom foods by id (custom wins when an id collides). */
export function foodIndex(custom: CustomFood[] | undefined): Map<string, Food> {
  const map = new Map<string, Food>(BUILTIN_FOODS.map((f) => [f.id, f]));
  (custom || []).forEach((c) => map.set(c.id, { ...c, custom: true }));
  return map;
}

/** Foods whose name contains every word of `query` (case-insensitive); custom foods first, then by name. */
export function searchFoods(query: string, custom: CustomFood[] | undefined, limit = 40): Food[] {
  const words = (query || '').toLowerCase().split(/\s+/).filter(Boolean);
  const all = [...(custom || []).map((c) => ({ ...c, custom: true })), ...BUILTIN_FOODS];
  const hits = all.filter((f) => words.every((w) => f.name.toLowerCase().includes(w)));
  return hits.slice(0, Math.max(0, limit));
}

/** Nutrition of `grams` of a food (values per 100 g scaled linearly). */
export function itemTotals(food: FoodPer100 | undefined, grams: number): Totals {
  if (!food) return { ...ZERO };
  const g = Math.max(0, fin(grams)) / 100;
  return { kcal: fin(food.kcal) * g, proteinG: fin(food.proteinG) * g, carbsG: fin(food.carbsG) * g, fatG: fin(food.fatG) * g };
}

export function addTotals(a: Totals, b: Totals): Totals {
  return { kcal: a.kcal + b.kcal, proteinG: a.proteinG + b.proteinG, carbsG: a.carbsG + b.carbsG, fatG: a.fatG + b.fatG };
}

/** Meal totals; items whose food is unknown add nothing and are counted in `missing`. */
export function mealTotals(meal: PlanMeal, foods: Map<string, Food>): Totals & { missing: number } {
  let missing = 0;
  const t = (meal.items || []).reduce((acc, it) => {
    const f = foods.get(it.foodId);
    if (!f) { missing += 1; return acc; }
    return addTotals(acc, itemTotals(f, it.grams));
  }, { ...ZERO });
  return { ...t, missing };
}

export function dayTotals(day: PlanDay | undefined, foods: Map<string, Food>): Totals & { missing: number } {
  return (day?.meals || []).reduce((acc, m) => {
    const t = mealTotals(m, foods);
    return { ...addTotals(acc, t), missing: acc.missing + t.missing };
  }, { ...ZERO, missing: 0 });
}

/** Display rounding: whole kcal and grams. */
export function roundTotals(t: Totals): Totals {
  return { kcal: Math.round(t.kcal), proteinG: Math.round(t.proteinG), carbsG: Math.round(t.carbsG), fatG: Math.round(t.fatG) };
}

/** Grams of `servings` pieces of a food (its `servingG`, else 100 g), rounded to 1 g. */
export function gramsForServings(food: { servingG?: number } | undefined, servings: number): number {
  const per = food?.servingG && food.servingG > 0 ? food.servingG : 100;
  return Math.max(0, Math.round(per * Math.max(0, fin(servings))));
}

/** Pieces/servings in `grams` (one decimal), `null` when the food has no serving size. */
export function servingsFromGrams(food: { servingG?: number } | undefined, grams: number): number | null {
  if (!food?.servingG || food.servingG <= 0) return null;
  return Math.round((Math.max(0, fin(grams)) / food.servingG) * 10) / 10;
}

/** Per-100 g values from a portion (`grams` with its totals), one decimal; zeros for a zero or invalid portion. */
export function per100FromPortion(grams: number, portion: Totals): FoodPer100 {
  const g = fin(grams);
  if (g <= 0) return { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  const r = (v: number) => Math.round((fin(v) * 1000) / g) / 10;
  return { kcal: r(portion.kcal), proteinG: r(portion.proteinG), carbsG: r(portion.carbsG), fatG: r(portion.fatG) };
}

/** Grams step for the stepper: 1 g below 20 g, 5 g below 200 g, else 10 g. */
export function gramStep(grams: number): number {
  const g = fin(grams);
  return g < 20 ? 1 : g < 200 ? 5 : 10;
}
