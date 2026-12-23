/**
 * Import hardening: every file that comes from outside (full backup or family share) is passed through these
 * whitelists before it reaches the app data. Unknown fields are dropped, types are coerced, months must be real
 * `YYYY-MM`, amounts must be finite numbers, and nothing that is rendered as text can be an object.
 * Pure functions, no React.
 */
import { migrateModules, sanitizeModules } from './modules';
import { migrateToEuroOnly } from './euroMigration';
import { sanitizePlanHistory } from './planHistory';
import { sanitizeFitnessPlan } from './diet/sanitize';
import type { AppData, CalendarEvent, Goal, GoalCheckpoint, GoalReview, MonthlyAllocation, NoteItem, PlanStep, SavingsGoal, TodoItem } from '../types';

/** Files above this size are rejected before parsing. */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DAY_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAX_TEXT = 20000;
const MAX_ITEMS = 5000;
const MAX_DEPTH = 24;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, MAX_ITEMS) : []);

/** Text field: strings pass, numbers become text, anything else (objects, arrays) becomes ''. */
export const text = (v: unknown, max = MAX_TEXT): string => {
  if (typeof v === 'string') return v.slice(0, max);
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
};
const optText = (v: unknown, max?: number): string | undefined => (typeof v === 'string' || typeof v === 'number' ? text(v, max) : undefined);
export const finite = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const optNum = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const bool = (v: unknown): boolean => v === true;
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => (allowed.includes(v as T) ? (v as T) : undefined);

/** True for an ISO month ("2026-12-01T00:00:00.000Z" or "2026-12") whose first 7 characters are a real YYYY-MM. */
export const isMonthValue = (v: unknown): v is string => typeof v === 'string' && YM_RE.test(v.slice(0, 7)) && (v.length === 7 || !Number.isNaN(Date.parse(v)));

/** Deep copy without prototype-polluting keys, with a depth cap. Used for collections that have no field whitelist. */
export function stripUnsafeKeys(v: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return null;
  if (Array.isArray(v)) return v.slice(0, MAX_ITEMS).map((x) => stripUnsafeKeys(x, depth + 1));
  if (isObj(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) if (!UNSAFE_KEYS.has(k)) out[k] = stripUnsafeKeys(val, depth + 1);
    return out;
  }
  return v;
}

const months = (v: unknown): MonthlyAllocation[] => arr(v)
  .filter((r): r is Record<string, unknown> => isObj(r) && isMonthValue(r.month) && Number.isFinite(finite(r.amount, NaN)))
  .map((r) => ({ month: r.month as string, amount: finite(r.amount) }));

const strings = (v: unknown, ok: (s: string) => boolean = () => true): string[] => arr(v).filter((s): s is string => typeof s === 'string' && ok(s)).map((s) => s.slice(0, 200));

const STEP_KINDS = ['step', 'task', 'amount', 'target'] as const;
const steps = (v: unknown): PlanStep[] => arr(v).filter(isObj).map((s): PlanStep => ({
  id: text(s.id, 100), title: text(s.title, 500), kind: pick(s.kind, STEP_KINDS) ?? 'step',
  ...(typeof s.ym === 'string' && YM_RE.test(s.ym) ? { ym: s.ym } : {}),
  ...(typeof s.date === 'string' && DAY_RE.test(s.date) ? { date: s.date } : {}),
  ...(s.done !== undefined ? { done: bool(s.done) } : {}),
  ...(typeof s.todoId === 'string' ? { todoId: s.todoId.slice(0, 100) } : {}),
  ...(optNum(s.value) !== undefined ? { value: optNum(s.value) } : {}),
}));

const checkpoints = (v: unknown): GoalCheckpoint[] => arr(v).filter(isObj)
  .filter((c) => typeof c.ym === 'string' && YM_RE.test(c.ym) && Number.isFinite(finite(c.value, NaN)))
  .map((c) => ({ ym: c.ym as string, value: finite(c.value) }));

const reviews = (v: unknown): GoalReview[] => arr(v).filter(isObj)
  .filter((r) => Number.isInteger(r.year) && !!pick(r.outcome, ['achieved', 'carried', 'dropped'] as const))
  .map((r) => ({ year: r.year as number, outcome: r.outcome as GoalReview['outcome'], reviewedAt: text(r.reviewedAt, 40) }));

/** The shared GoalFields whitelist. */
function goalFields(o: Record<string, unknown>) {
  return {
    ...(pick(o.area, ['finance', 'fitness', 'personal'] as const) ? { area: pick(o.area, ['finance', 'fitness', 'personal'] as const) } : {}),
    ...(optText(o.category, 200) !== undefined ? { category: optText(o.category, 200) } : {}),
    ...(pick(o.horizon, ['this-year', 'long-term'] as const) ? { horizon: pick(o.horizon, ['this-year', 'long-term'] as const) } : {}),
    ...(typeof o.startDate === 'string' && DAY_RE.test(o.startDate) ? { startDate: o.startDate } : {}),
    ...(typeof o.targetDate === 'string' && DAY_RE.test(o.targetDate) ? { targetDate: o.targetDate } : {}),
    checkpoints: checkpoints(o.checkpoints),
    ...(pick(o.style, ['measured', 'milestone', 'habit'] as const) ? { style: pick(o.style, ['measured', 'milestone', 'habit'] as const) } : {}),
    steps: steps(o.steps),
    ...(optText(o.metric, 100) !== undefined ? { metric: optText(o.metric, 100) } : {}),
    ...(optText(o.unit, 50) !== undefined ? { unit: optText(o.unit, 50) } : {}),
    ...(optNum(o.startValue) !== undefined ? { startValue: optNum(o.startValue) } : {}),
    ...(optNum(o.targetValue) !== undefined ? { targetValue: optNum(o.targetValue) } : {}),
    ...(optNum(o.currentValue) !== undefined ? { currentValue: optNum(o.currentValue) } : {}),
    ...(optNum(o.habitPerWeek) !== undefined ? { habitPerWeek: optNum(o.habitPerWeek) } : {}),
    habitLog: strings(o.habitLog, (s) => DAY_RE.test(s)),
    reviews: reviews(o.reviews),
    ...(typeof o.droppedAt === 'string' ? { droppedAt: text(o.droppedAt, 40) } : {}),
    ...(typeof o.createdAt === 'string' ? { createdAt: text(o.createdAt, 40) } : {}),
  };
}

export function cleanSavingsGoal(o: Record<string, unknown>): SavingsGoal {
  return {
    ...goalFields(o),
    id: text(o.id, 100), title: text(o.title, 500), targetAmount: finite(o.targetAmount), priority: finite(o.priority),
    isAchieved: bool(o.isAchieved), remainingAmount: finite(o.remainingAmount), amountSavedSoFar: finite(o.amountSavedSoFar),
    currency: text(o.currency, 10),
    monthlyPlan: months(o.monthlyPlan), actualPlan: months(o.actualPlan),
    ...(typeof o.importedFrom === 'string' ? { importedFrom: text(o.importedFrom, 100) } : {}),
  };
}

export function cleanGoal(o: Record<string, unknown>): Goal {
  return {
    ...goalFields(o),
    id: text(o.id, 100), title: text(o.title, 500), area: o.area === 'personal' ? 'personal' : 'fitness', isAchieved: bool(o.isAchieved),
    ...(typeof o.importedFrom === 'string' ? { importedFrom: text(o.importedFrom, 100) } : {}),
  } as Goal;
}

export function cleanTodo(o: Record<string, unknown>): TodoItem {
  const out: TodoItem = {
    id: text(o.id, 100), name: text(o.name, 500),
    priority: pick(o.priority, ['high', 'medium', 'low'] as const) ?? 'medium',
    status: pick(o.status, ['done', 'yet to start', 'in progress', 'blocked'] as const) ?? 'yet to start',
    isAppointment: bool(o.isAppointment),
  };
  for (const k of ['category', 'location', 'appointmentLocation'] as const) if (optText(o[k], 500) !== undefined) out[k] = optText(o[k], 500);
  if (typeof o.appointmentDate === 'string') out.appointmentDate = text(o.appointmentDate, 40);
  if (typeof o.appointmentTime === 'string') out.appointmentTime = text(o.appointmentTime, 10);
  if (typeof o.dueDate === 'string') out.dueDate = text(o.dueDate, 40);
  if (typeof o.dueTime === 'string') out.dueTime = text(o.dueTime, 10);
  for (const k of ['alertDayBefore', 'alert30MinsBefore', 'alert15MinsBefore'] as const) if (o[k] !== undefined) out[k] = bool(o[k]);
  if (typeof o.completedAt === 'string') out.completedAt = text(o.completedAt, 40);
  if (typeof o.archivedAt === 'string') out.archivedAt = text(o.archivedAt, 40);
  if (typeof o.eventId === 'string') out.eventId = text(o.eventId, 100);
  if (typeof o.goalId === 'string') out.goalId = text(o.goalId, 100);
  if (Array.isArray(o.notificationIds)) out.notificationIds = strings(o.notificationIds);
  if (typeof o.importedFrom === 'string') out.importedFrom = text(o.importedFrom, 100);
  return out;
}

export function cleanNote(o: Record<string, unknown>): NoteItem {
  return {
    id: text(o.id, 100), title: text(o.title, 500), content: text(o.content), category: text(o.category, 200),
    createdAt: text(o.createdAt, 40), updatedAt: text(o.updatedAt, 40), isPinned: bool(o.isPinned),
    ...(typeof o.importedFrom === 'string' ? { importedFrom: text(o.importedFrom, 100) } : {}),
  };
}

export function cleanEvent(o: Record<string, unknown>): CalendarEvent {
  return {
    id: text(o.id, 100), title: text(o.title, 500),
    kind: pick(o.kind, ['appointment', 'important'] as const) ?? 'important',
    date: text(o.date, 10),
    ...(typeof o.time === 'string' ? { time: text(o.time, 10) } : {}),
    repeat: pick(o.repeat, ['none', 'yearly', 'monthly', 'weekly'] as const) ?? 'none',
    remindDays: arr(o.remindDays).filter((n): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 365),
    ...(o.needsAction !== undefined ? { needsAction: bool(o.needsAction) } : {}),
    ...(typeof o.actionDate === 'string' && DAY_RE.test(o.actionDate) ? { actionDate: o.actionDate } : {}),
    ...(optText(o.location, 500) !== undefined ? { location: optText(o.location, 500) } : {}),
    ...(typeof o.importedFrom === 'string' ? { importedFrom: text(o.importedFrom, 100) } : {}),
  };
}

/** Sets, validates or removes a plan-history field (valid `YYYY-MM`, finite non-negative amounts, unique and sorted). */
function cleanHistoryField(o: Record<string, unknown>, key: string): void {
  const h = sanitizePlanHistory(o[key]);
  if (h) o[key] = h; else delete o[key];
}

/** Expenses and income carry effective-dated plan histories: validate them, everything else was already deep-copied. */
function cleanPlanHistories(key: 'expenses' | 'income', list: Record<string, unknown>[]): Record<string, unknown>[] {
  for (const o of list) {
    if (key === 'expenses') cleanHistoryField(o, 'planHistory');
    else {
      cleanHistoryField(o, 'salaryHistory');
      if (Array.isArray(o.benefits)) for (const b of o.benefits) if (isObj(b)) cleanHistoryField(b, 'history');
    }
  }
  return list;
}

/** `settings.fitness.targets.stepsPerDayHistory` gets the same validation. */
function cleanSettingsHistories(settings: unknown): unknown {
  if (!isObj(settings)) return settings;
  const fitness = settings.fitness;
  const targets = isObj(fitness) ? fitness.targets : undefined;
  if (isObj(targets)) cleanHistoryField(targets, 'stepsPerDayHistory');
  const mods = sanitizeModules(settings.modules);
  if (mods) settings.modules = mods; else delete settings.modules;
  return settings;
}

const items = <T>(v: unknown, clean: (o: Record<string, unknown>) => T): T[] => arr(v).filter(isObj).map(clean);

type Kind = 'array' | 'object' | 'string' | 'number';
/** The only top-level keys a full backup may carry (`indiaExpenses` is legacy: old files still import, the migration converts it). */
const BACKUP_KEYS: Record<keyof AppData, Kind> = {
  income: 'array', totalIncome: 'number', expenses: 'array', recurringExpenses: 'array', expensePeriods: 'array', activePeriodId: 'string',
  savingsGoals: 'array', goals: 'array', canSave: 'object', savingsStatus: 'array', indiaExpenses: 'array', loanTransactions: 'array',
  homeLoan: 'object', constructionTransactions: 'array', constructionSummary: 'object', emiSchedule: 'array', actualExpenses: 'array',
  budgetLimits: 'array', budgetAlerts: 'array', todos: 'array', personalInfo: 'array', credentials: 'array', fitnessEntries: 'array',
  notes: 'array', events: 'array', workoutPlans: 'array', walkSessions: 'array', fitnessLog: 'object', fitnessPlan: 'object', settings: 'object',
};

export interface SanitizedBackup {
  data: Partial<AppData>;
  /** Item counts per collection, for the confirmation step. */
  counts: Record<string, number>;
  /** Top-level keys that were dropped (unknown or of the wrong type). */
  dropped: string[];
  /** Records the euro-only migration kept unconverted because the file had no usable rate. */
  needsReview: number;
}

/** Whitelists a parsed full backup. Returns null when it is not an object or holds nothing usable. */
export function sanitizeBackup(parsed: unknown): SanitizedBackup | null {
  if (!isObj(parsed)) return null;
  const data: Record<string, unknown> = {};
  const counts: Record<string, number> = {};
  const dropped: string[] = [];
  for (const [key, value] of Object.entries(parsed)) {
    const kind = (BACKUP_KEYS as Record<string, Kind | undefined>)[key];
    if (!kind || UNSAFE_KEYS.has(key)) { dropped.push(key); continue; }
    if (kind === 'array' && !Array.isArray(value)) { dropped.push(key); continue; }
    if (kind === 'object' && !isObj(value)) { dropped.push(key); continue; }
    if (kind === 'string' && typeof value !== 'string') { dropped.push(key); continue; }
    if (kind === 'number' && !Number.isFinite(value)) { dropped.push(key); continue; }
    switch (key) {
      case 'savingsGoals': data[key] = items(value, cleanSavingsGoal); break;
      case 'goals': data[key] = items(value, cleanGoal); break;
      case 'todos': data[key] = items(value, cleanTodo); break;
      case 'notes': data[key] = items(value, cleanNote); break;
      case 'events': data[key] = items(value, cleanEvent); break;
      case 'canSave': {
        const cs: Record<string, number> = {};
        for (const [ym, n] of Object.entries(value as Record<string, unknown>)) if (YM_RE.test(ym) && Number.isFinite(n)) cs[ym] = n as number;
        data[key] = cs;
        break;
      }
      case 'expenses': case 'income': data[key] = cleanPlanHistories(key, arr(stripUnsafeKeys(value)).filter(isObj) as Record<string, unknown>[]); break;
      case 'settings': data[key] = cleanSettingsHistories(stripUnsafeKeys(value)); break;
      // Same strict whitelist as the "Import plan from file" sheet (caps, ranges, known food ids).
      case 'fitnessPlan': data[key] = sanitizeFitnessPlan(value).plan; break;
      default: data[key] = kind === 'array' ? arr(stripUnsafeKeys(value)).filter(isObj) : stripUnsafeKeys(value);
    }
    if (Array.isArray(data[key])) counts[key] = (data[key] as unknown[]).length;
  }
  if (Object.keys(data).length === 0) return null;
  // Old files carry a secondary region in another currency: convert it to euro here so every import path is euro only.
  const migrated = migrateToEuroOnly(data as Partial<AppData>);
  // A backup with loan data and no module flag keeps Loans on.
  const result = migrateModules(migrated.data).data as Record<string, unknown>;
  for (const key of Object.keys(counts)) if (Array.isArray(result[key])) counts[key] = (result[key] as unknown[]).length;
  return { data: result as Partial<AppData>, counts, dropped, needsReview: migrated.needsReview };
}
