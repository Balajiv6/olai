/** Daily steps goal default; `settings.fitness.targets.stepsPerDay` overrides it. */
export const DAILY_STEP_GOAL = 10000;

export const DEFAULT_GLASS_ML = 250;
export const WATER_ML_PER_KG = 33;
export const WATER_MIN_ML = 1500;
export const WATER_MAX_ML = 4000;
export const KCAL_PER_KG = 7700;
export const FLOOR_KCAL = { male: 1500, female: 1200 } as const;
/** A day counts toward the streak when its score is at least this many percent. */
export const STREAK_MIN_SCORE = 80;
export const MAX_MEALS = 8;
export const WEIGHT_FORECAST_DAYS = 28;
export const REMINDER_BUDGET = 60;
/** Days of per-day detail kept in `fitnessLog`. */
export const FITNESS_LOG_KEEP_DAYS = 400;

/** Meal templates: slot ids with their share of the daily target and default clock time. */
export const DEFAULT_MEALS: Record<3 | 4 | 5, { id: 'breakfast' | 'lunch' | 'snack' | 'dinner'; time: string }[]> = {
  3: [{ id: 'breakfast', time: '08:00' }, { id: 'lunch', time: '13:00' }, { id: 'dinner', time: '19:30' }],
  4: [{ id: 'breakfast', time: '08:00' }, { id: 'lunch', time: '13:00' }, { id: 'snack', time: '16:30' }, { id: 'dinner', time: '19:30' }],
  5: [{ id: 'breakfast', time: '08:00' }, { id: 'snack', time: '10:30' }, { id: 'lunch', time: '13:00' }, { id: 'snack', time: '16:30' }, { id: 'dinner', time: '19:30' }],
};

export const DEFAULT_REMINDERS = {
  master: false,
  quiet: { start: '22:00', end: '07:00' },
  water: { on: false, intervalMin: 60, start: '08:00', end: '21:00' },
  stand: { on: false, intervalMin: 60, start: '09:00', end: '17:00', weekdaysOnly: false },
  daily: { on: false, times: ['19:00'] },
  workout: { on: false, time: '17:30' },
  meal: { on: false, leadMin: 10 },
} as const;
