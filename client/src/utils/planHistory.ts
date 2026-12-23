import type { Benefit, Expense, Income, PlanChange } from '../types';

/**
 * Effective-dated planned values. A value keeps its original number (`base`) and an optional list of changes; the value
 * for a month is the latest change whose `from` is on or before that month, or `base` before the first change.
 * Items without a history behave exactly as before. Months are plan months, `"YYYY-MM"` (never `"MMMM YYYY"`).
 */

const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Upper bound of entries kept per value (a value changed every month for 50 years). */
export const MAX_PLAN_HISTORY = 600;

export const isIsoMonth = (v: unknown): v is string => typeof v === 'string' && ISO_MONTH.test(v);

/** `"December 2026"` (actual-expense month key) to `"2026-12"`; undefined when it is not one. */
export function isoFromMonthKey(key: string): string | undefined {
  const m = typeof key === 'string' ? /^([A-Za-z]+) (\d{4})$/.exec(key.trim()) : null;
  if (!m) return undefined;
  const idx = MONTH_NAMES.indexOf(m[1]);
  return idx < 0 ? undefined : `${m[2]}-${String(idx + 1).padStart(2, '0')}`;
}

/** `"YYYY-MM"` shifted by `delta` months. */
export function shiftIsoMonth(iso: string, delta: number): string {
  const [y, mo] = iso.split('-').map(Number);
  const idx = y * 12 + (mo - 1) + delta;
  return `${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

/** Value of a planned number in `month`. `history` need not be sorted. */
export function valueForMonth(base: number, history: PlanChange[] | undefined, month: string | undefined): number {
  if (!history || history.length === 0 || !month) return base;
  let best: PlanChange | undefined;
  for (const h of history) if (h.from <= month && (!best || h.from > best.from)) best = h;
  return best ? best.amount : base;
}

/** Inserts a change, replacing an entry with the same `from`; never touches the others. Returns a new sorted array. */
export function withPlanChange(history: PlanChange[] | undefined, from: string, amount: number): PlanChange[] {
  const rest = (history || []).filter((h) => h.from !== from);
  return [...rest, { from, amount }].sort((a, b) => a.from.localeCompare(b.from));
}

export type AppliesFrom = 'this' | 'next' | 'pick';

/** Plan month a change starts in: the viewed month, the one after, or the picked month (fallback: the viewed month). */
export function appliesFromMonth(choice: AppliesFrom, viewedIso: string, picked?: string): string {
  if (choice === 'next') return shiftIsoMonth(viewedIso, 1);
  if (choice === 'pick' && isIsoMonth(picked)) return picked;
  return viewedIso;
}

/** Cleans a stored/imported history: valid months, finite non-negative amounts, unique `from`, sorted, capped. Undefined when empty. */
export function sanitizePlanHistory(raw: unknown): PlanChange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byFrom = new Map<string, number>();
  for (const e of raw.slice(0, MAX_PLAN_HISTORY)) {
    if (!e || typeof e !== 'object') continue;
    const { from, amount } = e as { from?: unknown; amount?: unknown };
    if (isIsoMonth(from) && typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) byFrom.set(from, amount);
  }
  if (byFrom.size === 0) return undefined;
  return [...byFrom].map(([from, amount]) => ({ from, amount })).sort((a, b) => a.from.localeCompare(b.from));
}

// ---------------------------------------------------------------- expenses

/** Stored (original) planned amount of an expense: 'default' period, else the first stored period. */
export const baseExpenseAmount = (e: Expense): number => (e.amounts || {})['default'] ?? Object.values(e.amounts || {})[0] ?? 0;

/** Planned amount of an expense in a plan month (`"YYYY-MM"`); without a month, the stored original. */
export const expenseAmountForMonth = (e: Expense, month: string | undefined): number => valueForMonth(baseExpenseAmount(e), e.planHistory, month);

// ---------------------------------------------------------------- income

export const salaryForMonth = (i: Income, month: string | undefined): number => valueForMonth(i.salary || 0, i.salaryHistory, month);
export const benefitForMonth = (b: Benefit, month: string | undefined): number => valueForMonth(b.amount || 0, b.history, month);

/** Income sources with salary and benefits resolved for `month` and the history fields dropped, so totals can read them as plain numbers. */
export function incomeForMonth(income: Income[], month: string | undefined): Income[] {
  return income.map((i) => {
    const { salaryHistory: _s, ...rest } = i;
    return {
      ...rest,
      salary: salaryForMonth(i, month),
      benefits: (i.benefits || []).map((b) => { const { history: _h, ...bb } = b; return { ...bb, amount: benefitForMonth(b, month) }; }),
    };
  });
}

/** Income total of a month: salary + benefits (legacy `foodCard` only when there are no benefits). */
export function incomeTotalForMonth(income: Income[], month: string | undefined): number {
  return income.reduce((s, i) => {
    const benefits = i.benefits || [];
    const extra = benefits.length ? benefits.reduce((b, x) => b + benefitForMonth(x, month), 0) : (i.foodCard || 0);
    return s + salaryForMonth(i, month) + extra;
  }, 0);
}
