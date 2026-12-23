/**
 * One fitness goal and the daily plan worked out from it (steps, water, calories, meals, workouts). Pure functions.
 * Estimates for healthy adults, not medical advice.
 */
import type {
  CustomFood, FitnessCuisine, FitnessFood, FitnessGoal, FitnessPrefs, FitnessPlanData, PlanDay, TrainingDay,
} from '../types';
import { calculatePlan, macroTargets, type CalcField, type CalcError } from './diet/energy';
import { BUILTIN_FOODS, foodIndex, mealTotals } from './diet/foods';
import { withTargetChange } from './diet/plan';
import { addDays, dayKey, parseDayKey } from './fitnessHub';

/** Rough calories of one hour of strength or cardio training. */
export const workoutKcal = (kg: number) => Math.round((STRENGTH_NET_MET * kg * SESSION_MINUTES) / 600) * 10;

export const WALK_STEPS = { little: 4000, some: 7000, lot: 10000 } as const;
const TARGET_STEPS = { little: 8000, some: 10000, lot: 12000 } as const;
const LOSE_EXTRA_STEPS = 2000;
const SESSION_MINUTES = 60;
const STRENGTH_NET_MET = 4;
const KCAL_PER_KG_BODY = 7700;
/** A cheat dinner is allowed a quarter more than a normal one. */
const CHEAT_FACTOR = 1.25;
const CHEAT_KCAL_PER_100 = 250;

export type GoalAnswers = FitnessGoal;

/** 1 January of the next year in December, else today: a new goal never counts the last days of a year. */
export function defaultStartDate(today: Date): string {
  return today.getMonth() === 11 ? `${today.getFullYear() + 1}-01-01` : dayKey(today);
}

export function stepTarget(a: Pick<GoalAnswers, 'walk' | 'kind'>): number {
  return TARGET_STEPS[a.walk] + (a.kind === 'lose' ? LOSE_EXTRA_STEPS : 0);
}

export function waterTargetMl(kg: number): number {
  return Math.min(4000, Math.max(1500, Math.round((kg * 35) / 250) * 250));
}

export interface GoalNumbers {
  stepsPerDay: number; waterMl: number; currentKcal: number; targetKcal: number;
  macros: { proteinG: number; carbsG: number; fatG: number };
  /** Rough weeks to the target weight; null for "stay fit". */
  weeks: number | null;
}
export type GoalOutcome =
  | { ok: true; value: GoalNumbers }
  | { ok: false; errors: Partial<Record<CalcField | 'targetKg', CalcError>> };

export function goalNumbers(a: GoalAnswers): GoalOutcome {
  const wrongTarget = (a.kind === 'lose' && !(a.targetKg < a.currentKg)) || (a.kind === 'gain' && !(a.targetKg > a.currentKg));
  const goal = a.kind === 'lose' ? 'cut' : a.kind === 'gain' ? 'leanBulk' : 'maintain';
  const sessions = a.gymDays.length || HOME_DAYS.length;
  const kcalPerSession = Math.min(1500, Math.round((STRENGTH_NET_MET * a.currentKg * SESSION_MINUTES) / 60)) || 0;
  const base = { sex: a.sex, age: a.age, heightCm: a.heightCm, weightKg: a.currentKg, goal } as const;
  const target = calculatePlan({ ...base, steps: stepTarget(a), sessionsPerWeek: sessions, kcalPerSession });
  if (!target.ok) return { ok: false, errors: target.errors };
  if (wrongTarget) return { ok: false, errors: { targetKg: 'range' } };
  const current = calculatePlan({ ...base, goal: 'maintain', steps: WALK_STEPS[a.walk] });
  if (!current.ok) return { ok: false, errors: current.errors };
  const now = Math.round(current.value.tdee / 10) * 10;
  // Losing: never eat more than today, and let the extra steps and workouts do part of the work.
  const targetKcal = a.kind === 'lose'
    ? Math.max(target.value.floorKcal, Math.round(Math.min(target.value.targetKcal, now, Math.max(now * 0.9, target.value.tdee * 0.75)) / 10) * 10)
    : Math.round(target.value.targetKcal / 10) * 10;
  const { proteinG, carbsG, fatG } = macroTargets(targetKcal, a.currentKg, goal);
  const diffPerDay = Math.abs(target.value.tdee - targetKcal);
  const weeks = a.kind === 'fit' || diffPerDay < 50 ? null : Math.ceil((Math.abs(a.currentKg - a.targetKg) * KCAL_PER_KG_BODY) / (diffPerDay * 7));
  return {
    ok: true,
    value: {
      stepsPerDay: stepTarget(a),
      waterMl: waterTargetMl(a.currentKg),
      currentKcal: now,
      targetKcal,
      macros: { proteinG, carbsG, fatG },
      weeks,
    },
  };
}

/* ------------------------------------------------------------------ meals */

export type MealSlotName = 'breakfast' | 'lunch' | 'snack' | 'dinner';
const SLOTS: { slot: MealSlotName; time: string; share: number }[] = [
  { slot: 'breakfast', time: '08:00', share: 0.25 },
  { slot: 'lunch', time: '13:00', share: 0.35 },
  { slot: 'snack', time: '16:30', share: 0.1 },
  { slot: 'dinner', time: '19:30', share: 0.3 },
];

type Need = FitnessFood | 'vegan';
interface Option { c: FitnessCuisine[]; items: [string, number][] }
const W: FitnessCuisine[] = ['western'];
const I: FitnessCuisine[] = ['indian'];
const M: FitnessCuisine[] = ['mediterranean'];

const OPTIONS: Record<MealSlotName, Option[]> = {
  breakfast: [
    { c: W, items: [['oats', 60], ['egg-boiled', 100], ['banana', 118]] },
    { c: W, items: [['bread-wholegrain', 70], ['omelette', 120], ['tomato', 120]] },
    { c: M, items: [['greek-yogurt', 200], ['muesli', 50], ['berries', 100]] },
    { c: I, items: [['idli', 160], ['sambar', 200], ['egg-boiled', 100]] },
    { c: I, items: [['poha', 200], ['curd', 150], ['apple', 150]] },
    { c: W, items: [['oats', 60], ['soy-milk', 250], ['banana', 118], ['peanut-butter', 16]] },
    { c: I, items: [['upma', 220], ['banana', 118], ['soy-milk', 250]] },
  ],
  lunch: [
    { c: W, items: [['chicken-breast', 160], ['rice-brown', 180], ['mixed-veg', 150]] },
    { c: M, items: [['tuna-canned', 130], ['pasta', 180], ['lettuce', 80], ['olive-oil', 8]] },
    { c: I, items: [['chicken-curry', 220], ['rice-white', 160], ['cucumber', 100]] },
    { c: I, items: [['dal', 200], ['chapati', 80], ['mixed-veg', 150], ['curd', 100]] },
    { c: M, items: [['chickpeas', 180], ['quinoa', 150], ['cucumber', 100], ['olive-oil', 10]] },
    { c: I, items: [['kidney-beans', 180], ['rice-white', 160], ['tomato', 120]] },
    { c: W, items: [['tofu', 180], ['rice-brown', 180], ['broccoli', 150], ['oil', 8]] },
  ],
  snack: [
    { c: W, items: [['greek-yogurt', 150], ['apple', 180]] },
    { c: M, items: [['hummus', 60], ['carrot', 100], ['almonds', 15]] },
    { c: I, items: [['curd', 150], ['banana', 118]] },
    { c: W, items: [['apple', 180], ['almonds', 25]] },
    { c: I, items: [['chickpeas', 100], ['orange', 130]] },
  ],
  dinner: [
    { c: W, items: [['salmon', 140], ['potato', 200], ['green-beans', 150]] },
    { c: M, items: [['fish-white', 180], ['quinoa', 150], ['mixed-veg', 150], ['olive-oil', 8]] },
    { c: I, items: [['fish-white', 180], ['chapati', 80], ['okra', 150], ['oil', 8]] },
    { c: W, items: [['turkey-breast', 150], ['sweet-potato', 180], ['broccoli', 150]] },
    { c: W, items: [['beef-lean', 130], ['potato', 200], ['carrot', 100]] },
    { c: I, items: [['paneer', 90], ['chapati', 80], ['spinach', 150]] },
    { c: M, items: [['lentils', 200], ['bread-wholegrain', 60], ['mixed-veg', 150], ['olive-oil', 8]] },
    { c: I, items: [['soya-chunks', 40], ['rice-white', 160], ['cauliflower', 150], ['oil', 8]] },
  ],
};

const NEEDS: Record<string, Need[]> = {
  'egg-boiled': ['eggs'], omelette: ['eggs'],
  'chicken-breast': ['chicken'], 'chicken-curry': ['chicken'], 'turkey-breast': ['chicken'],
  'fish-white': ['fish'], salmon: ['fish'], 'tuna-canned': ['fish'],
  'beef-lean': ['redMeat'],
  'greek-yogurt': ['dairy'], curd: ['dairy'], paneer: ['dairy'],
};
const MEAT: FitnessFood[] = ['chicken', 'fish', 'redMeat'];

/** Foods the answers allow: ticked foods, then the vegetarian / vegan switch, then the free-text "avoid" words. */
export function foodAllowed(id: string, a: Pick<GoalAnswers, 'foods' | 'diet' | 'avoid'>): boolean {
  const needs = NEEDS[id] || [];
  for (const n of needs) {
    const food = n as FitnessFood;
    if (!a.foods.includes(food)) return false;
    if (a.diet !== 'any' && MEAT.includes(food)) return false;
    if (a.diet === 'vegan' && (food === 'eggs' || food === 'dairy')) return false;
  }
  const words = a.avoid.toLowerCase().split(/[,;]+/).map((w) => w.trim()).filter((w) => w.length > 2);
  if (words.length === 0) return true;
  const name = (BUILTIN_FOODS.find((f) => f.id === id)?.name || id).toLowerCase();
  return !words.some((w) => name.includes(w) || name.includes(w.replace(/s$/, '')));
}

function optionsFor(slot: MealSlotName, a: GoalAnswers): Option[] {
  const ok = OPTIONS[slot].filter((o) => o.items.every(([id]) => foodAllowed(id, a)));
  const liked = ok.filter((o) => o.c.some((c) => a.cuisines.includes(c)));
  return liked.length > 0 ? liked : ok;
}

export type MealNames = Record<MealSlotName, string> & { cheat?: string };

export const menuOf = (a: Pick<GoalAnswers, 'menu' | 'sameDaily'>) => a.menu ?? (a.sameDaily ? 'same' : 'varied');

/** One day (same food daily, no cheat meal) or Monday to Sunday, each meal scaled to its share of the target calories. */
export function buildMeals(a: GoalAnswers, targetKcal: number, names: MealNames, makeId: () => string): PlanDay[] {
  const index = foodIndex([] as CustomFood[]);
  // Animal protein first where allowed, so "I can eat chicken and fish" actually shows up.
  const rank = (o: Option) => (o.items.some(([id]) => (NEEDS[id] || []).some((n) => n !== 'dairy')) ? 0 : 1);
  const perSlot = SLOTS.map((s) => ({ ...s, options: optionsFor(s.slot, a).sort((x, y) => rank(x) - rank(y)) }));
  const menu = menuOf(a);
  const count = menu === 'same' && !a.cheatDay ? 1 : 7;
  return Array.from({ length: count }, (_, d) => {
    // Mix: Monday to Friday the same, Saturday and Sunday each different.
    const pick = menu === 'same' ? 0 : menu === 'mix' ? Math.max(0, d - 4) : d;
    return {
      id: makeId(),
      meals: perSlot.filter((s) => s.options.length > 0).map((s) => {
        if (s.slot === 'dinner' && a.cheatDay === d + 1) {
          const grams = (targetKcal * s.share * CHEAT_FACTOR * 100) / CHEAT_KCAL_PER_100;
          return { id: makeId(), name: names.cheat || names.dinner, time: s.time, items: [{ foodId: 'cheat-meal', grams: Math.round(grams / 5) * 5 }] };
        }
        const o = s.options[pick % s.options.length];
        const meal = { id: makeId(), name: names[s.slot], time: s.time, items: o.items.map(([foodId, grams]) => ({ foodId, grams })) };
        const factor = Math.min(1.8, Math.max(0.6, (targetKcal * s.share) / (mealTotals(meal, index).kcal || 1)));
        return { ...meal, items: meal.items.map((i) => ({ ...i, grams: Math.max(5, Math.round((i.grams * factor) / 5) * 5) })) };
      }),
    };
  });
}

/* ------------------------------------------------------------------ workouts */

/** With no gym days the plan is home workouts on Monday, Wednesday and Friday. */
export const HOME_DAYS = [1, 3, 5];

type Ex = [string, number, string];
interface Session { name: string; ex: Ex[] }
const GYM: Session[] = [
  { name: 'Full body A', ex: [['Goblet squat', 3, '8-12'], ['Push-up', 3, '8-15'], ['One-arm dumbbell row', 3, '8-12'], ['Plank', 3, '30 s']] },
  { name: 'Cardio and core', ex: [['Incline treadmill walk', 1, '25 min'], ['Plank', 3, '30 s'], ['Dead bug', 3, '10 each side']] },
  { name: 'Full body B', ex: [['Leg press', 3, '10-12'], ['Dumbbell shoulder press', 3, '8-12'], ['Lat pulldown', 3, '8-12'], ['Glute bridge', 3, '12-15']] },
];
const HOME: Session[] = [
  { name: 'Home full body', ex: [['Bodyweight squat', 3, '12-15'], ['Push-up', 3, '8-15'], ['Glute bridge', 3, '12-15'], ['Plank', 3, '30 s']] },
  { name: 'Home cardio and core', ex: [['Brisk walk', 1, '30 min'], ['Dead bug', 3, '10 each side'], ['Side plank', 3, '20 s']] },
];

export function buildWorkouts(gymDays: number[], makeId: () => string): TrainingDay[] {
  const home = gymDays.length === 0;
  const list = home ? HOME : GYM;
  const days = [...(home ? HOME_DAYS : gymDays)].sort((x, y) => x - y);
  return days.map((weekday, n) => {
    const s = list[n % list.length];
    return {
      id: makeId(), name: s.name, weekdays: [weekday],
      exercises: s.ex.map(([name, sets, reps]) => ({ id: makeId(), name, sets, reps })),
    };
  });
}

/* ------------------------------------------------------------------ everything together */

export interface BuiltPlan { numbers: GoalNumbers; prefs: FitnessPrefs; fitnessPlan: FitnessPlanData }

/** The preferences and plan to store for these answers; null when the answers are not valid. Never drops the set log. */
export function buildGoalPlan(
  a: GoalAnswers, prefs: FitnessPrefs, plan: FitnessPlanData | undefined, names: MealNames, today: Date, makeId: () => string,
): BuiltPlan | null {
  const out = goalNumbers(a);
  if (!out.ok) return null;
  const n = out.value;
  const birth = parseDayKey(dayKey(today));
  birth.setFullYear(birth.getFullYear() - a.age);
  const goal = a.kind === 'lose' ? 'cut' : a.kind === 'gain' ? 'leanBulk' : 'maintain';
  return {
    numbers: n,
    prefs: {
      ...prefs,
      goal: a,
      profile: { ...prefs.profile, sex: a.sex, birthDate: dayKey(birth), heightCm: a.heightCm },
      targets: {
        ...prefs.targets,
        stepsPerDay: n.stepsPerDay, stepsPerDayHistory: undefined, waterMl: n.waterMl, weightKg: a.targetKg,
        startWeightKg: a.currentKg, startedOn: a.startDate, workoutsPerWeek: a.gymDays.length || HOME_DAYS.length,
      },
      calories: { ...prefs.calories, mode: 'auto' },
    },
    fitnessPlan: {
      ...plan,
      diet: {
        days: buildMeals(a, n.targetKcal, names, makeId),
        mapping: 'weekday',
        // Changes dated after the new start belong to the replaced plan.
        targets: withTargetChange(plan?.diet?.targets?.filter((h) => h.from < a.startDate), { from: a.startDate, kcal: n.targetKcal, ...n.macros, goal }),
      },
      training: { days: buildWorkouts(a.gymDays, makeId) },
    },
  };
}

/** The date the plan reaches the goal, counted from its start. */
export function goalEndDate(a: GoalAnswers, weeks: number | null): Date | null {
  return weeks === null ? null : addDays(parseDayKey(a.startDate), weeks * 7);
}

/** How far the weight has moved from the start toward the target, 0..1. */
export function goalFraction(a: Pick<GoalAnswers, 'currentKg' | 'targetKg'>, nowKg: number | undefined): number {
  const span = a.targetKg - a.currentKg;
  if (!nowKg || span === 0) return 0;
  return Math.min(1, Math.max(0, (nowKg - a.currentKg) / span));
}
