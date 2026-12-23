import { describe, it, expect } from 'vitest';
import { buildDemoData } from './demoData';
import type { AppData } from '../types';

const real = {
  income: [{ name: 'Real Person', salary: 9999, benefits: [] }], personalInfo: [{ id: 'x' }], credentials: [{ id: 'c' }], notes: [{ id: 'n' }],
  settings: { userName: 'Real Name', email: 'real@example.com', phone: '1', address: 'A', profilePictureBase64: 'data:x', baseCurrencyCode: 'USD', secondaryCurrencyCode: 'EUR', eurToInrRate: 2, displayCurrency: 'USD', users: [], configDropdowns: {} },
} as unknown as AppData;

describe('buildDemoData', () => {
  const now = new Date(2031, 4, 15);
  const demo = buildDemoData(real, now);

  it('drops every personal record and field', () => {
    const json = JSON.stringify(demo);
    ['Real Person', 'Real Name', 'real@example.com', 'data:x', '9999'].forEach((s) => expect(json).not.toContain(s));
    expect(demo.personalInfo).toEqual([]);
    expect(demo.credentials).toEqual([]);
    expect(demo.notes).toEqual([]);
    expect(demo.settings.userName).toBe('Sample User');
  });
  it('is euro only: no secondary currency or rate, whatever the real settings say', () => {
    expect(demo.settings.baseCurrencyCode).toBe('EUR');
    expect(demo.settings.displayCurrency).toBe('EUR');
    expect(demo.settings.secondaryCurrencyCode).toBeUndefined();
    expect(demo.settings.eurToInrRate).toBeUndefined();
    expect(demo.indiaExpenses).toBeUndefined();
    expect(demo.savingsGoals[0].currency).toBe('EUR');
    expect(demo.settings.regions).toEqual([{ id: 'region1', name: 'Belgium' }]);
  });
  it('is relative to the given date, in the stored month formats', () => {
    expect(demo.actualExpenses.every((e) => e.month === 'May 2031')).toBe(true);
    expect(demo.savingsGoals[0].monthlyPlan[0].month).toBe('2031-05');
    expect(demo.savingsGoals[0].monthlyPlan).toHaveLength(6);
  });
  it('income equals salary plus benefits', () => {
    const inc = demo.income[0];
    expect(demo.totalIncome).toBe(inc.salary + inc.benefits.reduce((s, b) => s + b.amount, 0));
  });
  it('works without any real data and does not mutate it', () => {
    expect(buildDemoData(null, now).settings.userName).toBe('Sample User');
    expect(real.settings.userName).toBe('Real Name');
  });
});

describe('demo whitelist', () => {
  it('leaks no sentinel value planted in any real field, including unknown ones', () => {
    const S = 'SENTINEL_LEAK';
    const loaded = {
      income: [{ name: S, salary: 777777, benefits: [{ type: S, amount: 888888 }] }], totalIncome: 123456789,
      expenses: [{ name: S, amounts: { p: 1 }, source: 'salary' }], recurringExpenses: [{ id: S }], expensePeriods: [{ id: S, name: S }], activePeriodId: S,
      savingsGoals: [{ id: S, title: S }], goals: [{ id: S, title: S }], canSave: { [S]: 1 }, savingsStatus: [{ month: S }], indiaExpenses: [{ name: S }],
      loanTransactions: [{ name: S }], homeLoan: { loanName: S, loanPrincipal: 987654 }, constructionTransactions: [{ type: S }],
      constructionSummary: { amountToBePaid: 555555 }, emiSchedule: [{ month: S }], actualExpenses: [{ name: S }], budgetLimits: [{ id: S }], budgetAlerts: [{ id: S }],
      todos: [{ id: S, name: S }], personalInfo: [{ id: S }], credentials: [{ id: S }], fitnessEntries: [{ id: S }], notes: [{ id: S, title: S }],
      events: [{ id: S, title: S }], workoutPlans: [{ id: S }], walkSessions: [{ id: S }], fitnessLog: { [S]: {} },
      someFutureField: S, pinHash: S, recoveryEmail: S,
      settings: {
        eurToInrRate: 2, displayCurrency: 'USD', baseCurrencyCode: 'USD', secondaryCurrencyCode: 'EUR', locale: 'nl',
        regions: [{ id: 'r1', name: 'Belgium', extra: S }], setupCompleted: false, userName: S, nickname: S, email: S, phone: S, address: S,
        appName: S, users: [{ username: S, pinHash: S }], profilePictureFilename: S, profilePictureBase64: S,
        configDropdowns: { familyMembers: [S], benefitTypes: [S], noteCategories: [S], todoCategories: [S], expenseCategories: [S], credentialTypes: [S], personalInfoTypes: [S], fitnessFields: [S], customCostCategories: [{ name: S }] },
        expenseGroups: [{ id: S }], expenseGroupsMigrated: true, expenseDueDay: 9, fitness: { name: S }, plannerAutoArchiveDays: 7, secretToken: S,
      },
    } as unknown as AppData;
    const demo = buildDemoData(loaded, new Date(2031, 4, 15));
    const json = JSON.stringify(demo);
    expect(json).not.toContain(S);
    ['777777', '888888', '123456789', '987654', '555555'].forEach((n) => expect(json).not.toContain(n));
    expect(demo.settings.baseCurrencyCode).toBe('EUR');
    expect(demo.settings.locale).toBe('nl');
    expect(demo.settings.regions).toEqual([{ id: 'region1', name: 'Belgium' }]);
    expect(Object.keys(demo)).not.toContain('someFutureField');
  });
});

describe('demo goals', () => {
  const now = new Date(2031, 4, 15);
  const demo = buildDemoData(null, now);
  it('includes a fitness and a personal goal relative to the date, never real data', () => {
    expect(demo.goals?.map((g) => g.area)).toEqual(['fitness', 'personal']);
    expect(demo.goals?.[1].category).toBe('Growth');
    expect(demo.goals?.[1].horizon).toBe('long-term');
    expect(demo.goals?.[1].targetDate).toBe('2033-05-15');
    expect(demo.goals?.[0].steps?.[0].ym).toBe('2031-05');
  });
  it('replaces the real goals and typed savings amounts', () => {
    const withReal = buildDemoData({ goals: [{ id: 'r', title: 'Secret', area: 'personal', isAchieved: false }], canSave: { '2031-01': 5 } } as unknown as AppData, now);
    expect(JSON.stringify(withReal)).not.toContain('Secret');
    expect(withReal.canSave).toEqual({});
  });
});
