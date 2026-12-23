import dayjs, { type Dayjs } from 'dayjs';
import type { AppData, Expense, SavingsGoal } from '../types';
import { incomeTotalForMonth, valueForMonth } from './planHistory';
import { projectGoal } from './goalAchievement';

/** One month of a goal: what was planned and what was actually saved. `month` is the stored ISO string. */
export interface GoalMonthRow { month: string; planned: number; actual: number }
export type MonthStatus = 'done' | 'partial' | 'pending';

type PlanFields = Pick<SavingsGoal, 'monthlyPlan' | 'actualPlan'>;

/** Union of every planned/actual month of a goal (exact stored strings), oldest first. */
export function goalMonthRows(goal: PlanFields): GoalMonthRow[] {
  const months = new Set<string>();
  (goal.monthlyPlan || []).forEach((m) => months.add(m.month));
  (goal.actualPlan || []).forEach((m) => months.add(m.month));
  return Array.from(months).sort().map((month) => ({
    month,
    planned: (goal.monthlyPlan || []).find((m) => m.month === month)?.amount || 0,
    actual: (goal.actualPlan || []).find((m) => m.month === month)?.amount || 0,
  }));
}

export function monthStatus(row: Pick<GoalMonthRow, 'planned' | 'actual'>): MonthStatus {
  if (row.actual >= row.planned && row.planned > 0) return 'done';
  if (row.actual > 0) return 'partial';
  return 'pending';
}

export function setGoalPlanned<T extends SavingsGoal>(goal: T, month: string, amount: number): T {
  const existing = (goal.monthlyPlan || []).find((m) => m.month === month);
  return {
    ...goal,
    monthlyPlan: existing
      ? goal.monthlyPlan.map((m) => (m.month === month ? { ...m, amount } : m))
      : [...(goal.monthlyPlan || []), { month, amount }],
  };
}

/** Records an actual amount; the saved total, remaining and achieved flag follow from all actuals. */
export function setGoalActual<T extends SavingsGoal>(goal: T, month: string, amount: number): T {
  const existing = (goal.actualPlan || []).find((m) => m.month === month);
  const actualPlan = existing
    ? goal.actualPlan.map((m) => (m.month === month ? { ...m, amount } : m))
    : [...(goal.actualPlan || []), { month, amount }];
  const totalActual = actualPlan.reduce((sum, m) => sum + m.amount, 0);
  return {
    ...goal,
    actualPlan,
    amountSavedSoFar: totalActual,
    remainingAmount: Math.max(0, goal.targetAmount - totalActual),
    isAchieved: totalActual >= goal.targetAmount,
  };
}

export function renameGoalMonth<T extends SavingsGoal>(goal: T, oldMonth: string, newMonth: string): T {
  return {
    ...goal,
    monthlyPlan: (goal.monthlyPlan || []).map((m) => (m.month === oldMonth ? { ...m, month: newMonth } : m)),
    actualPlan: (goal.actualPlan || []).map((m) => (m.month === oldMonth ? { ...m, month: newMonth } : m)),
  };
}

/** Adds (or overwrites, matching on YYYY-MM) a planned amount for a month. */
export function addGoalPlanMonth<T extends SavingsGoal>(goal: T, monthIso: string, amount: number): T {
  const ym = dayjs(monthIso).format('YYYY-MM');
  const existing = (goal.monthlyPlan || []).find((m) => dayjs(m.month).format('YYYY-MM') === ym);
  if (existing) {
    return { ...goal, monthlyPlan: goal.monthlyPlan.map((m) => (dayjs(m.month).format('YYYY-MM') === ym ? { ...m, amount } : m)) };
  }
  return { ...goal, monthlyPlan: [...(goal.monthlyPlan || []), { month: monthIso, amount }] };
}

export function removeGoalMonth<T extends SavingsGoal>(goal: T, month: string): T {
  return {
    ...goal,
    monthlyPlan: (goal.monthlyPlan || []).filter((m) => m.month !== month),
    actualPlan: (goal.actualPlan || []).filter((m) => m.month !== month),
  };
}

type CapacityData = Pick<AppData, 'income' | 'expenses' | 'actualExpenses' | 'activePeriodId' | 'expensePeriods' | 'savingsGoals'>;

/** Income of a plan month (`YYYY-MM`): effective-dated salary and benefits; without a month, the stored originals. */
const incomeTotal = (data: Partial<CapacityData>, ym?: string) => incomeTotalForMonth(data.income || [], ym);

/** Planned amount of one expense in the active period for a plan month (effective-dated); without a month, the stored original. */
const plannedIn = (e: Expense, period: string, ym?: string) => valueForMonth((e.amounts || {})[period] || 0, e.planHistory, ym);

const activePeriodOf = (data: Partial<CapacityData>) =>
  data.activePeriodId || (data.expensePeriods?.[data.expensePeriods.length - 1]?.id) || 'period2';

/** Income minus planned expenses of a plan month (`YYYY-MM`, optional). Never negative. */
export function monthlySavingsCapacity(data: Partial<CapacityData>, ym?: string): number {
  const period = activePeriodOf(data);
  const planned = (data.expenses || []).reduce((s, e) => s + plannedIn(e, period, ym), 0);
  return Math.max(0, incomeTotal(data, ym) - planned);
}

export interface MonthSavings {
  planned: number;
  actual: number;
  /** Capacity after the month's expenses: actual spend when any is entered, planned spend otherwise. */
  leftForSavings: number;
  achievable: boolean;
  difference: number;
  planAchieved: boolean;
}

/** Planned vs actual savings of one month against what the month's expenses leave over. */
export function monthSavings(data: Partial<CapacityData>, month: Dayjs): MonthSavings {
  const goals = (data.savingsGoals || []).filter((g) => !g.droppedAt);
  const ym = month.format('YYYY-MM');
  const sumFor = (pick: (g: SavingsGoal) => { month: string; amount: number }[] | undefined) =>
    goals.reduce((sum, g) => sum + ((pick(g) || []).find((m) => dayjs(m.month).format('YYYY-MM') === ym)?.amount || 0), 0);
  const planned = sumFor((g) => g.monthlyPlan);
  const actual = sumFor((g) => g.actualPlan);

  const period = activePeriodOf(data);
  const monthKey = month.format('MMMM YYYY');
  const plannedByName: Record<string, number> = {};
  (data.expenses || []).forEach((e) => { plannedByName[e.name] = (plannedByName[e.name] || 0) + plannedIn(e, period, ym); });

  const rows = Object.entries(plannedByName).map(([name, p]) => ({
    planned: Math.round(p * 100) / 100,
    actual: (data.actualExpenses || []).find((a) => a.name === name && a.month === monthKey)?.actual ?? null,
  }));
  const filled = rows.filter((r) => r.actual !== null);
  const effectiveSpent = filled.length > 0 ? filled.reduce((s, r) => s + (r.actual || 0), 0) : rows.reduce((s, r) => s + r.planned, 0);
  const leftForSavings = Math.max(0, incomeTotal(data, ym) - effectiveSpent);

  return {
    planned,
    actual,
    leftForSavings,
    achievable: planned <= leftForSavings,
    difference: planned - actual,
    planAchieved: actual >= planned && planned > 0,
  };
}

export type GoalOutlook =
  | { kind: 'achieved' }
  | { kind: 'by'; month: string; amount: number }
  | { kind: 'noPlan' }
  | { kind: 'short'; shortfall: number };

/** Where a goal stands: already achieved, reaches the target in a month, has no plan, or the plan falls short. */
export function goalOutlook(goal: SavingsGoal): GoalOutlook {
  if (goal.isAchieved) return { kind: 'achieved' };
  const p = projectGoal(goal);
  if (p.achievementMonth) return { kind: 'by', month: p.achievementMonth, amount: p.achievementAmount };
  if (!p.hasPlan) return { kind: 'noPlan' };
  return { kind: 'short', shortfall: p.shortfall };
}

// ---------------------------------------------------------------------------
// Savings Goals page v10: month-first helpers (design-spec-v5 section 16.9).
// Plan months are compared as YYYY-MM; `today` is always a parameter.
// ---------------------------------------------------------------------------

export type PlanRelation = 'past' | 'current' | 'future';
export type PlanStatusKind = 'none' | 'planned' | 'onPlan' | 'ahead' | 'behind' | 'toGo' | 'completed';
/** `diff` = actual - planned rounded to cents; negative = behind. */
export interface PlanStatus { kind: PlanStatusKind; diff: number }

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const ymOfIso = (iso: string) => dayjs(iso).format('YYYY-MM');

export function relationOf(ym: string, today: Date): PlanRelation {
  const cur = dayjs(today).format('YYYY-MM');
  if (ym < cur) return 'past';
  return ym === cur ? 'current' : 'future';
}

/** 'YYYY-MM' arithmetic (n may be negative). */
export function addMonthsYm(ym: string, n: number): string {
  return dayjs(`${ym}-01`).add(n, 'month').format('YYYY-MM');
}

const monthIsoOf = (ym: string) => dayjs(`${ym}-01`).startOf('month').toISOString();

export function planStatus(planned: number, actual: number, relation: PlanRelation, goalAchieved = false): PlanStatus {
  const diff = cents(actual - planned);
  if (planned <= 0 && actual <= 0) return { kind: 'none', diff: 0 };
  if (goalAchieved && diff < 0) return { kind: 'completed', diff };
  if (relation === 'future' && actual <= 0) return { kind: 'planned', diff };
  if (diff > 0) return { kind: 'ahead', diff };
  if (diff === 0) return { kind: 'onPlan', diff };
  if (relation === 'future') return { kind: 'planned', diff };
  return { kind: relation === 'current' ? 'toGo' : 'behind', diff };
}

export interface MonthCell {
  ym: string;
  /** Stored-format month start, used when writing. */
  iso: string;
  relation: PlanRelation;
  planned: number; actual: number; diff: number;
  fill: number;
  overflow: boolean;
  goalCount: number;
  status: PlanStatus;
  showYear: boolean;
}
export interface GridOpts { before?: number; after?: number; shift?: number; toBase?: (amount: number, currency: string) => number }

const entryFor = (rows: { month: string; amount: number }[] | undefined, ym: string) =>
  (rows || []).filter((r) => ymOfIso(r.month) === ym).reduce((s, r) => s + r.amount, 0);
const hasEntry = (rows: { month: string; amount: number }[] | undefined, ym: string) =>
  (rows || []).some((r) => ymOfIso(r.month) === ym && r.amount > 0);

function makeCell(ym: string, today: Date, planned: number, actual: number, goalCount: number, first: boolean, goalAchieved = false): MonthCell {
  const relation = relationOf(ym, today);
  const p = cents(planned);
  const a = cents(actual);
  return {
    ym, iso: monthIsoOf(ym), relation, planned: p, actual: a, diff: cents(a - p),
    fill: p > 0 ? Math.min(1, a / p) : 0,
    overflow: a > p,
    goalCount,
    status: planStatus(p, a, relation, goalAchieved),
    showYear: first || ym.endsWith('-01'),
  };
}

/** Default before 3, after 12 (16 cells), shift in months. Achieved goals' FUTURE planned months are excluded from totals. */
export function buildMonthPlanGrid(goals: SavingsGoal[], today: Date, opts: GridOpts = {}): MonthCell[] {
  const { before = 3, after = 12, shift = 0, toBase = (n: number) => n } = opts;
  const cur = dayjs(today).format('YYYY-MM');
  const start = addMonthsYm(cur, shift - before);
  return Array.from({ length: before + after + 1 }, (_, i) => {
    const ym = addMonthsYm(start, i);
    const future = ym > cur;
    let planned = 0; let actual = 0; let count = 0;
    goals.forEach((g) => {
      const skipPlan = future && g.isAchieved;
      const pl = skipPlan ? 0 : entryFor(g.monthlyPlan, ym);
      const ac = entryFor(g.actualPlan, ym);
      planned += toBase(pl, g.currency);
      actual += toBase(ac, g.currency);
      if ((!skipPlan && hasEntry(g.monthlyPlan, ym)) || hasEntry(g.actualPlan, ym)) count += 1;
    });
    return makeCell(ym, today, planned, actual, count, i === 0);
  });
}

export interface GoalMonthLine {
  goalId: string; title: string; currency: string; priority: number;
  planned: number; actual: number; remaining: number; status: PlanStatus; achieved: boolean;
}

/** One row per goal for one month, sorted by priority; amounts in the goal's own currency. */
export function monthGoalLines(goals: SavingsGoal[], ym: string, today: Date): GoalMonthLine[] {
  const relation = relationOf(ym, today);
  return [...goals].sort((a, b) => a.priority - b.priority).map((g) => {
    const planned = cents(entryFor(g.monthlyPlan, ym));
    const actual = cents(entryFor(g.actualPlan, ym));
    return {
      goalId: g.id, title: g.title, currency: g.currency, priority: g.priority,
      planned, actual, remaining: cents(Math.max(0, planned - actual)),
      status: planStatus(planned, actual, relation, g.isAchieved), achieved: g.isAchieved,
    };
  });
}

const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
/** Upper bound on the cells for one goal, so a hostile far-future month cannot hang the page. */
const MAX_GOAL_CELLS = 600;

/** Cells for one goal: from min(first entry, current - 3) to max(last planned, start + 5). Empty when the goal has no entries. */
export function goalMonthCells(goal: SavingsGoal, today: Date): MonthCell[] {
  const validYms = (rows: unknown) => (Array.isArray(rows) ? rows : [])
    .map((r) => (r && typeof r.month === 'string' ? ymOfIso(r.month) : ''))
    .filter((ym) => YM_RE.test(ym)).sort();
  const yms = [...validYms(goal.monthlyPlan), ...validYms(goal.actualPlan)].sort();
  if (yms.length === 0) return [];
  const cur = dayjs(today).format('YYYY-MM');
  const startCandidate = addMonthsYm(cur, -3);
  const start = yms[0] < startCandidate ? yms[0] : startCandidate;
  const lastPlanned = validYms(goal.monthlyPlan).pop() ?? start;
  const minEnd = addMonthsYm(start, 5);
  const end = lastPlanned > minEnd ? lastPlanned : minEnd;
  const cells: MonthCell[] = [];
  for (let ym = start, i = 0; ym <= end && i < MAX_GOAL_CELLS; ym = addMonthsYm(ym, 1), i += 1) {
    const planned = entryFor(goal.monthlyPlan, ym);
    const actual = entryFor(goal.actualPlan, ym);
    cells.push(makeCell(ym, today, planned, actual, hasEntry(goal.monthlyPlan, ym) || hasEntry(goal.actualPlan, ym) ? 1 : 0, i === 0, goal.isAchieved));
  }
  return cells;
}

export interface SavingsHeroModel { current: MonthCell; next: MonthCell; totalSaved: number; totalTarget: number; hasPlan: boolean }

export function savingsHeroModel(goals: SavingsGoal[], today: Date, toBase: GridOpts['toBase'] = (n) => n): SavingsHeroModel {
  const [current, next] = buildMonthPlanGrid(goals, today, { before: 0, after: 1, toBase });
  return {
    current, next,
    totalSaved: cents(goals.reduce((s, g) => s + toBase(g.amountSavedSoFar, g.currency), 0)),
    totalTarget: cents(goals.reduce((s, g) => s + toBase(g.targetAmount, g.currency), 0)),
    hasPlan: goals.some((g) => (g.monthlyPlan || []).length > 0),
  };
}

const storedMonth = (rows: { month: string; amount: number }[] | undefined, ym: string) =>
  (rows || []).find((r) => ymOfIso(r.month) === ym)?.month;

/** Like setGoalPlanned but matches the stored month by YYYY-MM; adds the entry when absent. */
export function setGoalPlannedYm<T extends SavingsGoal>(goal: T, ym: string, amount: number): T {
  return setGoalPlanned(goal, storedMonth(goal.monthlyPlan, ym) ?? monthIsoOf(ym), amount);
}
/** Like setGoalActual but matches the stored month by YYYY-MM; adds the entry when absent. */
export function setGoalActualYm<T extends SavingsGoal>(goal: T, ym: string, amount: number): T {
  return setGoalActual(goal, storedMonth(goal.actualPlan, ym) ?? monthIsoOf(ym), amount);
}

/** Additive quick entry: new actual = existing actual of that month + amount. Immutable. */
export function applyQuickSave(goals: SavingsGoal[], ym: string, entries: { goalId: string; amount: number }[]): SavingsGoal[] {
  return goals.map((g) => {
    const amount = entries.filter((e) => e.goalId === g.id).reduce((s, e) => s + e.amount, 0);
    if (!(amount > 0)) return g;
    return setGoalActualYm(g, ym, cents(entryFor(g.actualPlan, ym) + amount));
  });
}

/** Split `remaining` over `months` from `startYm`, cents rounded; the last month takes the remainder. */
export function evenPlan(remaining: number, startYm: string, months: number): { ym: string; amount: number }[] {
  const n = Math.floor(months);
  if (n <= 0 || !(remaining > 0)) return [];
  const total = Math.round(remaining * 100);
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => ({
    ym: addMonthsYm(startYm, i),
    amount: (i === n - 1 ? total - each * (n - 1) : each) / 100,
  }));
}

/** Compact tile number (1.2K). Presentation only. */
export const compactAmount = (n: number, locale?: string): string =>
  new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
