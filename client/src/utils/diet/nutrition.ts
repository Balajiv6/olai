/** Protein, carbs, fat and fibre of planned and eaten food. Fibre values are approximate, per 100 g. Pure functions. */
import type { CustomFood, DietPlan, DietTargetChange, PlanMeal } from '../../types';
import { addTotals, foodIndex, mealTotals, ZERO, type Totals } from './foods';
import { planDayFor, targetsForDay } from './plan';

/** Built-in foods with fibre; everything else (meat, fish, eggs, dairy, fats, own foods) counts as none. */
export const FIBRE_PER_100: Record<string, number> = {
  oats: 10.6, oatmeal: 1.7, muesli: 7.5, granola: 7, cornflakes: 3, poha: 1.2, upma: 1.8, idli: 1.5, dosa: 1.3, chapati: 7, paratha: 4.5,
  'rice-white': 0.4, 'rice-brown': 1.8, khichdi: 2, quinoa: 2.8, pasta: 1.8, noodles: 1.2, 'bread-white': 2.7, 'bread-wholegrain': 6.8,
  'rice-cake': 3, semolina: 3.9, 'wheat-flour': 10.7,
  chickpeas: 7.6, 'green-gram': 7.6, dal: 4, lentils: 7.9, 'kidney-beans': 6.4, 'black-beans': 8.7, 'soya-chunks': 13, tofu: 1, peas: 5.5,
  hummus: 6, sambar: 2.5,
  broccoli: 3.3, carrot: 3, cauliflower: 2.3, spinach: 2.4, 'green-beans': 3.2, cabbage: 1.9, okra: 2.5, mushrooms: 1, tomato: 1.2,
  cucumber: 0.5, onion: 1.7, 'bell-pepper': 2.1, lettuce: 1.3, beetroot: 2, pumpkin: 1.1, 'mixed-veg': 3, 'sweet-potato': 3.3, potato: 1.8,
  'sweet-corn': 2.4, avocado: 6.7,
  'fruit-mixed': 2, banana: 2.6, apple: 2.4, orange: 2.4, pear: 3.1, papaya: 1.7, mango: 1.6, grapes: 0.9, watermelon: 0.4, pineapple: 1.4,
  guava: 5.4, pomegranate: 4, kiwi: 3, berries: 3.5, dates: 8,
  almonds: 12.5, peanuts: 8.5, cashews: 3.3, walnuts: 6.7, 'peanut-butter': 6, chia: 34, flax: 27, 'pumpkin-seeds': 6, coconut: 9,
  'coconut-chutney': 4, 'dark-chocolate': 7, 'cheat-meal': 2,
};

export interface Nutrients extends Totals { fibreG: number }
export const NO_NUTRIENTS: Nutrients = { ...ZERO, fibreG: 0 };

export const fibreOf = (foodId: string, grams: number): number => ((FIBRE_PER_100[foodId] || 0) * Math.max(0, grams || 0)) / 100;

export function mealNutrients(meal: PlanMeal, custom?: CustomFood[]): Nutrients {
  const { missing: _missing, ...totals } = mealTotals(meal, foodIndex(custom));
  return { ...totals, fibreG: (meal.items || []).reduce((sum, i) => sum + fibreOf(i.foodId, i.grams), 0) };
}

export const addNutrients = (a: Nutrients, b: Nutrients): Nutrients => ({ ...addTotals(a, b), fibreG: a.fibreG + b.fibreG });

/** Common guideline: 14 g of fibre per 1000 kcal. */
export const fibreTarget = (kcal: number) => Math.round((kcal * 14) / 1000);

/** Targets for a day; a plan that has not started yet shows its first targets. */
export function shownTargets(history: DietTargetChange[] | undefined, key: string): DietTargetChange | undefined {
  return targetsForDay(history, key) ?? [...(history || [])].sort((a, b) => a.from.localeCompare(b.from))[0];
}

/** What is planned for a day and how much of it is ticked as eaten. */
export function dayNutrition(diet: DietPlan | undefined, key: string, mealsDone: string[] = []): { planned: Nutrients; eaten: Nutrients } {
  const meals = planDayFor(diet, key)?.meals || [];
  const sum = (list: PlanMeal[]) => list.reduce((acc, m) => addNutrients(acc, mealNutrients(m, diet?.customFoods)), NO_NUTRIENTS);
  return { planned: sum(meals), eaten: sum(meals.filter((m) => mealsDone.includes(m.id))) };
}
