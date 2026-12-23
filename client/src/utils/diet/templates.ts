/**
 * Generic starting templates (written for this app; not taken from any coach's or gym's material). Meal names come
 * from the caller (translated); food and exercise names are data. Ids are fresh on every build. Pure functions.
 */
import type { CardioWeek, PlanDay, TrainingDay, TrainingPlan } from '../../types';

export interface MealLabels { breakfast: string; snack: string; lunch: string; dinner: string; day: (n: number) => string }
type MealSpec = [slot: 'breakfast' | 'snack' | 'lunch' | 'dinner', time: string, items: [foodId: string, grams: number][]];

/** High-protein 7-day sample, about 1900-2000 kcal a day before scaling. Every food id is in the built-in table. */
const DIET_7: MealSpec[][] = [
  [
    ['breakfast', '08:00', [['oats', 50], ['milk-whole', 200], ['banana', 100], ['whey', 30]]],
    ['snack', '11:00', [['greek-yogurt', 150], ['berries', 100]]],
    ['lunch', '13:30', [['rice-white', 180], ['chicken-breast', 150], ['broccoli', 100], ['olive-oil', 5]]],
    ['snack', '17:00', [['almonds', 20], ['apple', 150]]],
    ['dinner', '20:00', [['chapati', 80], ['dal', 200], ['paneer', 60], ['mixed-veg', 150]]],
  ],
  [
    ['breakfast', '08:00', [['egg-boiled', 100], ['egg-white', 99], ['bread-wholegrain', 70], ['tomato', 100]]],
    ['snack', '11:00', [['fruit-mixed', 150], ['peanuts', 20]]],
    ['lunch', '13:30', [['quinoa', 180], ['salmon', 130], ['spinach', 100], ['olive-oil', 5]]],
    ['snack', '17:00', [['whey', 30], ['banana', 120]]],
    ['dinner', '20:00', [['rice-brown', 150], ['chickpeas', 150], ['cauliflower', 150], ['oil', 5]]],
  ],
  [
    ['breakfast', '08:00', [['idli', 156], ['sambar', 200], ['egg-boiled', 100]]],
    ['snack', '11:00', [['curd', 150], ['papaya', 150]]],
    ['lunch', '13:30', [['rice-white', 180], ['fish-white', 180], ['green-beans', 100], ['carrot', 80], ['oil', 5]]],
    ['snack', '17:00', [['green-gram', 120], ['cucumber', 100]]],
    ['dinner', '20:00', [['chapati', 80], ['chicken-curry', 200], ['lettuce', 50]]],
  ],
  [
    ['breakfast', '08:00', [['poha', 200], ['egg-white', 132], ['orange', 130]]],
    ['snack', '11:00', [['greek-yogurt', 170], ['walnuts', 15]]],
    ['lunch', '13:30', [['pasta', 200], ['turkey-breast', 130], ['tomato', 120], ['bell-pepper', 100], ['olive-oil', 5]]],
    ['snack', '17:00', [['whey', 30], ['apple', 150]]],
    ['dinner', '20:00', [['rice-brown', 150], ['tofu', 200], ['broccoli', 150], ['oil', 5]]],
  ],
  [
    ['breakfast', '08:00', [['dosa', 180], ['coconut-chutney', 40], ['egg-boiled', 100]]],
    ['snack', '11:00', [['fruit-mixed', 150], ['almonds', 15]]],
    ['lunch', '13:30', [['rice-white', 180], ['chicken-breast', 150], ['dal', 150], ['cabbage', 100]]],
    ['snack', '17:00', [['cottage-cheese', 150], ['pineapple', 100]]],
    ['dinner', '20:00', [['sweet-potato', 200], ['prawns', 180], ['mixed-veg', 150], ['olive-oil', 5]]],
  ],
  [
    ['breakfast', '08:00', [['oats', 50], ['milk-skim', 250], ['chia', 10], ['berries', 100], ['whey', 20]]],
    ['snack', '11:00', [['egg-boiled', 100], ['cucumber', 100]]],
    ['lunch', '13:30', [['khichdi', 300], ['curd', 150], ['okra', 100]]],
    ['snack', '17:00', [['banana', 120], ['peanut-butter', 16]]],
    ['dinner', '20:00', [['potato', 200], ['beef-lean', 130], ['green-beans', 150], ['olive-oil', 5]]],
  ],
  [
    ['breakfast', '08:00', [['upma', 200], ['egg-white', 99], ['banana', 100]]],
    ['snack', '11:00', [['greek-yogurt', 150], ['pomegranate', 100]]],
    ['lunch', '13:30', [['rice-white', 180], ['kidney-beans', 150], ['paneer', 50], ['spinach', 100]]],
    ['snack', '17:00', [['whey', 30], ['dates', 24]]],
    ['dinner', '20:00', [['chapati', 80], ['tuna-canned', 120], ['mixed-veg', 150], ['oil', 5]]],
  ],
];

export function buildDietTemplate(makeId: () => string, labels: MealLabels): PlanDay[] {
  return DIET_7.map((meals, d) => ({
    id: makeId(),
    name: labels.day(d + 1),
    meals: meals.map(([slot, time, items]) => ({ id: makeId(), name: labels[slot], time, items: items.map(([foodId, grams]) => ({ foodId, grams })) })),
  }));
}

/** Food ids used by the diet template (tests check they all exist). */
export const DIET_TEMPLATE_FOOD_IDS = Array.from(new Set(DIET_7.flatMap((d) => d.flatMap((m) => m[2].map((i) => i[0])))));

/* ------------------------------------------------------------------ workouts */

export type WorkoutTemplateId = 'ppl' | 'upperLower' | 'fullBody';
export const WORKOUT_TEMPLATES: WorkoutTemplateId[] = ['ppl', 'upperLower', 'fullBody'];

type Ex = [name: string, sets: number, reps: string, restSec: number, notes?: string];
interface DaySpec { name: string; weekdays: number[]; ex: Ex[] }

const PUSH: Ex[] = [
  ['Bench press', 4, '6-10', 120, 'Shoulder blades back, controlled lowering.'],
  ['Incline dumbbell press', 3, '8-12', 90],
  ['Overhead press', 3, '8-12', 90, 'Brace the core, press straight up.'],
  ['Lateral raise', 3, '12-15', 60],
  ['Triceps pushdown', 3, '10-15', 60],
  ['Overhead triceps extension', 3, '12-15', 60],
];
const PULL: Ex[] = [
  ['Deadlift', 3, '5-8', 150, 'Neutral spine, bar close to the legs.'],
  ['Lat pulldown', 4, '8-12', 90],
  ['Seated cable row', 3, '8-12', 90, 'Chest up, squeeze the shoulder blades.'],
  ['Face pull', 3, '12-15', 60],
  ['Dumbbell curl', 3, '8-12', 60],
  ['Hammer curl', 3, '10-12', 60],
];
const LEGS: Ex[] = [
  ['Back squat', 4, '6-10', 150, 'Knees track over the toes, full depth you control.'],
  ['Romanian deadlift', 3, '8-12', 120, 'Hip hinge, feel the hamstrings.'],
  ['Leg press', 3, '10-15', 90],
  ['Leg curl', 3, '12-15', 60],
  ['Hip thrust', 3, '8-12', 90],
  ['Standing calf raise', 4, '12-20', 60],
];
const UPPER: Ex[] = [
  ['Bench press', 4, '6-10', 120], ['Barbell row', 4, '6-10', 120], ['Overhead press', 3, '8-12', 90],
  ['Lat pulldown', 3, '8-12', 90], ['Dumbbell curl', 2, '10-12', 60], ['Triceps pushdown', 2, '10-12', 60],
];
const LOWER: Ex[] = [
  ['Back squat', 4, '6-10', 150], ['Romanian deadlift', 3, '8-12', 120], ['Walking lunge', 3, '10-12', 90],
  ['Leg curl', 3, '12-15', 60], ['Standing calf raise', 3, '12-20', 60], ['Plank', 3, '30-60 s', 60],
];
const FULL_A: Ex[] = [
  ['Goblet squat', 3, '8-12', 90], ['Push-up', 3, '8-15', 60], ['One-arm dumbbell row', 3, '8-12', 60],
  ['Hip hinge with dumbbells', 3, '10-12', 90], ['Plank', 3, '30-45 s', 45],
];
const FULL_B: Ex[] = [
  ['Leg press', 3, '10-12', 90], ['Dumbbell shoulder press', 3, '8-12', 60], ['Lat pulldown', 3, '8-12', 60],
  ['Glute bridge', 3, '12-15', 60], ['Dead bug', 3, '10 each side', 45],
];

const SPECS: Record<WorkoutTemplateId, DaySpec[]> = {
  ppl: [
    { name: 'Push', weekdays: [1, 4], ex: PUSH },
    { name: 'Pull', weekdays: [2, 5], ex: PULL },
    { name: 'Legs', weekdays: [3, 6], ex: LEGS },
  ],
  upperLower: [
    { name: 'Upper', weekdays: [1, 4], ex: UPPER },
    { name: 'Lower', weekdays: [2, 5], ex: LOWER },
  ],
  fullBody: [
    { name: 'Full body A', weekdays: [1, 5], ex: FULL_A },
    { name: 'Full body B', weekdays: [3], ex: FULL_B },
  ],
};

/** Gentle 4-week walking progression (brisk or incline walk after training). */
export const CARDIO_TEMPLATE: CardioWeek[] = [
  { week: 1, minutes: 20, speed: 5, incline: 3 },
  { week: 2, minutes: 25, speed: 5, incline: 5 },
  { week: 3, minutes: 30, speed: 5, incline: 6 },
  { week: 4, minutes: 35, speed: 5.5, incline: 6 },
];

export function buildWorkoutTemplate(tid: WorkoutTemplateId, makeId: () => string, name: string, cardioStart: string): TrainingPlan {
  const days: TrainingDay[] = SPECS[tid].map((d) => ({
    id: makeId(), name: d.name, weekdays: [...d.weekdays],
    exercises: d.ex.map(([exName, sets, reps, restSec, notes]) => ({ id: makeId(), name: exName, sets, reps, restSec, ...(notes ? { notes } : {}) })),
  }));
  return { name, days, cardio: CARDIO_TEMPLATE.map((c) => ({ ...c })), cardioStart };
}
