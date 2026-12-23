import dayjs from 'dayjs';
import type { ActualExpense, Expense } from '../types';
import { baseExpenseAmount, expenseAmountForMonth, isoFromMonthKey } from './planHistory';

/**
 * Planned amount of an expense: 'default' period, else the first stored period. With `month` (`"YYYY-MM"`) the
 * effective-dated `planHistory` is applied; without it this is the stored original amount.
 */
export const getExpenseAmount = (e: Expense, month?: string): number =>
  month === undefined ? baseExpenseAmount(e) : expenseAmountForMonth(e, month);

/** Planned amount per expense name; with `month` (`"YYYY-MM"`) each expense is resolved for that month. */
export function buildPlannedMap(expenses: Expense[], month?: string): Record<string, number> {
  const map: Record<string, number> = {};
  expenses.forEach((e) => { map[e.name] = (map[e.name] || 0) + getExpenseAmount(e, month); });
  return map;
}

export interface MonthRow {
  name: string;
  planned: number;
  actual: number | null;
  month: string;
  /** "Paid as planned" is ticked for this month: `actual` is the current plan. */
  covered?: boolean;
}

/** One row per planned expense name for `monthKey` ("MMMM YYYY"). */
export function buildMonthRows(
  expenses: Expense[],
  actuals: ActualExpense[],
  monthKey: string,
): MonthRow[] {
  const planned = buildPlannedMap(expenses, isoFromMonthKey(monthKey));
  return Object.entries(planned).map(([name, p]) => {
    const plan = Math.round(p * 100) / 100;
    const entry = actuals.find((a) => a.name === name && a.month === monthKey);
    const covered = entry?.coveredAsPlanned === true;
    return {
      name,
      planned: plan,
      actual: covered ? plan : entry?.actual ?? null,
      month: monthKey,
      ...(covered ? { covered: true } : {}),
    };
  });
}

export interface MonthSummary {
  planned: number;
  /** Sum of the entered actuals (0 when none entered). */
  actual: number;
  hasActuals: boolean;
  /** actual - planned of the entered rows' totals; null when nothing is entered. */
  diff: number | null;
  /** Actual total when any actual exists, else the planned total. */
  effectiveSpent: number;
}

export function summarize(rows: MonthRow[]): MonthSummary {
  const planned = rows.reduce((s, r) => s + r.planned, 0);
  const filled = rows.filter((r) => r.actual !== null);
  const actual = filled.reduce((s, r) => s + (r.actual || 0), 0);
  const hasActuals = filled.length > 0;
  return {
    planned,
    actual,
    hasActuals,
    diff: hasActuals ? actual - planned : null,
    effectiveSpent: hasActuals ? actual : planned,
  };
}

const overBy = (r: MonthRow) => (r.actual !== null ? Math.max(0, r.actual - r.planned) : 0);

/** Biggest overspend first; ties by larger plan, then name. */
export function sortByOverspend(rows: MonthRow[]): MonthRow[] {
  return [...rows].sort((a, b) => overBy(b) - overBy(a) || b.planned - a.planned || a.name.localeCompare(b.name));
}

/** Sets (or inserts) the actual for `name` in `monthKey`. Returns a new array. */
export function upsertActual(
  actuals: ActualExpense[],
  name: string,
  monthKey: string,
  value: number | null,
  planned: number,
): ActualExpense[] {
  const updated = [...actuals];
  const idx = updated.findIndex((a) => a.name === name && a.month === monthKey);
  if (idx >= 0) {
    const { coveredAsPlanned: _covered, ...rest } = updated[idx];
    updated[idx] = { ...rest, actual: value };
  } else updated.push({ name, planned: Math.round(planned * 100) / 100, actual: value, month: monthKey });
  return updated;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Ticks or unticks "Paid as planned" for one expense in `monthKey`. Ticked: the actual is the plan and follows later plan
 * changes (see `syncCovered`). Unticked: back to not entered. Returns a new array.
 */
export function setCovered(actuals: ActualExpense[], name: string, monthKey: string, covered: boolean, planned: number): ActualExpense[] {
  const idx = actuals.findIndex((a) => a.name === name && a.month === monthKey);
  if (covered) {
    const entry: ActualExpense = { name, planned: round2(planned), actual: round2(planned), month: monthKey, coveredAsPlanned: true };
    if (idx < 0) return [...actuals, entry];
    return actuals.map((a, i) => (i === idx ? { ...a, ...entry } : a));
  }
  if (idx < 0 || !actuals[idx].coveredAsPlanned) return actuals;
  return upsertActual(actuals, name, monthKey, null, planned);
}

/**
 * Group-level tick: covers every row that is not entered or already covered; a row with its own deviating actual is
 * left alone. Unticking clears only rows that are covered. Returns a new array.
 */
export function setGroupCovered(actuals: ActualExpense[], rows: MonthRow[], monthKey: string, covered: boolean): ActualExpense[] {
  let next = actuals;
  for (const r of rows) {
    const manual = r.actual !== null && !r.covered && r.actual !== r.planned;
    if (covered && manual) continue;
    next = setCovered(next, r.name, monthKey, covered, r.planned);
  }
  return next;
}

/** After a plan change: every covered entry takes the plan as its actual. Pass a function (month key to plan map) so each month uses its own plan and past months keep theirs. Unchanged entries keep their identity. */
export function syncCovered(actuals: ActualExpense[], plannedByName: Record<string, number> | ((monthKey: string) => Record<string, number>)): ActualExpense[] {
  const cache = new Map<string, Record<string, number>>();
  const planFor = (monthKey: string): Record<string, number> => {
    if (typeof plannedByName !== 'function') return plannedByName;
    if (!cache.has(monthKey)) cache.set(monthKey, plannedByName(monthKey));
    return cache.get(monthKey) as Record<string, number>;
  };
  return actuals.map((a) => {
    if (!a.coveredAsPlanned) return a;
    const plan = round2(planFor(a.month)[a.name] ?? 0);
    return a.actual === plan && a.planned === plan ? a : { ...a, planned: plan, actual: plan };
  });
}

/** Check state of a group's "Paid as planned" tick. */
export function coveredState(rows: MonthRow[]): 'all' | 'some' | 'none' {
  const n = rows.filter((r) => r.covered).length;
  return rows.length > 0 && n === rows.length ? 'all' : n > 0 ? 'some' : 'none';
}

/** Drops every stored actual (all months) of the named expense, matching the name exactly. */
export const removeExpenseActuals = (actuals: ActualExpense[], name: string): ActualExpense[] =>
  actuals.filter((a) => a.name !== name);

// ---------------------------------------------------------------- month navigation and the 12-month strip
// `today` is always a parameter: nothing below reads the clock.

/** Actual-expense month key, `"MMMM YYYY"` (English), e.g. `December 2026`. Never `toLocaleString`. */
export const monthKeyOf = (d: Date): string => dayjs(d).format('MMMM YYYY');

/** Plan month key, `"YYYY-MM"`. */
export const isoMonthOf = (d: Date): string => dayjs(d).format('YYYY-MM');

/** Months since year 0 (year * 12 + month); differences between two values are whole months. */
export const monthIndexOf = (d: Date): number => d.getFullYear() * 12 + d.getMonth();

/** First day of the month `delta` months away (rolls over years, never skips a month at the 31st). */
export const shiftMonth = (d: Date, delta: number): Date => new Date(d.getFullYear(), d.getMonth() + delta, 1);

/**
 * `count` ascending first-of-month dates. Normally ends at today's month. A selected month before the start
 * re-anchors the window so it is inside (ending at min(selected + count - 1, today's month)); a selected month
 * after today (at most `maxAhead` months) ends the window at the selected month.
 */
export function monthWindow(today: Date, selected: Date, count = 12, maxAhead = 12): Date[] {
  const todayIdx = monthIndexOf(today);
  const selIdx = monthIndexOf(selected);
  let endIdx = todayIdx;
  if (selIdx > todayIdx) endIdx = Math.min(selIdx, todayIdx + maxAhead);
  else if (selIdx < todayIdx - (count - 1)) endIdx = Math.min(selIdx + count - 1, todayIdx);
  const end = shiftMonth(today, endIdx - todayIdx);
  return Array.from({ length: count }, (_, i) => shiftMonth(end, i - (count - 1)));
}

export interface MonthPoint {
  /** `"MMMM YYYY"` */
  key: string;
  /** `"YYYY-MM"` */
  iso: string;
  date: Date;
  planned: number;
  actual: number | null;
  /** Actual total when any actual is entered, else the planned total. */
  spent: number;
  /** actual - planned; null when nothing is entered. */
  diff: number | null;
  hasActuals: boolean;
  isFuture: boolean;
}

/** One point per month, from the same `buildMonthRows` + `summarize` the page lists use. */
export function buildMonthSeries(
  expenses: Expense[],
  actuals: ActualExpense[],
  months: Date[],
  today: Date,
): MonthPoint[] {
  const todayIdx = monthIndexOf(today);
  return months.map((date) => {
    const key = monthKeyOf(date);
    const s = summarize(buildMonthRows(expenses, actuals, key));
    return {
      key,
      iso: isoMonthOf(date),
      date,
      planned: s.planned,
      actual: s.hasActuals ? s.actual : null,
      spent: s.effectiveSpent,
      diff: s.diff,
      hasActuals: s.hasActuals,
      isFuture: monthIndexOf(date) > todayIdx,
    };
  });
}

/** Common scale of the strip: the largest of income and every month's spent and planned (never below 1). */
export function stripScale(points: MonthPoint[], income: number): number {
  return Math.max(1, income, ...points.map((p) => p.spent), ...points.map((p) => p.planned));
}

/** Spent and planned as 0..1 shares of `scale`. */
export function barFractions(p: MonthPoint, scale: number): { spent: number; planned: number } {
  const f = (n: number) => (scale > 0 ? Math.min(1, Math.max(0, n / scale)) : 0);
  return { spent: f(p.spent), planned: f(p.planned) };
}

/** `actual` when actuals exist, else `future` for months after today, else `plannedOnly`. */
export function monthPlannedLabel(p: MonthPoint): 'actual' | 'plannedOnly' | 'future' {
  if (p.hasActuals) return 'actual';
  return p.isFuture ? 'future' : 'plannedOnly';
}

// ---------------------------------------------------------------- this month (dashboard) and spending history

const cents = (n: number): number => Math.round(n * 100) / 100;

export interface MonthPlanSpent {
  planned: number;
  /** Sum of the entered actuals (0 when none entered). */
  spent: number;
  /** planned - spent; negative when over plan. */
  left: number;
  hasActuals: boolean;
  /** `none`: nothing planned and nothing entered. `over`: spent is above the plan. Else `under` (also exactly on plan). */
  status: 'none' | 'under' | 'over';
}

/** Planned, spent and left for one month, from the same rows the Expenses page lists. `monthKey` is `"MMMM YYYY"`. */
export function monthPlanSpent(expenses: Expense[], actuals: ActualExpense[], monthKey: string): MonthPlanSpent {
  const s = summarize(buildMonthRows(expenses, actuals, monthKey));
  const planned = cents(s.planned);
  const spent = cents(s.actual);
  const left = cents(planned - spent);
  const status = planned <= 0 && !s.hasActuals ? 'none' : left < 0 ? 'over' : 'under';
  return { planned, spent, left, hasActuals: s.hasActuals, status };
}

export type HistoryStatus = 'over' | 'under' | 'on' | 'nodata';

/** Over / under / on plan for one month; a month without entered actuals is `nodata` (not counted anywhere). */
export function historyStatus(p: MonthPoint): HistoryStatus {
  if (!p.hasActuals || p.actual === null) return 'nodata';
  const diff = cents(p.actual - p.planned);
  return diff > 0 ? 'over' : diff < 0 ? 'under' : 'on';
}

export interface HistorySummary {
  /** Months in the window, including those without data. */
  months: number;
  /** Months with entered actuals. */
  counted: number;
  over: number;
  under: number;
  onPlan: number;
  /** Mean of the entered actuals over the counted months; null when none. */
  averageSpent: number | null;
}

/** Header numbers of the history strip, e.g. "3 of 9 tracked months over plan". Months without data are ignored. */
export function summarizeHistory(points: MonthPoint[]): HistorySummary {
  const counted = points.filter((p) => historyStatus(p) !== 'nodata');
  const count = (s: HistoryStatus) => counted.filter((p) => historyStatus(p) === s).length;
  const total = counted.reduce((sum, p) => sum + (p.actual ?? 0), 0);
  return {
    months: points.length,
    counted: counted.length,
    over: count('over'),
    under: count('under'),
    onPlan: count('on'),
    averageSpent: counted.length > 0 ? cents(total / counted.length) : null,
  };
}

/** Difference to the plan for a counted month (always >= 0); 0 for `nodata`. */
export const historyDifference = (p: MonthPoint): number => (historyStatus(p) === 'nodata' || p.actual === null ? 0 : cents(Math.abs(p.actual - p.planned)));
