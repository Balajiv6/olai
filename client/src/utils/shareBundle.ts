/**
 * Share with family: build a partial export (calendar, to-dos, savings goals, household expenses, notes) and merge a
 * received one as NEW items. Merging never overwrites or removes anything and always assigns fresh ids.
 * Credentials, personal info, loans and settings are never part of a share. Pure functions, no React.
 */
import type { AppData, CalendarEvent, Expense, ExpensePeriod, Goal, NoteItem, PlanStep, SavingsGoal, TodoItem } from '../types';
import { newId } from './id';
import { isDayKey } from './calendar';
import { cleanEvent, cleanGoal, cleanNote, cleanSavingsGoal, cleanTodo, isObj, text } from './importSanitize';
import { sanitizePlanHistory } from './planHistory';

export const SHARE_KIND = 'family-share';
export const SHARE_VERSION = 1;
export type ShareCategory = 'calendar' | 'todos' | 'savings' | 'household' | 'notes';
export const SHARE_CATEGORIES: ShareCategory[] = ['calendar', 'todos', 'savings', 'household', 'notes'];

export interface ShareBundle {
  kind: typeof SHARE_KIND;
  v: number;
  /** Sender's display name, shown on the preview and used for the "from" tag. */
  from: string;
  createdAt: string;
  items: {
    calendar?: TodoItem[];
    /** Calendar events (dates, repeats); travels with the `calendar` category. */
    events?: CalendarEvent[];
    todos?: TodoItem[];
    savings?: SavingsGoal[];
    /** Fitness and personal goals; they travel with the `savings` (goals) category. */
    goals?: Goal[];
    household?: { periods: ExpensePeriod[]; expenses: Expense[] };
    notes?: NoteItem[];
  };
}

export type ShareCounts = Record<ShareCategory, number>;

const emptyCounts = (): ShareCounts => ({ calendar: 0, todos: 0, savings: 0, household: 0, notes: 0 });

const isCalendar = (t: TodoItem) => !!t.isAppointment;
const isTask = (t: TodoItem) => !t.isAppointment && !t.archivedAt;

/** How many items each category holds in `data` (shown next to the picker checkboxes). */
export function shareableCounts(data: Partial<AppData> | null | undefined): ShareCounts {
  const todos = data?.todos ?? [];
  return {
    calendar: todos.filter(isCalendar).length + (data?.events ?? []).length,
    todos: todos.filter(isTask).length,
    savings: (data?.savingsGoals ?? []).length + (data?.goals ?? []).length,
    household: (data?.expenses ?? []).length,
    notes: (data?.notes ?? []).length,
  };
}

/** Local alert ids belong to this device, so they never travel. */
const omit = <T extends object>(o: T, ...keys: (keyof T)[]): T => {
  const copy = { ...o };
  keys.forEach((k) => { delete copy[k]; });
  return copy;
};
/** An incoming item never keeps a sender tag of its own; the merge sets it from the bundle. */
const withoutTag = <T extends object>(x: T): T => { const c = { ...x } as Record<string, unknown>; delete c.importedFrom; return c as T; };
const portableTodo =(t: TodoItem): TodoItem => omit(t, 'notificationIds', 'importedFrom');

/** The bundle for the chosen categories. Empty categories are left out. */
export function buildShareBundle(data: AppData, selected: ShareCategory[], from: string, now: Date = new Date()): ShareBundle {
  const items: ShareBundle['items'] = {};
  const todos = data.todos ?? [];
  if (selected.includes('calendar')) {
    items.calendar = todos.filter(isCalendar).map(portableTodo);
    const events = (data.events ?? []).map((e) => omit({ ...e, remindDays: [...(e.remindDays ?? [])] }, 'importedFrom'));
    if (events.length > 0) items.events = events;
  }
  if (selected.includes('todos')) items.todos = todos.filter(isTask).map(portableTodo);
  if (selected.includes('savings')) {
    items.savings = (data.savingsGoals ?? []).map((g) => ({ ...g }));
    if ((data.goals ?? []).length > 0) items.goals = (data.goals ?? []).map((g) => ({ ...g }));
  }
  if (selected.includes('household')) items.household = { periods: (data.expensePeriods ?? []).map((p) => ({ ...p })), expenses: (data.expenses ?? []).map((e) => omit({ ...e, amounts: { ...e.amounts } }, 'funding')) };
  if (selected.includes('notes')) items.notes = (data.notes ?? []).map((n) => ({ ...n }));
  return { kind: SHARE_KIND, v: SHARE_VERSION, from: from.trim(), createdAt: now.toISOString(), items };
}

const list = <T>(v: unknown, ok: (o: Record<string, unknown>) => boolean, clean: (o: Record<string, unknown>) => T): T[] =>
  (Array.isArray(v) ? v.slice(0, 5000).filter((o): o is Record<string, unknown> => isObj(o) && ok(o)).map(clean) : []);
const MAX_FROM = 60;

const cleanExpense = (o: Record<string, unknown>): Expense => {
  const amounts: Record<string, number> = {};
  for (const [k, n] of Object.entries(o.amounts as Record<string, unknown>)) {
    if (k !== '__proto__' && Number.isFinite(n)) amounts[k] = n as number;
  }
  const planHistory = sanitizePlanHistory(o.planHistory);
  return {
    name: text(o.name, 500), amounts, ...(planHistory ? { planHistory } : {}), source: o.source === 'foodCard' || o.source === 'both' ? o.source : 'salary',
    ...(typeof o.groupId === 'string' ? { groupId: text(o.groupId, 100) } : {}),
  };
};

/** True when a parsed JSON value is a family share rather than a full backup. */
export function isShareBundle(value: unknown): boolean {
  return isObj(value) && value.kind === SHARE_KIND;
}

const validEvent = (o: Record<string, unknown>) => typeof o.title === 'string' && isDayKey(o.date);

/** Validates a parsed share file and drops malformed items. Returns null for a newer version or a wrong shape. */
export function parseShareBundle(value: unknown): ShareBundle | null {
  if (!isShareBundle(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.v !== SHARE_VERSION || !isObj(v.items)) return null;
  const raw = v.items;
  const items: ShareBundle['items'] = {};
  const hasName = (o: Record<string, unknown>) => typeof o.name === 'string';
  const hasTitle = (o: Record<string, unknown>) => typeof o.title === 'string';
  if ('calendar' in raw) items.calendar = list(raw.calendar, hasName, (o) => ({ ...cleanTodo(o), isAppointment: true }));
  if ('events' in raw) items.events = list(raw.events, validEvent, cleanEvent);
  if ('todos' in raw) items.todos = list(raw.todos, hasName, (o) => ({ ...cleanTodo(o), isAppointment: false }));
  if ('savings' in raw) items.savings = list(raw.savings, (o) => hasTitle(o) && Number.isFinite(Number(o.targetAmount)), cleanSavingsGoal);
  if ('goals' in raw) items.goals = list(raw.goals, (o) => hasTitle(o) && (o.area === 'fitness' || o.area === 'personal'), cleanGoal);
  if ('notes' in raw) items.notes = list(raw.notes, hasTitle, cleanNote);
  if (isObj(raw.household)) {
    items.household = {
      periods: list(raw.household.periods, (o) => typeof o.id === 'string', (o): ExpensePeriod => ({ id: text(o.id, 100), name: text(o.name, 200) })),
      expenses: list(raw.household.expenses, (o) => hasName(o) && isObj(o.amounts), cleanExpense),
    };
  }
  // Incoming items never carry a sender tag of their own; it is set from the (capped) `from` on merge.
  const strip = <T extends object>(xs: T[] | undefined): T[] | undefined => xs?.map(withoutTag);
  items.calendar = strip(items.calendar); items.events = strip(items.events); items.todos = strip(items.todos);
  items.savings = strip(items.savings); items.goals = strip(items.goals); items.notes = strip(items.notes);
  (Object.keys(items) as (keyof typeof items)[]).forEach((k) => { if (items[k] === undefined) delete items[k]; });
  return {
    kind: SHARE_KIND, v: SHARE_VERSION, from: typeof v.from === 'string' ? v.from.trim().slice(0, MAX_FROM) : '',
    createdAt: typeof v.createdAt === 'string' ? v.createdAt.slice(0, 40) : '', items,
  };
}

/** Item counts of a received bundle, for the import preview. */
export function bundleCounts(bundle: ShareBundle): ShareCounts {
  const c = emptyCounts();
  c.calendar = (bundle.items.calendar?.length ?? 0) + (bundle.items.events?.length ?? 0);
  c.todos = bundle.items.todos?.length ?? 0;
  c.savings = (bundle.items.savings?.length ?? 0) + (bundle.items.goals?.length ?? 0);
  c.household = bundle.items.household?.expenses.length ?? 0;
  c.notes = bundle.items.notes?.length ?? 0;
  return c;
}

export const totalCount = (c: ShareCounts): number => SHARE_CATEGORIES.reduce((n, k) => n + c[k], 0);

export interface MergeResult {
  /** Only the collections that gained items; pass to `updateData`. */
  patch: Partial<AppData>;
  added: ShareCounts;
}

/**
 * Adds the bundle's items to `data` as new items. Existing items are never changed or removed: every merged item
 * gets a fresh id and the sender's name in `importedFrom`. Savings goals start with no progress, household
 * expenses keep their per-period amounts by position, and a name that already exists is suffixed with the sender.
 */
export function mergeShareBundle(data: AppData, bundle: ShareBundle, makeId: () => string = newId): MergeResult {
  const from = bundle.from;
  const tag = from ? { importedFrom: from } : {};
  const added = emptyCounts();
  const patch: Partial<AppData> = {};

  // Old goal id -> new id (filled as goals are merged) so shared to-dos can keep their goal link.
  const goalIds = new Map<string, string>();
  const todoIds = new Map<string, string>();

  const eventIds = new Map<string, string>();
  const incomingEvents = (bundle.items.events ?? []).map((e): CalendarEvent => {
    const id = makeId();
    eventIds.set(e.id, id);
    return { ...omit(e, 'importedFrom'), id, ...tag };
  });
  if (incomingEvents.length > 0) patch.events = [...(data.events ?? []), ...incomingEvents];

  // A shared to-do keeps its link to a shared event; the link is dropped when the event did not come along.
  const relink = (t: TodoItem): TodoItem => {
    const { eventId, goalId, ...rest } = t;
    void goalId; // re-linked below once the goals have their new ids
    const mapped = eventId ? eventIds.get(eventId) : undefined;
    return mapped ? { ...rest, eventId: mapped } : rest;
  };
  const incomingTodos = [...(bundle.items.calendar ?? []), ...(bundle.items.todos ?? [])].map((t): TodoItem => {
    const id = makeId();
    todoIds.set(t.id, id);
    return { ...relink(omit(t, 'notificationIds', 'archivedAt', 'importedFrom')), id, ...tag, ...(t.goalId ? { goalId: t.goalId } : {}) };
  });
  if (incomingTodos.length > 0) {
    patch.todos = [...(data.todos ?? []), ...incomingTodos];
    added.calendar = incomingTodos.filter((t) => t.isAppointment).length;
    added.todos = incomingTodos.length - added.calendar;
  }
  added.calendar += incomingEvents.length;

  const newGoalId = (old: string) => { const id = makeId(); goalIds.set(old, id); return id; };
  const freshGoal = <G extends SavingsGoal | Goal>(g: G): G => ({
    ...withoutTag(g), id: newGoalId(g.id), isAchieved: false, reviews: [], droppedAt: undefined, habitLog: [], currentValue: undefined,
    steps: (g.steps ?? []).map((s): PlanStep => ({ ...s, done: false, todoId: s.todoId ? todoIds.get(s.todoId) : undefined })), ...tag,
  });
  const goals = bundle.items.savings ?? [];
  if (goals.length > 0) {
    const existing = data.savingsGoals ?? [];
    let priority = existing.reduce((m, g) => Math.max(m, Number(g.priority) || 0), 0);
    const incoming = goals.map((g): SavingsGoal => ({
      ...freshGoal(g), priority: ++priority, amountSavedSoFar: 0, remainingAmount: Number(g.targetAmount) || 0,
      monthlyPlan: Array.isArray(g.monthlyPlan) ? g.monthlyPlan : [], actualPlan: [],
    }));
    patch.savingsGoals = [...existing, ...incoming];
    added.savings = incoming.length;
  }

  const shared = bundle.items.goals ?? [];
  if (shared.length > 0) {
    const incoming = shared.map((g): Goal => freshGoal(g));
    patch.goals = [...(data.goals ?? []), ...incoming];
    added.savings += incoming.length;
  }

  // A shared to-do keeps its link to a goal that came along; otherwise the link is dropped.
  if (incomingTodos.length > 0 && patch.todos) {
    const own = (data.todos ?? []).length;
    patch.todos = patch.todos.map((t, i) => {
      if (i < own || !t.goalId) return t;
      const { goalId, ...rest } = t;
      const next = goalIds.get(goalId);
      return next ? { ...rest, goalId: next } : rest;
    });
  }

  const household = bundle.items.household;
  if (household && household.expenses.length > 0) {
    const mine = data.expensePeriods ?? [];
    const periodMap = new Map<string, string>();
    household.periods.forEach((p, i) => { if (mine[i]) periodMap.set(p.id, mine[i].id); });
    const existing = data.expenses ?? [];
    const taken = new Set(existing.map((e) => e.name.trim().toLowerCase()));
    const incoming = household.expenses.map((e): Expense => {
      const amounts: Record<string, number> = {};
      for (const [pid, value] of Object.entries(e.amounts)) {
        const target = periodMap.get(pid);
        if (target !== undefined && Number.isFinite(Number(value))) amounts[target] = Number(value);
      }
      let name = e.name;
      if (taken.has(name.trim().toLowerCase())) name = from ? `${e.name} (${from})` : `${e.name} (2)`;
      taken.add(name.trim().toLowerCase());
      return { ...omit(e, 'groupId', 'importedFrom'), name, amounts, ...tag };
    });
    patch.expenses = [...existing, ...incoming];
    added.household = incoming.length;
  }

  const notes = bundle.items.notes ?? [];
  if (notes.length > 0) {
    const incoming = notes.map((n): NoteItem => ({ ...omit(n, 'importedFrom'), id: makeId(), isPinned: false, ...tag }));
    patch.notes = [...(data.notes ?? []), ...incoming];
    added.notes = incoming.length;
  }

  return { patch, added };
}
