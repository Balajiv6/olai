import { describe, it, expect } from 'vitest';
import type { SavingsGoal } from '../types';
import {
  allocatableGoals, applyAllocations, buildAllocationGrid, canSaveFor, clearAllocations, gridMonths, monthAllocation, setCanSave, splitEvenly, splitShares,
} from './allocation';

const iso = (ym: string) => `${ym}-01T00:00:00.000Z`;
const goal = (id: string, over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id, title: id.toUpperCase(), targetAmount: 1000, priority: 1, isAchieved: false, remainingAmount: 1000, amountSavedSoFar: 0, currency: 'EUR',
  monthlyPlan: [], actualPlan: [], ...over,
});

describe('I can save', () => {
  it('uses the typed amount, else the suggestion, never negative', () => {
    expect(canSaveFor({ '2031-05': 400 }, '2031-05', 250)).toEqual({ amount: 400, typed: true });
    expect(canSaveFor({ '2031-05': 400 }, '2031-06', 250)).toEqual({ amount: 250, typed: false });
    expect(canSaveFor(undefined, '2031-06', -30)).toEqual({ amount: 0, typed: false });
    expect(canSaveFor({ '2031-05': 0 }, '2031-05', 250)).toEqual({ amount: 0, typed: true });
  });
  it('sets and clears a month without mutating', () => {
    const base = { '2031-05': 100 };
    const set = setCanSave(base, '2031-06', 12.345);
    expect(set).toEqual({ '2031-05': 100, '2031-06': 12.35 });
    expect(base).toEqual({ '2031-05': 100 });
    expect(setCanSave(set, '2031-05', null)).toEqual({ '2031-06': 12.35 });
    expect(setCanSave(undefined, '2031-05', -1)).toEqual({});
  });
});

describe('month allocation', () => {
  const goals = [
    goal('a', { priority: 2, monthlyPlan: [{ month: iso('2031-05'), amount: 200 }] }),
    goal('b', { priority: 1, monthlyPlan: [{ month: iso('2031-05'), amount: 100.5 }] }),
    goal('c', { isAchieved: true, monthlyPlan: [{ month: iso('2031-05'), amount: 999 }] }),
    goal('d', { droppedAt: '2031-01-01T00:00:00Z', monthlyPlan: [{ month: iso('2031-05'), amount: 999 }] }),
  ];
  it('only open goals count, by priority, and unallocated is what is left', () => {
    expect(allocatableGoals(goals).map((g) => g.id)).toEqual(['b', 'a']);
    const a = monthAllocation(goals, '2031-05', { amount: 500, typed: true });
    expect(a.lines.map((l) => [l.goalId, l.amount])).toEqual([['b', 100.5], ['a', 200]]);
    expect(a).toMatchObject({ allocated: 300.5, unallocated: 199.5, over: 0, canSave: 500, typed: true });
  });
  it('over-allocation is reported as an amount and never blocks anything', () => {
    const a = monthAllocation(goals, '2031-05', { amount: 250, typed: true });
    expect(a).toMatchObject({ over: 50.5, unallocated: 0 });
  });
  it('converts each goal to the base currency before summing', () => {
    const usd = [goal('u', { currency: 'USD', monthlyPlan: [{ month: iso('2031-05'), amount: 100 }] })];
    const a = monthAllocation(usd, '2031-05', { amount: 500, typed: false }, (n, c) => (c === 'USD' ? n * 2 : n));
    expect(a.allocated).toBe(200);
    expect(a.lines[0]).toMatchObject({ amount: 100, base: 200 });
  });
  it('split shares are of "I can save", or of the total when over-allocated', () => {
    const ok = splitShares(monthAllocation(goals, '2031-05', { amount: 601, typed: true }));
    expect(ok[0].share + ok[1].share).toBeCloseTo(0.5, 1);
    const over = splitShares(monthAllocation(goals, '2031-05', { amount: 100, typed: true }));
    expect(over.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1);
    expect(splitShares(monthAllocation([], '2031-05', { amount: 0, typed: false }))).toEqual([]);
  });
});

describe('writing allocations (the same data as the plan\'s amount steps)', () => {
  const goals = [goal('a', { monthlyPlan: [{ month: iso('2031-05'), amount: 200 }, { month: iso('2031-06'), amount: 50 }], actualPlan: [{ month: iso('2031-05'), amount: 80 }] }), goal('b')];
  it('sets, adds and removes planned entries by month and leaves actuals alone', () => {
    const next = applyAllocations(goals, '2031-05', { a: 0, b: 120 });
    expect(next[0].monthlyPlan).toEqual([{ month: iso('2031-06'), amount: 50 }]);
    expect(next[0].actualPlan).toEqual([{ month: iso('2031-05'), amount: 80 }]);
    expect(next[1].monthlyPlan).toHaveLength(1);
    expect(next[1].monthlyPlan[0].amount).toBe(120);
    expect(goals[0].monthlyPlan).toHaveLength(2);
  });
  it('goals not named in the map are untouched and negatives become zero', () => {
    const next = applyAllocations(goals, '2031-05', { a: -5 });
    expect(next[1]).toBe(goals[1]);
    expect(next[0].monthlyPlan).toHaveLength(1);
  });
  it('clear all zeroes every open goal', () => {
    expect(clearAllocations([...goals, goal('x', { isAchieved: true })])).toEqual({ a: 0, b: 0 });
  });
});

describe('split evenly', () => {
  it('shares the total to the cent and gives leftover cents to the first goals', () => {
    const r = splitEvenly([goal('a', { priority: 1 }), goal('b', { priority: 2 }), goal('c', { priority: 3 })], 100);
    expect(r).toEqual({ a: 33.34, b: 33.33, c: 33.33 });
    expect(Object.values(r).reduce((s, n) => s + n, 0)).toBeCloseTo(100);
  });
  it('skips achieved goals, handles no goals and negative totals, and converts to the goal currency', () => {
    expect(splitEvenly([goal('a', { isAchieved: true })], 100)).toEqual({});
    expect(splitEvenly([goal('a')], -10)).toEqual({ a: 0 });
    expect(splitEvenly([goal('a', { currency: 'USD' })], 100, (n) => n / 2)).toEqual({ a: 50 });
  });
});

describe('month x goal grid', () => {
  const goals = [
    goal('a', { priority: 1, monthlyPlan: [{ month: iso('2031-05'), amount: 100 }, { month: iso('2031-06'), amount: 100 }], actualPlan: [{ month: iso('2031-05'), amount: 100 }] }),
    goal('b', { priority: 2, currency: 'USD', monthlyPlan: [{ month: iso('2031-05'), amount: 50 }], actualPlan: [{ month: iso('2031-06'), amount: 20 }] }),
  ];
  const grid = buildAllocationGrid(goals, ['2031-05', '2031-06', '2031-07'], (n, c) => (c === 'USD' ? n * 2 : n));
  it('has one cell per goal and month with planned over saved', () => {
    expect(grid.goals.map((g) => g.id)).toEqual(['a', 'b']);
    expect(grid.rows[0].cells).toEqual([{ goalId: 'a', planned: 100, saved: 100 }, { goalId: 'b', planned: 50, saved: 0 }]);
    expect(grid.rows[2].cells.every((c) => c.planned === 0 && c.saved === 0)).toBe(true);
  });
  it('totals per month in the base currency and per goal in its own currency', () => {
    expect(grid.rows[0]).toMatchObject({ planned: 200, saved: 100 });
    expect(grid.rows[1]).toMatchObject({ planned: 100, saved: 40 });
    expect(grid.totals).toEqual([{ goalId: 'a', planned: 200, saved: 100 }, { goalId: 'b', planned: 50, saved: 20 }]);
    expect(grid).toMatchObject({ planned: 300, saved: 140 });
  });
  it('lists months from a start and caps the count', () => {
    expect(gridMonths('2031-11', 3)).toEqual(['2031-11', '2031-12', '2032-01']);
    expect(gridMonths('2031-01', 500)).toHaveLength(60);
    expect(gridMonths('2031-01', -2)).toEqual([]);
  });
});
