import { describe, it, expect } from 'vitest';
import type { Expense, FundingShare, Income, RegionExpense } from '../types';
import type { MonthRow } from './expensesView';
import {
  allocate, benefitKey, benefitTypesOf, buildSharesLookup, buildSourceLines, deriveSource, describeShares, fundingError, impliedShares,
  incomePools, resolveShares, sameShares, sanitizeFunding, SALARY_KEY, sharesForMode,
} from './expenseFunding';

const income: Income[] = [
  { name: 'Job', salary: 3000, benefits: [{ type: 'Food Card', amount: 150 }, { type: 'Transport', amount: 50 }] },
  { name: 'Side', salary: 500, benefits: [{ type: 'food card', amount: 50 }] },
];
const row = (name: string, planned: number, actual: number | null = null): MonthRow => ({ name, planned, actual, month: 'December 2026', inRegion1: true, inRegion2: false });
const food = benefitKey('Food Card');

describe('allocate', () => {
  it('puts everything on salary with no shares', () => {
    expect(allocate(120, [])).toEqual({ salary: 120 });
  });
  it('splits by percent with salary paying the rest, always summing to the total', () => {
    const a = allocate(100, [{ benefit: 'Food Card', percent: 60 }]);
    expect(a).toEqual({ [food]: 60, salary: 40 });
    const odd = allocate(10.01, [{ benefit: 'Food Card', percent: 33 }]);
    expect(Math.round((odd[food] + odd.salary) * 100)).toBe(1001);
  });
  it('splits by fixed amount and caps at what is left', () => {
    expect(allocate(100, [{ benefit: 'Food Card', amount: 30 }])).toEqual({ [food]: 30, salary: 70 });
    expect(allocate(20, [{ benefit: 'Food Card', amount: 30 }])).toEqual({ [food]: 20 });
    expect(allocate(100, [{ benefit: 'Food Card', amount: 80 }, { benefit: 'Transport', amount: 80 }])).toEqual({ [food]: 80, [benefitKey('Transport')]: 20 });
  });
  it('honours an explicit salary share and 100% on a benefit', () => {
    expect(allocate(50, [{ percent: 20 }, { benefit: 'Food Card', percent: 100 }])).toEqual({ salary: 10, [food]: 40 });
    expect(allocate(50, [{ benefit: 'Food Card', percent: 100 }])).toEqual({ [food]: 50 });
  });
  it('handles zero and negative totals and out-of-range percents', () => {
    expect(allocate(0, [{ benefit: 'Food Card', percent: 50 }])).toEqual({});
    expect(allocate(-5, [])).toEqual({});
    expect(allocate(10, [{ benefit: 'Food Card', percent: 250 }])).toEqual({ [food]: 10 });
  });
});

describe('income pools and source lines', () => {
  it('sums salary and merges benefit types case-insensitively', () => {
    const pools = incomePools(income);
    expect(pools.map((p) => [p.key, p.income])).toEqual([[SALARY_KEY, 3500], [food, 200], [benefitKey('Transport'), 50]]);
    expect(benefitTypesOf(income)).toEqual(['Food Card', 'Transport']);
  });

  it('income minus funded per source; the sum of left equals total income minus total spent', () => {
    const rows = [row('Rent', 1000), row('Groceries', 300), row('Bus', 40)];
    const shares: Record<string, FundingShare[]> = { Groceries: [{ benefit: 'Food Card', percent: 50 }], Bus: [{ benefit: 'Transport', percent: 100 }] };
    const lines = buildSourceLines(income, rows, false, (n) => shares[n] ?? []);
    const by = Object.fromEntries(lines.map((l) => [l.key, l]));
    expect(by[SALARY_KEY]).toMatchObject({ income: 3500, funded: 1150, left: 2350 });
    expect(by[food]).toMatchObject({ income: 200, funded: 150, left: 50 });
    expect(by[benefitKey('Transport')]).toMatchObject({ funded: 40, left: 10 });
    const totalLeft = lines.reduce((s, l) => s + l.left, 0);
    expect(totalLeft).toBeCloseTo(3750 - 1340, 2);
  });

  it('uses actuals (unentered rows count 0) once the month has actuals', () => {
    const rows = [row('Rent', 1000, 900), row('Groceries', 300)];
    const lines = buildSourceLines(income, rows, true, () => []);
    expect(lines[0]).toMatchObject({ funded: 900, left: 2600 });
  });

  it('lists a funded benefit that is no longer in income with a negative left', () => {
    const lines = buildSourceLines([{ name: 'J', salary: 100, benefits: [] }], [row('Lunch', 20)], false, () => [{ benefit: 'Meal', percent: 100 }]);
    const meal = lines.find((l) => l.benefit === 'Meal');
    expect(meal).toMatchObject({ income: 0, funded: 20, left: -20 });
  });

  it('no funding at all leaves old data unchanged: salary carries everything', () => {
    const lines = buildSourceLines(income, [row('Rent', 700)], false, () => []);
    expect(lines.filter((l) => l.funded > 0).map((l) => l.key)).toEqual([SALARY_KEY]);
  });
});

describe('resolving shares', () => {
  const types = ['Food Card', 'Transport'];
  it('implies shares from the legacy source', () => {
    expect(impliedShares('foodCard', types)).toEqual([{ benefit: 'Food Card', percent: 100 }]);
    expect(impliedShares('both', types)).toEqual([{ benefit: 'Food Card', percent: 50 }]);
    expect(impliedShares('salary', types)).toEqual([]);
    expect(impliedShares('foodCard', [])).toEqual([]);
  });
  it('own funding beats source, source beats the category default, default beats salary', () => {
    const def = [{ benefit: 'Transport', percent: 100 }];
    expect(resolveShares({ funding: [], source: 'foodCard' }, def, types)).toEqual([]);
    expect(resolveShares({ source: 'foodCard' }, def, types)).toEqual([{ benefit: 'Food Card', percent: 100 }]);
    expect(resolveShares({ source: 'salary' }, def, types)).toEqual(def);
    expect(resolveShares({ source: 'salary' }, undefined, types)).toEqual([]);
  });
  it('looks shares up by name across both regions and the category default', () => {
    const e: Expense[] = [{ name: 'A', amounts: { default: 1 }, source: 'salary', groupId: 'g' }, { name: 'B', amounts: { default: 1 }, source: 'foodCard', funding: [{ benefit: 'Transport', percent: 25 }] }];
    const r2: RegionExpense[] = [{ name: 'C', amount: 5, source: 'both' }];
    const look = buildSharesLookup(e, r2, { A: 'g' }, { g: [{ benefit: 'Food Card', percent: 10 }] }, types);
    expect(look('A')).toEqual([{ benefit: 'Food Card', percent: 10 }]);
    expect(look('B')).toEqual([{ benefit: 'Transport', percent: 25 }]);
    expect(look('C')).toEqual([{ benefit: 'Food Card', percent: 50 }]);
    expect(look('missing')).toEqual([]);
  });
});

describe('helpers', () => {
  it('derives the legacy source', () => {
    expect(deriveSource([])).toBe('salary');
    expect(deriveSource([{ benefit: 'X', percent: 100 }])).toBe('foodCard');
    expect(deriveSource([{ benefit: 'X', percent: 40 }])).toBe('both');
    expect(deriveSource([{ benefit: 'X', amount: 40 }])).toBe('both');
  });
  it('sharesForMode starts sensibly and keeps a chosen benefit', () => {
    const types = ['Food Card', 'Transport'];
    expect(sharesForMode('salary', [{ benefit: 'Transport', percent: 100 }], types)).toEqual([]);
    expect(sharesForMode('foodCard', [], types)).toEqual([{ benefit: 'Food Card', percent: 100 }]);
    expect(sharesForMode('both', [{ benefit: 'Transport', percent: 100 }], types)).toEqual([{ benefit: 'Transport', percent: 50 }]);
    expect(sharesForMode('both', [{ benefit: 'Transport', percent: 30 }, { benefit: 'Food Card', percent: 20 }], types)).toHaveLength(2);
    expect(sharesForMode('foodCard', [], [])).toEqual([]);
  });
  it('validates percentages and sanitizes imports', () => {
    expect(fundingError([{ benefit: 'A', percent: 70 }, { benefit: 'B', percent: 40 }])).toBe('percentOver');
    expect(fundingError([{ benefit: 'A', percent: 70 }])).toBeNull();
    expect(sanitizeFunding('x')).toBeUndefined();
    expect(sanitizeFunding([{ benefit: ' A ', percent: 500 }, { amount: -3 }, { percent: NaN }, null, 'z', { benefit: 'B', amount: 5 }])).toEqual([
      { benefit: 'A', percent: 100 }, { amount: 0 }, { benefit: 'B', amount: 5 },
    ]);
    expect(sameShares([{ percent: 1 }], [{ percent: 1 }])).toBe(true);
  });
  it('describes shares for display', () => {
    const fmt = (n: number) => `E${n}`;
    expect(describeShares([], 'Salary', fmt)).toBe('Salary');
    expect(describeShares([{ benefit: 'Food Card', percent: 100 }], 'Salary', fmt)).toBe('Food Card 100%');
    expect(describeShares([{ benefit: 'Food Card', percent: 60 }], 'Salary', fmt)).toBe('Food Card 60%, Salary');
    expect(describeShares([{ benefit: 'Food Card', amount: 30 }], 'Salary', fmt)).toBe('Food Card E30, Salary');
  });
});
