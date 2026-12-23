import { describe, it, expect } from 'vitest';
import {
  appliesFromMonth, benefitForMonth, expenseAmountForMonth, incomeForMonth, incomeTotalForMonth, isoFromMonthKey, salaryForMonth,
  sanitizePlanHistory, shiftIsoMonth, valueForMonth, withPlanChange,
} from './planHistory';
import { buildMonthRows, buildMonthSeries, buildPlannedMap, getExpenseAmount, monthPlanSpent, syncCovered } from './expensesView';
import { monthSavings, monthlySavingsCapacity } from './savingsPlan';
import { sanitizeBackup } from './importSanitize';
import { buildShareBundle, parseShareBundle } from './shareBundle';
import { stepGoalForDay, weeklySummary, type DayContext } from './fitnessHub';
import type { ActualExpense, AppData, Expense, Income } from '../types';
import dayjs from 'dayjs';

const card = (extra: Partial<Expense> = {}): Expense => ({ name: 'Credit card', amounts: { default: 170 }, source: 'salary', ...extra });

describe('valueForMonth', () => {
  it('legacy data without a history keeps the stored value for every month', () => {
    expect(valueForMonth(170, undefined, '2026-12')).toBe(170);
    expect(valueForMonth(170, [], '2026-12')).toBe(170);
    expect(valueForMonth(170, [{ from: '2026-12', amount: 500 }], undefined)).toBe(170);
  });
  it('month before the first entry keeps the original, from the entry on the new value, future too', () => {
    const h = [{ from: '2026-12', amount: 500 }];
    expect(valueForMonth(170, h, '2026-11')).toBe(170);
    expect(valueForMonth(170, h, '2026-12')).toBe(500);
    expect(valueForMonth(170, h, '2031-01')).toBe(500);
  });
  it('repeated edits: the latest entry on or before the month wins, unsorted input is fine', () => {
    const h = [{ from: '2027-03', amount: 700 }, { from: '2026-12', amount: 500 }];
    expect(valueForMonth(170, h, '2027-02')).toBe(500);
    expect(valueForMonth(170, h, '2027-03')).toBe(700);
    expect(valueForMonth(170, h, '2026-01')).toBe(170);
  });
});

describe('withPlanChange', () => {
  it('adds sorted entries and never mutates earlier ones', () => {
    const first = [{ from: '2026-12', amount: 500 }];
    const next = withPlanChange(first, '2026-06', 300);
    expect(next).toEqual([{ from: '2026-06', amount: 300 }, { from: '2026-12', amount: 500 }]);
    expect(first).toEqual([{ from: '2026-12', amount: 500 }]);
  });
  it('replaces the entry with the same month', () => {
    const next = withPlanChange([{ from: '2026-12', amount: 500 }, { from: '2027-01', amount: 600 }], '2026-12', 550);
    expect(next).toEqual([{ from: '2026-12', amount: 550 }, { from: '2027-01', amount: 600 }]);
  });
  it('starts a history from undefined', () => {
    expect(withPlanChange(undefined, '2026-12', 1)).toEqual([{ from: '2026-12', amount: 1 }]);
  });
});

describe('month helpers', () => {
  it('converts actual-expense keys to plan months', () => {
    expect(isoFromMonthKey('December 2026')).toBe('2026-12');
    expect(isoFromMonthKey('January 2027')).toBe('2027-01');
    expect(isoFromMonthKey('Dec 2026')).toBeUndefined();
    expect(isoFromMonthKey('garbage')).toBeUndefined();
  });
  it('shifts plan months across years', () => {
    expect(shiftIsoMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftIsoMonth('2027-01', -1)).toBe('2026-12');
  });
  it('resolves the applies-from choice', () => {
    expect(appliesFromMonth('this', '2026-12')).toBe('2026-12');
    expect(appliesFromMonth('next', '2026-12')).toBe('2027-01');
    expect(appliesFromMonth('pick', '2026-12', '2027-05')).toBe('2027-05');
    expect(appliesFromMonth('pick', '2026-12', 'bad')).toBe('2026-12');
  });
});

describe('sanitizePlanHistory', () => {
  it('keeps valid entries sorted and unique, drops bad months and amounts', () => {
    const out = sanitizePlanHistory([
      { from: '2027-01', amount: 5 }, { from: '2026-12', amount: 1 }, { from: '2026-12', amount: 2 },
      { from: '2026-13', amount: 1 }, { from: 'x', amount: 1 }, { from: '2026-05', amount: -1 }, { from: '2026-06', amount: Infinity },
      { from: '2026-07', amount: '5' }, null, 'str',
    ]);
    expect(out).toEqual([{ from: '2026-12', amount: 2 }, { from: '2027-01', amount: 5 }]);
  });
  it('returns undefined for empty or non-array input and caps the length', () => {
    expect(sanitizePlanHistory(undefined)).toBeUndefined();
    expect(sanitizePlanHistory([{ from: 'bad', amount: 1 }])).toBeUndefined();
    const many = Array.from({ length: 2000 }, (_, i) => ({ from: `${String(2000 + Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`, amount: i }));
    expect(sanitizePlanHistory(many)?.length).toBe(600);
  });
});

describe('expenses per month', () => {
  const expenses = [card({ planHistory: [{ from: '2026-12', amount: 500 }] }), { name: 'Rent', amounts: { default: 1000 }, source: 'salary' as const }];
  it('getExpenseAmount without a month is the stored original (legacy callers)', () => {
    expect(getExpenseAmount(expenses[0])).toBe(170);
    expect(expenseAmountForMonth(expenses[0], '2026-12')).toBe(500);
  });
  it('rows of a past month keep the old plan, later months the new one', () => {
    expect(buildMonthRows(expenses, [], 'November 2026').find((r) => r.name === 'Credit card')?.planned).toBe(170);
    expect(buildMonthRows(expenses, [], 'December 2026').find((r) => r.name === 'Credit card')?.planned).toBe(500);
    expect(buildPlannedMap(expenses, '2027-02')['Credit card']).toBe(500);
  });
  it('entered actuals never change', () => {
    const actuals: ActualExpense[] = [{ name: 'Credit card', planned: 170, actual: 180, month: 'November 2026' }];
    expect(buildMonthRows(expenses, actuals, 'November 2026')[0].actual).toBe(180);
  });
  it('history strip shows the old plan for past months after an increase', () => {
    const actuals: ActualExpense[] = [
      { name: 'Credit card', planned: 170, actual: 170, month: 'October 2026' },
      { name: 'Credit card', planned: 170, actual: 175, month: 'November 2026' },
      { name: 'Credit card', planned: 500, actual: 520, month: 'December 2026' },
    ];
    const months = [new Date(2026, 9, 1), new Date(2026, 10, 1), new Date(2026, 11, 1)];
    const pts = buildMonthSeries([expenses[0]], actuals, months, new Date(2026, 11, 20));
    expect(pts.map((p) => p.planned)).toEqual([170, 170, 500]);
    expect(pts.map((p) => p.diff)).toEqual([0, 5, 20]);
    expect(monthPlanSpent(expenses, actuals, 'November 2026').planned).toBe(1170);
    expect(monthPlanSpent(expenses, actuals, 'December 2026').planned).toBe(1500);
  });
  it('covered entries follow their own month plan, past months do not move', () => {
    const covered: ActualExpense[] = [
      { name: 'Credit card', planned: 170, actual: 170, month: 'November 2026', coveredAsPlanned: true },
      { name: 'Credit card', planned: 170, actual: 170, month: 'December 2026', coveredAsPlanned: true },
    ];
    const out = syncCovered(covered, (mk) => buildPlannedMap(expenses, isoFromMonthKey(mk)));
    expect(out[0]).toBe(covered[0]);
    expect(out[1]).toMatchObject({ planned: 500, actual: 500 });
  });
  it('syncCovered still accepts a plain plan map', () => {
    const covered: ActualExpense[] = [{ name: 'A', planned: 1, actual: 1, month: 'May 2026', coveredAsPlanned: true }];
    expect(syncCovered(covered, { A: 3 })[0].actual).toBe(3);
  });
});

describe('income per month', () => {
  const income: Income[] = [{
    name: 'Job', salary: 3000, salaryHistory: [{ from: '2027-01', amount: 3300 }],
    benefits: [{ type: 'Food Card', amount: 150, history: [{ from: '2026-12', amount: 200 }] }],
  }];
  it('resolves salary and each benefit per month', () => {
    expect(salaryForMonth(income[0], '2026-12')).toBe(3000);
    expect(salaryForMonth(income[0], '2027-01')).toBe(3300);
    expect(benefitForMonth(income[0].benefits[0], '2026-11')).toBe(150);
    expect(benefitForMonth(income[0].benefits[0], '2026-12')).toBe(200);
    expect(incomeTotalForMonth(income, '2026-11')).toBe(3150);
    expect(incomeTotalForMonth(income, '2026-12')).toBe(3200);
    expect(incomeTotalForMonth(income, '2027-02')).toBe(3500);
  });
  it('incomeForMonth returns plain numbers without history fields', () => {
    const v = incomeForMonth(income, '2027-01');
    expect(v[0].salary).toBe(3300);
    expect(v[0].benefits[0].amount).toBe(200);
    expect(JSON.stringify(v)).not.toContain('istory');
  });
  it('legacy foodCard counts only when there are no benefits', () => {
    expect(incomeTotalForMonth([{ name: 'x', salary: 100, benefits: [], foodCard: 20 }], '2026-12')).toBe(120);
    expect(incomeTotalForMonth([{ name: 'x', salary: 100, benefits: [{ type: 'a', amount: 5 }], foodCard: 20 }], '2026-12')).toBe(105);
  });
});

describe('savings capacity per month', () => {
  const data = {
    income: [{ name: 'Job', salary: 3000, salaryHistory: [{ from: '2027-01', amount: 3300 }], benefits: [] }],
    expenses: [card({ amounts: { period1: 170 }, planHistory: [{ from: '2026-12', amount: 500 }] })],
    actualExpenses: [], activePeriodId: 'period1', expensePeriods: [{ id: 'period1', name: 'P1' }], savingsGoals: [],
  };
  it('uses the plan of the asked month', () => {
    expect(monthlySavingsCapacity(data, '2026-11')).toBe(2830);
    expect(monthlySavingsCapacity(data, '2026-12')).toBe(2500);
    expect(monthlySavingsCapacity(data, '2027-01')).toBe(2800);
    expect(monthlySavingsCapacity(data)).toBe(2830);
    expect(monthSavings(data, dayjs('2026-11-10')).leftForSavings).toBe(2830);
    expect(monthSavings(data, dayjs('2027-01-10')).leftForSavings).toBe(2800);
  });
});

describe('fitness step goal per day', () => {
  const targets = { stepsPerDay: 8000, stepsPerDayHistory: [{ from: '2026-12', amount: 12000 }] };
  it('older days keep the old goal', () => {
    expect(stepGoalForDay(targets, '2026-11-30', 10000)).toBe(8000);
    expect(stepGoalForDay(targets, '2026-12-01', 10000)).toBe(12000);
    expect(stepGoalForDay({}, '2026-12-01', 10000)).toBe(10000);
  });
  it('the week summary scores each day against its own goal', () => {
    const today = new Date(2026, 11, 2); // Wednesday
    const log = { '2026-11-30': { steps: 9000 }, '2026-12-01': { steps: 9000 } } as DayContext['log'];
    const ctx: DayContext = { log, sessions: [], plans: [], meals: [], stepGoal: 12000, waterTarget: null, kcalTarget: null, stepGoalFor: (k) => stepGoalForDay(targets, k, 10000) };
    const days = weeklySummary(today, ctx, []).days;
    expect(days.find((d) => d.key === '2026-11-30')?.metGoal).toBe(true);
    expect(days.find((d) => d.key === '2026-12-01')?.metGoal).toBe(false);
  });
});

describe('backup and share round trip', () => {
  const base = {
    income: [{ name: 'Job', salary: 3000, salaryHistory: [{ from: '2027-01', amount: 3300 }, { from: 'bad', amount: 1 }], benefits: [{ type: 'Food Card', amount: 150, history: [{ from: '2026-12', amount: -5 }, { from: '2026-12', amount: 200 }] }] }],
    expenses: [{ name: 'Credit card', amounts: { default: 170 }, source: 'salary', planHistory: [{ from: '2026-12', amount: 500 }, { from: '2026-13', amount: 1 }] }],
    settings: { fitness: { targets: { stepsPerDay: 8000, stepsPerDayHistory: [{ from: '2026-12', amount: 12000 }, { from: 'x', amount: 1 }] } } },
  };
  it('a backup keeps valid histories and drops invalid entries', () => {
    const out = sanitizeBackup(JSON.parse(JSON.stringify(base)));
    const d = out?.data as Partial<AppData>;
    expect(d.income?.[0].salaryHistory).toEqual([{ from: '2027-01', amount: 3300 }]);
    expect(d.income?.[0].benefits[0].history).toEqual([{ from: '2026-12', amount: 200 }]);
    expect(d.expenses?.[0].planHistory).toEqual([{ from: '2026-12', amount: 500 }]);
    expect(d.settings?.fitness?.targets?.stepsPerDayHistory).toEqual([{ from: '2026-12', amount: 12000 }]);
  });
  it('legacy backups without any history import unchanged', () => {
    const legacy = { income: [{ name: 'J', salary: 1, benefits: [{ type: 'a', amount: 2 }] }], expenses: [{ name: 'E', amounts: { default: 3 }, source: 'salary' }] };
    const d = sanitizeBackup(JSON.parse(JSON.stringify(legacy)))?.data as Partial<AppData>;
    expect(d.income).toEqual(legacy.income);
    expect(d.expenses).toEqual(legacy.expenses);
  });
  it('the family share keeps a validated planHistory', () => {
    const data = { expenses: [card({ planHistory: [{ from: '2026-12', amount: 500 }] })], expensePeriods: [{ id: 'default', name: 'Default' }] } as unknown as AppData;
    const bundle = buildShareBundle(data, ['household'], 'Sender', new Date(2026, 11, 1));
    const parsed = parseShareBundle(JSON.parse(JSON.stringify(bundle)));
    expect(parsed?.items.household?.expenses[0].planHistory).toEqual([{ from: '2026-12', amount: 500 }]);
    const tampered = JSON.parse(JSON.stringify(bundle));
    tampered.items.household.expenses[0].planHistory = [{ from: 'nope', amount: 1 }];
    expect(parseShareBundle(tampered)?.items.household?.expenses[0].planHistory).toBeUndefined();
  });
});
