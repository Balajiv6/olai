import { describe, it, expect } from 'vitest';
import { buildMonthSeries, historyDifference, historyStatus, monthPlanSpent, summarizeHistory } from './expensesView';
import type { ActualExpense, Expense } from '../types';

const exp = (name: string, amount: number): Expense => ({ name, amounts: { default: amount }, source: 'salary' });
const act = (name: string, month: string, actual: number | null): ActualExpense => ({ name, planned: 0, actual, month });

const expenses = [exp('Rent', 1000), exp('Food', 400)];
const today = new Date(2026, 5, 15); // 15 June 2026, a fixed date for the test
const months = [new Date(2026, 3, 1), new Date(2026, 4, 1), new Date(2026, 5, 1)];

describe('monthPlanSpent', () => {
  it('plans from all rows, spends only entered actuals and leaves the rest', () => {
    const r = monthPlanSpent(expenses, [act('Rent', 'June 2026', 900)], 'June 2026');
    expect(r).toMatchObject({ planned: 1400, spent: 900, left: 500, hasActuals: true, status: 'under' });
  });

  it('is over when spent exceeds the plan, with a negative left', () => {
    const r = monthPlanSpent(expenses, [act('Rent', 'June 2026', 1500), act('Food', 'June 2026', 100)], 'June 2026');
    expect(r).toMatchObject({ spent: 1600, left: -200, status: 'over' });
  });

  it('only reads the requested "MMMM YYYY" month', () => {
    const r = monthPlanSpent([exp('Rent', 100), exp('Care', 10)], [act('Rent', 'May 2026', 5)], 'June 2026');
    expect(r).toMatchObject({ planned: 110, spent: 0, left: 110, hasActuals: false, status: 'under' });
  });

  it('is "none" with nothing planned and nothing entered', () => {
    expect(monthPlanSpent([], [], [], 'June 2026')).toMatchObject({ planned: 0, spent: 0, left: 0, status: 'none' });
  });
});

describe('history over / under / on plan', () => {
  const actuals = [
    act('Rent', 'April 2026', 1000), act('Food', 'April 2026', 500), // 1500 vs 1400: over by 100
    act('Rent', 'May 2026', 1000), act('Food', 'May 2026', 400), // 1400: on plan
    // June: nothing entered
  ];
  const points = buildMonthSeries(expenses, actuals, months, today);

  it('classifies each month and treats a month without actuals as no data', () => {
    expect(points.map(historyStatus)).toEqual(['over', 'on', 'nodata']);
    expect(points.map(historyDifference)).toEqual([100, 0, 0]);
  });

  it('counts only months with data and averages their spend', () => {
    expect(summarizeHistory(points)).toEqual({ months: 3, counted: 2, over: 1, under: 0, onPlan: 1, averageSpent: 1450 });
  });

  it('reports no average when nothing is entered', () => {
    const none = buildMonthSeries(expenses, [], months, today);
    expect(summarizeHistory(none)).toMatchObject({ counted: 0, over: 0, averageSpent: null });
  });

  it('a month under plan counts as under', () => {
    const p = buildMonthSeries(expenses, [act('Rent', 'April 2026', 100)], [months[0]], today);
    expect(historyStatus(p[0])).toBe('under');
    expect(historyDifference(p[0])).toBe(1300);
    expect(summarizeHistory(p).under).toBe(1);
  });
});
