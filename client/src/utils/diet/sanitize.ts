/**
 * Strict whitelist for `AppData.fitnessPlan`, used by the full-backup import and by the "Import plan from file" sheet.
 * Unknown fields are dropped, numbers must be finite and in range, strings are capped, counts are capped, ids must be
 * simple tokens and meal items must point at a known food. Anything invalid is dropped and counted. Pure functions.
 */
import type {
  CardioWeek, CustomFood, DietCalcInputs, DietGoal, DietPlan, DietTargetChange, FitnessPlanData, PlanDay, PlanMeal,
  PlanMealItem, TrainingDay, TrainingExercise, TrainingPlan, WorkoutSetLog,
} from '../../types';
import { BUILTIN_IDS } from './foods';
import { DAY_KEY, MAX_LOG_ENTRIES, MAX_TARGET_CHANGES } from './plan';

export const PLAN_FILE_KIND = 'fitness-plan';
export const PLAN_FILE_VERSION = 1;
/** Plan files above this size are rejected before parsing. */
export const MAX_PLAN_FILE_BYTES = 2 * 1024 * 1024;

export const PLAN_CAPS = {
  days: 14, mealsPerDay: 10, itemsPerMeal: 30, customFoods: 300, trainingDays: 14, exercisesPerDay: 40,
  cardioWeeks: 52, notes: 20, name: 80, note: 300, id: 40, reps: 20, grams: 2000,
} as const;

const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const GOALS: DietGoal[] = ['cut', 'maintain', 'recomp', 'leanBulk'];
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown, cap: number): unknown[] => (Array.isArray(v) ? v.slice(0, cap) : []);
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\p{Cc}/gu, ' ').trim().slice(0, max) : '');
const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);
const id = (v: unknown): string | undefined => (typeof v === 'string' && ID_RE.test(v) && !UNSAFE.has(v) ? v : undefined);

/** Counts what was dropped while cleaning (shown on the import preview). */
interface Ctx { dropped: number; used: Set<string> }
/** A unique id: the given one when valid and unused, else `prefix` + a counter. */
function uniqueId(ctx: Ctx, raw: unknown, prefix: string): string {
  let out = id(raw);
  if (!out || ctx.used.has(out)) {
    let n = ctx.used.size + 1;
    while (ctx.used.has(`${prefix}${n}`)) n += 1;
    out = `${prefix}${n}`;
  }
  ctx.used.add(out);
  return out;
}

function cleanFood(o: unknown, ctx: Ctx): CustomFood | null {
  if (!isObj(o)) { ctx.dropped += 1; return null; }
  const fid = id(o.id);
  const name = str(o.name, PLAN_CAPS.name);
  const kcal = num(o.kcal, 0, 900);
  const proteinG = num(o.proteinG, 0, 100);
  const carbsG = num(o.carbsG, 0, 100);
  const fatG = num(o.fatG, 0, 100);
  if (!fid || BUILTIN_IDS.has(fid) || !name || kcal === undefined || proteinG === undefined || carbsG === undefined || fatG === undefined
    || proteinG + carbsG + fatG > 100.5) { ctx.dropped += 1; return null; }
  const servingG = num(o.servingG, 0.1, PLAN_CAPS.grams);
  return { id: fid, name, kcal, proteinG, carbsG, fatG, ...(servingG !== undefined ? { servingG } : {}) };
}

function cleanItem(o: unknown, foods: Set<string>, ctx: Ctx): PlanMealItem | null {
  const foodId = isObj(o) ? id(o.foodId) : undefined;
  const grams = isObj(o) ? num(o.grams, 0.1, PLAN_CAPS.grams) : undefined;
  if (!foodId || !foods.has(foodId) || grams === undefined) { ctx.dropped += 1; return null; }
  return { foodId, grams: Math.round(grams * 10) / 10 };
}

function cleanMeal(o: unknown, foods: Set<string>, ctx: Ctx, n: number): PlanMeal | null {
  if (!isObj(o)) { ctx.dropped += 1; return null; }
  const time = typeof o.time === 'string' && HHMM.test(o.time) ? o.time : undefined;
  return {
    id: uniqueId(ctx, o.id, 'm'),
    name: str(o.name, PLAN_CAPS.name) || `Meal ${n + 1}`,
    ...(time ? { time } : {}),
    items: list(o.items, PLAN_CAPS.itemsPerMeal).map((it) => cleanItem(it, foods, ctx)).filter((x): x is PlanMealItem => !!x),
  };
}

function cleanDay(o: unknown, foods: Set<string>, ctx: Ctx): PlanDay | null {
  if (!isObj(o)) { ctx.dropped += 1; return null; }
  const name = str(o.name, PLAN_CAPS.name);
  return {
    id: uniqueId(ctx, o.id, 'd'),
    ...(name ? { name } : {}),
    meals: list(o.meals, PLAN_CAPS.mealsPerDay).map((m, i) => cleanMeal(m, foods, ctx, i)).filter((x): x is PlanMeal => !!x),
  };
}

function cleanTarget(o: unknown, ctx: Ctx): DietTargetChange | null {
  if (!isObj(o) || typeof o.from !== 'string' || !DAY_KEY.test(o.from)) { ctx.dropped += 1; return null; }
  const kcal = num(o.kcal, 800, 8000);
  const proteinG = num(o.proteinG, 0, 600);
  const carbsG = num(o.carbsG, 0, 1500);
  const fatG = num(o.fatG, 0, 400);
  if (kcal === undefined || proteinG === undefined || carbsG === undefined || fatG === undefined) { ctx.dropped += 1; return null; }
  const goal = GOALS.includes(o.goal as DietGoal) ? (o.goal as DietGoal) : undefined;
  return { from: o.from, kcal: Math.round(kcal), proteinG: Math.round(proteinG), carbsG: Math.round(carbsG), fatG: Math.round(fatG), ...(goal ? { goal } : {}) };
}

function cleanCalc(o: unknown): DietCalcInputs | undefined {
  if (!isObj(o)) return undefined;
  const out: DietCalcInputs = {};
  const steps = num(o.steps, 0, 60000); if (steps !== undefined) out.steps = Math.round(steps);
  const s = num(o.sessionsPerWeek, 0, 14); if (s !== undefined) out.sessionsPerWeek = s;
  const k = num(o.kcalPerSession, 0, 1500); if (k !== undefined) out.kcalPerSession = k;
  if (GOALS.includes(o.goal as DietGoal)) out.goal = o.goal as DietGoal;
  const c = num(o.cutPct, 0.1, 0.25); if (c !== undefined) out.cutPct = c;
  return Object.keys(out).length ? out : undefined;
}

export function cleanDiet(o: unknown, ctx: Ctx): DietPlan | undefined {
  if (!isObj(o)) return undefined;
  const customFoods: CustomFood[] = [];
  const seen = new Set<string>();
  list(o.customFoods, PLAN_CAPS.customFoods).forEach((f) => {
    const c = cleanFood(f, ctx);
    if (c && !seen.has(c.id)) { seen.add(c.id); customFoods.push(c); } else if (c) ctx.dropped += 1;
  });
  const foods = new Set<string>([...BUILTIN_IDS, ...seen]);
  const days = list(o.days, PLAN_CAPS.days).map((d) => cleanDay(d, foods, ctx)).filter((x): x is PlanDay => !!x);
  const byFrom = new Map<string, DietTargetChange>();
  list(o.targets, MAX_TARGET_CHANGES).forEach((t) => { const c = cleanTarget(t, ctx); if (c) byFrom.set(c.from, c); });
  const targets = [...byFrom.values()].sort((a, b) => a.from.localeCompare(b.from));
  const calc = cleanCalc(o.calc);
  return {
    days,
    ...(customFoods.length ? { customFoods } : {}),
    ...(targets.length ? { targets } : {}),
    ...(o.mapping === 'rotate' || o.mapping === 'weekday' ? { mapping: o.mapping } : {}),
    ...(typeof o.cycleStart === 'string' && DAY_KEY.test(o.cycleStart) ? { cycleStart: o.cycleStart } : {}),
    ...(calc ? { calc } : {}),
  };
}

function cleanExercise(o: unknown, ctx: Ctx): TrainingExercise | null {
  if (!isObj(o)) { ctx.dropped += 1; return null; }
  const name = str(o.name, PLAN_CAPS.name);
  const sets = num(o.sets, 1, 20);
  if (!name || sets === undefined) { ctx.dropped += 1; return null; }
  const reps = str(typeof o.reps === 'number' ? String(o.reps) : o.reps, PLAN_CAPS.reps);
  const restSec = num(o.restSec, 0, 900);
  const notes = str(o.notes, PLAN_CAPS.note);
  const group = str(o.group, PLAN_CAPS.name);
  return {
    id: uniqueId(ctx, o.id, 'x'), name, sets: Math.round(sets), reps,
    ...(restSec !== undefined ? { restSec: Math.round(restSec) } : {}),
    ...(notes ? { notes } : {}), ...(group ? { group } : {}),
  };
}

function cleanTrainingDay(o: unknown, ctx: Ctx): TrainingDay | null {
  if (!isObj(o)) { ctx.dropped += 1; return null; }
  const name = str(o.name, PLAN_CAPS.name);
  if (!name) { ctx.dropped += 1; return null; }
  const weekdays = Array.from(new Set(list(o.weekdays, 7).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 7))).sort((a, b) => a - b);
  return {
    id: uniqueId(ctx, o.id, 't'), name, weekdays,
    exercises: list(o.exercises, PLAN_CAPS.exercisesPerDay).map((e) => cleanExercise(e, ctx)).filter((x): x is TrainingExercise => !!x),
  };
}

function cleanCardio(o: unknown, ctx: Ctx): CardioWeek | null {
  const week = isObj(o) ? num(o.week, 1, 520) : undefined;
  const minutes = isObj(o) ? num(o.minutes, 1, 600) : undefined;
  if (!isObj(o) || week === undefined || minutes === undefined) { ctx.dropped += 1; return null; }
  const speed = num(o.speed, 0, 40);
  const incline = num(o.incline, 0, 40);
  const notes = str(o.notes, PLAN_CAPS.note);
  return {
    week: Math.round(week), minutes: Math.round(minutes),
    ...(speed !== undefined ? { speed } : {}), ...(incline !== undefined ? { incline } : {}), ...(notes ? { notes } : {}),
  };
}

export function cleanTraining(o: unknown, ctx: Ctx): TrainingPlan | undefined {
  if (!isObj(o)) return undefined;
  const name = str(o.name, PLAN_CAPS.name);
  const cardio = list(o.cardio, PLAN_CAPS.cardioWeeks).map((c) => cleanCardio(c, ctx)).filter((x): x is CardioWeek => !!x);
  const notes = list(o.notes, PLAN_CAPS.notes).map((n) => str(n, PLAN_CAPS.note)).filter(Boolean);
  return {
    ...(name ? { name } : {}),
    days: list(o.days, PLAN_CAPS.trainingDays).map((d) => cleanTrainingDay(d, ctx)).filter((x): x is TrainingDay => !!x),
    ...(cardio.length ? { cardio } : {}),
    ...(typeof o.cardioStart === 'string' && DAY_KEY.test(o.cardioStart) ? { cardioStart: o.cardioStart } : {}),
    ...(notes.length ? { notes } : {}),
  };
}

function cleanLog(v: unknown, ctx: Ctx): WorkoutSetLog[] {
  const raw = Array.isArray(v) ? v.slice(-MAX_LOG_ENTRIES) : [];
  const out: WorkoutSetLog[] = [];
  raw.forEach((o) => {
    if (!isObj(o) || typeof o.date !== 'string' || !DAY_KEY.test(o.date)) { ctx.dropped += 1; return; }
    const dayId = id(o.dayId); const exerciseId = id(o.exerciseId); const set = num(o.set, 1, 20);
    if (!dayId || !exerciseId || set === undefined || !Number.isInteger(set)) { ctx.dropped += 1; return; }
    const weightKg = num(o.weightKg, 0, 1000); const reps = num(o.reps, 0, 500);
    out.push({
      date: o.date, dayId, exerciseId, exercise: str(o.exercise, PLAN_CAPS.name), set, done: o.done === true,
      ...(weightKg !== undefined ? { weightKg } : {}), ...(reps !== undefined ? { reps: Math.round(reps) } : {}),
    });
  });
  return out;
}

export interface CleanPlanResult { plan: FitnessPlanData; dropped: number }

/** Whitelists a stored or imported `fitnessPlan` object. */
export function sanitizeFitnessPlan(raw: unknown): CleanPlanResult {
  const ctx: Ctx = { dropped: 0, used: new Set() };
  if (!isObj(raw)) return { plan: {}, dropped: raw === undefined ? 0 : 1 };
  const diet = cleanDiet(raw.diet, ctx);
  const training = cleanTraining(raw.training, ctx);
  const log = cleanLog(raw.log, ctx);
  return { plan: { ...(diet ? { diet } : {}), ...(training ? { training } : {}), ...(log.length ? { log } : {}) }, dropped: ctx.dropped };
}

/* ------------------------------------------------------------------ plan file (import / export) */

export interface PlanFile { kind: typeof PLAN_FILE_KIND; v: number; diet?: DietPlan; training?: TrainingPlan }
export interface PlanCounts { days: number; meals: number; items: number; foods: number; trainingDays: number; exercises: number; cardioWeeks: number }
export type ParsedPlanFile =
  | { ok: true; plan: { diet?: DietPlan; training?: TrainingPlan }; counts: PlanCounts; dropped: number }
  | { ok: false; error: 'tooLarge' | 'notJson' | 'wrongKind' | 'empty' };

export function planCounts(p: { diet?: DietPlan; training?: TrainingPlan }): PlanCounts {
  const days = p.diet?.days || [];
  const tDays = p.training?.days || [];
  return {
    days: days.length,
    meals: days.reduce((n, d) => n + d.meals.length, 0),
    items: days.reduce((n, d) => n + d.meals.reduce((m, x) => m + x.items.length, 0), 0),
    foods: p.diet?.customFoods?.length ?? 0,
    trainingDays: tDays.length,
    exercises: tDays.reduce((n, d) => n + d.exercises.length, 0),
    cardioWeeks: p.training?.cardio?.length ?? 0,
  };
}

/** Parses and validates a plan file's text (size cap first, then JSON, kind check and the same sanitizer). Never throws. */
export function parsePlanFile(textContent: string): ParsedPlanFile {
  if (typeof textContent !== 'string' || textContent.length > MAX_PLAN_FILE_BYTES) return { ok: false, error: 'tooLarge' };
  let parsed: unknown;
  try { parsed = JSON.parse(textContent); } catch { return { ok: false, error: 'notJson' }; }
  if (!isObj(parsed)) return { ok: false, error: 'wrongKind' };
  if (parsed.kind !== undefined && parsed.kind !== PLAN_FILE_KIND) return { ok: false, error: 'wrongKind' };
  if (!isObj(parsed.diet) && !isObj(parsed.training)) return { ok: false, error: 'wrongKind' };
  const { plan, dropped } = sanitizeFitnessPlan({ diet: parsed.diet, training: parsed.training });
  const out = { ...(plan.diet ? { diet: plan.diet } : {}), ...(plan.training ? { training: plan.training } : {}) };
  const counts = planCounts(out);
  if (counts.days === 0 && counts.trainingDays === 0) return { ok: false, error: 'empty' };
  return { ok: true, plan: out, counts, dropped };
}

/** The plan file for "Export plan": diet and training, never the workout log. */
export function buildPlanFile(plan: FitnessPlanData | undefined): PlanFile {
  return { kind: PLAN_FILE_KIND, v: PLAN_FILE_VERSION, ...(plan?.diet ? { diet: plan.diet } : {}), ...(plan?.training ? { training: plan.training } : {}) };
}

/**
 * Applies an imported plan: diet days, custom foods and day mapping are replaced, target changes are merged by date
 * (the file wins on the same date, other dates are kept), the training plan is replaced, the workout log is kept.
 */
export function applyImportedPlan(current: FitnessPlanData | undefined, incoming: { diet?: DietPlan; training?: TrainingPlan }): FitnessPlanData {
  const cur = current || {};
  let diet = cur.diet;
  if (incoming.diet) {
    const byFrom = new Map((cur.diet?.targets || []).map((t) => [t.from, t]));
    (incoming.diet.targets || []).forEach((t) => byFrom.set(t.from, t));
    const targets = [...byFrom.values()].sort((a, b) => a.from.localeCompare(b.from)).slice(-MAX_TARGET_CHANGES);
    diet = {
      ...(cur.diet || {}), days: incoming.diet.days, customFoods: incoming.diet.customFoods,
      mapping: incoming.diet.mapping, cycleStart: incoming.diet.cycleStart,
      ...(targets.length ? { targets } : {}),
    };
    if (!diet.customFoods) delete diet.customFoods;
    if (!diet.mapping) delete diet.mapping;
    if (!diet.cycleStart) delete diet.cycleStart;
  }
  return { ...cur, ...(diet ? { diet } : {}), ...(incoming.training ? { training: incoming.training } : {}) };
}
