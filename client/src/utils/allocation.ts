/**
 * Savings allocation: "I can save X this month" and which goal gets how much. The per-goal, per-month amount IS the
 * goal's monthlyPlan entry (also the goal plan's Amount step): nothing is stored twice. Over-allocation only warns.
 * Months are `YYYY-MM`. Amounts per goal are in that goal's currency; `toBase`/`fromBase` convert to and from the
 * currency of "I can save".
 */
import dayjs from 'dayjs';
import type { SavingsGoal } from '../types';
import { addMonthsYm, setGoalPlannedYm } from './savingsPlan';
import { clearPlanned, isOpenGoal } from './goals';

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const ymOfIso = (iso: string) => dayjs(iso).format('YYYY-MM');
const entryFor = (rows: { month: string; amount: number }[] | undefined, ym: string) =>
  (rows || []).filter((r) => ymOfIso(r.month) === ym).reduce((s, r) => s + r.amount, 0);

export type Convert = (amount: number, currency: string) => number;
const same: Convert = (n) => n;

/** What the month's "I can save" is: the typed number when set, else the suggestion (income minus planned expenses). */
export function canSaveFor(typed: Record<string, number> | undefined, ym: string, suggested: number): { amount: number; typed: boolean } {
  const v = typed?.[ym];
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? { amount: cents(v), typed: true } : { amount: cents(Math.max(0, suggested)), typed: false };
}

/** Sets (or, with null, clears back to the suggestion) the typed amount of a month. Immutable. */
export function setCanSave(typed: Record<string, number> | undefined, ym: string, amount: number | null): Record<string, number> {
  const next = { ...(typed || {}) };
  if (amount === null || !Number.isFinite(amount) || amount < 0) delete next[ym]; else next[ym] = cents(amount);
  return next;
}

export interface AllocationLine { goalId: string; title: string; currency: string; amount: number; base: number }
export interface MonthAllocation {
  ym: string;
  canSave: number;
  typed: boolean;
  lines: AllocationLine[];
  allocated: number;
  /** Left to allocate, never negative. */
  unallocated: number;
  /** Amount above "I can save"; > 0 shows the warning (it never blocks saving). */
  over: number;
}

/** Goals that can still take an allocation (not achieved, not dropped), by priority. */
export const allocatableGoals = (goals: SavingsGoal[]): SavingsGoal[] => goals.filter(isOpenGoal).sort((a, b) => a.priority - b.priority);

export function monthAllocation(goals: SavingsGoal[], ym: string, canSave: { amount: number; typed: boolean }, toBase: Convert = same): MonthAllocation {
  const lines = allocatableGoals(goals).map((g): AllocationLine => {
    const amount = cents(entryFor(g.monthlyPlan, ym));
    return { goalId: g.id, title: g.title, currency: g.currency, amount, base: cents(toBase(amount, g.currency)) };
  });
  const allocated = cents(lines.reduce((s, l) => s + l.base, 0));
  return {
    ym, canSave: canSave.amount, typed: canSave.typed, lines, allocated,
    unallocated: cents(Math.max(0, canSave.amount - allocated)),
    over: cents(Math.max(0, allocated - canSave.amount)),
  };
}

/** Share (0 to 1) of each line within the split bar: of "I can save", or of the total when over-allocated. */
export function splitShares(a: MonthAllocation): { goalId: string; share: number }[] {
  const scale = Math.max(a.canSave, a.allocated);
  return a.lines.map((l) => ({ goalId: l.goalId, share: scale > 0 ? l.base / scale : 0 }));
}

/** Writes one amount per goal for a month; 0 removes the planned entry (the saved amount stays). Immutable. */
export function applyAllocations(goals: SavingsGoal[], ym: string, amounts: Record<string, number>): SavingsGoal[] {
  return goals.map((g) => {
    if (!(g.id in amounts)) return g;
    const v = cents(Math.max(0, amounts[g.id]));
    return v > 0 ? setGoalPlannedYm(g, ym, v) : clearPlanned(g, ym);
  });
}

/** Every open goal at 0 for the month. */
export function clearAllocations(goals: SavingsGoal[]): Record<string, number> {
  return Object.fromEntries(allocatableGoals(goals).map((g) => [g.id, 0]));
}

/**
 * Splits `total` (in the base currency) evenly over the open goals, to the cent; the first goals take the leftover cents.
 * `fromBase` converts each share into the goal's own currency.
 */
export function splitEvenly(goals: SavingsGoal[], total: number, fromBase: Convert = same): Record<string, number> {
  const open = allocatableGoals(goals);
  const out: Record<string, number> = {};
  if (open.length === 0) return out;
  const cts = Math.max(0, Math.round(total * 100));
  const each = Math.floor(cts / open.length);
  let rest = cts - each * open.length;
  open.forEach((g) => {
    const share = (each + (rest > 0 ? 1 : 0)) / 100;
    if (rest > 0) rest -= 1;
    out[g.id] = cents(fromBase(share, g.currency));
  });
  return out;
}

export interface GridCell { goalId: string; planned: number; saved: number }
export interface GridRow { ym: string; cells: GridCell[]; planned: number; saved: number }
export interface AllocationGrid { goals: { id: string; title: string; currency: string }[]; rows: GridRow[]; totals: { goalId: string; planned: number; saved: number }[]; planned: number; saved: number }

/** Month x goal grid: planned over saved per cell, with row totals and goal totals (in the base currency for totals). */
export function buildAllocationGrid(goals: SavingsGoal[], months: string[], toBase: Convert = same): AllocationGrid {
  const gs = allocatableGoals(goals);
  const rows = months.map((ym): GridRow => {
    const cells = gs.map((g): GridCell => ({ goalId: g.id, planned: cents(entryFor(g.monthlyPlan, ym)), saved: cents(entryFor(g.actualPlan, ym)) }));
    return {
      ym, cells,
      planned: cents(cells.reduce((s, c, i) => s + toBase(c.planned, gs[i].currency), 0)),
      saved: cents(cells.reduce((s, c, i) => s + toBase(c.saved, gs[i].currency), 0)),
    };
  });
  const totals = gs.map((g, i) => ({
    goalId: g.id,
    planned: cents(rows.reduce((s, r) => s + r.cells[i].planned, 0)),
    saved: cents(rows.reduce((s, r) => s + r.cells[i].saved, 0)),
  }));
  return {
    goals: gs.map((g) => ({ id: g.id, title: g.title, currency: g.currency })),
    rows, totals,
    planned: cents(rows.reduce((s, r) => s + r.planned, 0)),
    saved: cents(rows.reduce((s, r) => s + r.saved, 0)),
  };
}

/** The months the grid shows: `count` months from `fromYm`. */
export function gridMonths(fromYm: string, count: number): string[] {
  return Array.from({ length: Math.max(0, Math.min(count, 60)) }, (_, i) => addMonthsYm(fromYm, i));
}
