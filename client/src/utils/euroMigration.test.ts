import { describe, it, expect } from 'vitest';
import { APP_CURRENCY, APP_REGION, EURO_SCHEMA_VERSION, euroSettingsDefaults, migrateToEuroOnly } from './euroMigration';
import { monthPlanSpent } from './expensesView';
import { monthlySavingsCapacity } from './savingsPlan';
import { sanitizeBackup } from './importSanitize';
import { withEuroSchema } from './exportData';
import { buildDemoData } from './demoData';
import type { AppData, Expense } from '../types';

const exp = (name: string, amount: number): Expense => ({ name, amounts: { default: amount, period1: amount }, source: 'salary' });

/** An old two-region document: Belgium (EUR) + India (INR) at 90 INR per EUR. */
const oldDoc = (over: Record<string, unknown> = {}) => ({
  income: [{ name: 'Job', salary: 3000, benefits: [{ type: 'Food Card', amount: 200 }] }],
  expenses: [exp('Rent', 1000), exp('Food', 300)],
  expensePeriods: [{ id: 'period1', name: 'Period 1' }],
  activePeriodId: 'period1',
  indiaExpenses: [{ name: 'Food', amount: 900, source: 'both' }, { name: 'Temple', amount: 450, source: 'salary', groupId: 'support' }],
  actualExpenses: [],
  savingsGoals: [],
  settings: { eurToInrRate: 90, displayCurrency: 'INR', baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', regions: [{ id: 'a', name: 'Belgium' }, { id: 'b', name: 'India' }], setupCompleted: true, users: [], configDropdowns: {} },
  ...over,
});

describe('migrateToEuroOnly: expenses', () => {
  it('converts the secondary list with a valid rate (base = secondary / rate), merges by name and clears the list', () => {
    const { data, changed, needsReview } = migrateToEuroOnly(oldDoc() as never);
    expect(changed).toBe(true);
    expect(needsReview).toBe(0);
    expect(data.indiaExpenses).toEqual([]);
    const food = data.expenses!.find((e) => e.name === 'Food')!;
    expect(food.amounts).toEqual({ default: 310, period1: 310 });
    expect(food.migratedFrom).toEqual({ currency: 'INR', amount: 900, rate: 90 });
    const temple = data.expenses!.find((e) => e.name === 'Temple')!;
    expect(temple).toMatchObject({ amounts: { default: 5, period1: 5 }, source: 'salary', groupId: 'support', migratedFrom: { currency: 'INR', amount: 450, rate: 90 } });
    // the untouched base record stays untouched
    expect(data.expenses!.find((e) => e.name === 'Rent')).toEqual(exp('Rent', 1000));
  });

  it('keeps the planned total identical to the old two-region calculation', () => {
    const doc = oldDoc();
    const oldPlanned = 1000 + 300 + 900 / 90 + 450 / 90; // base + secondary converted by the rate
    const { data } = migrateToEuroOnly(doc as never);
    expect(monthPlanSpent(data.expenses!, [], 'June 2026').planned).toBe(oldPlanned);
    // savings capacity (period key) is the same as income minus the old region 1 + region 2/rate
    expect(monthlySavingsCapacity(data as never)).toBe(3200 - oldPlanned);
  });

  it('keeps the amount unchanged and flags it when the rate is missing', () => {
    const doc = oldDoc();
    delete (doc.settings as Record<string, unknown>).eurToInrRate;
    const { data, needsReview } = migrateToEuroOnly(doc as never);
    expect(needsReview).toBe(2);
    expect(data.indiaExpenses).toEqual([]);
    expect(data.expenses!.find((e) => e.name === 'Temple')).toMatchObject({ amounts: { default: 450 }, migratedFrom: { amount: 450, needsReview: true } });
    expect(data.expenses!.find((e) => e.name === 'Food')!.amounts.default).toBe(1200);
  });

  it.each([0, -5, NaN, Infinity, '90'])('never divides by an invalid rate (%s)', (bad) => {
    const doc = oldDoc();
    (doc.settings as Record<string, unknown>).eurToInrRate = bad;
    const { data, needsReview } = migrateToEuroOnly(doc as never);
    expect(needsReview).toBe(2);
    const temple = data.expenses!.find((e) => e.name === 'Temple')!;
    expect(temple.amounts.default).toBe(450);
    expect(Number.isFinite(temple.amounts.default)).toBe(true);
    expect(temple.migratedFrom?.needsReview).toBe(true);
  });

  it('is idempotent: a second run (and a run on the saved result) changes nothing', () => {
    const first = migrateToEuroOnly(oldDoc() as never);
    const second = migrateToEuroOnly(first.data);
    expect(second.changed).toBe(false);
    expect(second.data).toBe(first.data);
    // even if a stale copy sneaks the version stamp away, the cleared list means nothing is added twice
    const stale = { ...first.data, settings: { ...first.data.settings!, schemaVersion: undefined } };
    const third = migrateToEuroOnly(stale as never);
    expect(third.data.expenses).toEqual(first.data.expenses);
  });

  it('does not mutate its input', () => {
    const doc = oldDoc();
    const frozen = JSON.stringify(doc);
    migrateToEuroOnly(doc as never);
    expect(JSON.stringify(doc)).toBe(frozen);
  });

  it('leaves euro-only data untouched except for the settings stamp, and never re-stamps a migrated document', () => {
    const doc = oldDoc({ indiaExpenses: [] });
    const { data, changed } = migrateToEuroOnly(doc as never);
    expect(changed).toBe(true);
    expect(data.expenses).toBe(doc.expenses);
    expect(migrateToEuroOnly(data).changed).toBe(false);
  });

  it('defers the secondary list when a partial backup has no expenses to merge into', () => {
    const partial = { indiaExpenses: [{ name: 'Temple', amount: 90, source: 'salary' }], settings: oldDoc().settings };
    const { data, deferred } = migrateToEuroOnly(partial as never);
    expect(deferred).toBe(true);
    expect(data.indiaExpenses).toHaveLength(1);
    expect((data.settings as Record<string, unknown>).eurToInrRate).toBe(90);
  });

  it('returns a document with no settings and no legacy data as is', () => {
    const doc = { expenses: [exp('Rent', 5)] };
    const r = migrateToEuroOnly(doc as never);
    expect(r.changed).toBe(false);
    expect(r.data).toBe(doc);
  });
});

describe('migrateToEuroOnly: settings, goals and loans', () => {
  it('normalises settings to EUR / Belgium, stamps the version and drops the secondary fields', () => {
    const { data } = migrateToEuroOnly(oldDoc() as never);
    expect(data.settings).toMatchObject({ baseCurrencyCode: APP_CURRENCY, displayCurrency: APP_CURRENCY, schemaVersion: EURO_SCHEMA_VERSION, regions: [{ id: 'a', name: APP_REGION }], setupCompleted: true });
    expect(data.settings).not.toHaveProperty('eurToInrRate');
    expect(data.settings).not.toHaveProperty('secondaryCurrencyCode');
  });

  it('converts savings goals held in the secondary currency and leaves euro goals alone', () => {
    const goals = [
      { id: 'g1', title: 'House', currency: 'INR', targetAmount: 9000, remainingAmount: 8100, amountSavedSoFar: 900, monthlyPlan: [{ month: '2030-04-01', amount: 900 }], actualPlan: [{ month: '2030-04-01', amount: 450 }], priority: 1, isAchieved: false },
      { id: 'g2', title: 'Trip', currency: 'EUR', targetAmount: 500, remainingAmount: 500, amountSavedSoFar: 0, monthlyPlan: [], actualPlan: [], priority: 2, isAchieved: false },
    ];
    const { data } = migrateToEuroOnly(oldDoc({ savingsGoals: goals }) as never);
    expect(data.savingsGoals![0]).toMatchObject({ currency: 'EUR', targetAmount: 100, remainingAmount: 90, amountSavedSoFar: 10, monthlyPlan: [{ month: '2030-04-01', amount: 10 }], actualPlan: [{ amount: 5 }], migratedFrom: { currency: 'INR', amount: 9000, rate: 90 } });
    expect(data.savingsGoals![1]).toBe(goals[1]);
  });

  it('keeps a secondary-currency goal as is and flags it when the rate is invalid', () => {
    const doc = oldDoc({ savingsGoals: [{ id: 'g1', title: 'House', currency: 'INR', targetAmount: 9000, remainingAmount: 9000, amountSavedSoFar: 0, monthlyPlan: [], actualPlan: [], priority: 1, isAchieved: false }] });
    (doc.settings as Record<string, unknown>).eurToInrRate = 0;
    const { data, needsReview } = migrateToEuroOnly(doc as never);
    expect(needsReview).toBe(3);
    expect(data.savingsGoals![0]).toMatchObject({ currency: 'EUR', targetAmount: 9000, migratedFrom: { needsReview: true, amount: 9000 } });
  });

  const loanDoc = (loanRegion: string) => oldDoc({
    indiaExpenses: [],
    homeLoan: { loanPrincipal: 9000000, loanSanctioned: 9000000, annualInterestRate: 0.09, loanRegion, emiAmount: 90000, propertyLoan: { totalProjectCost: 18000000, plotAreaSqft: 1200, plotSubCosts: [{ name: 'Land', amount: 900000 }], emiInEuro: 1000 }, loanProfiles: { 'Home Loan': { loanPrincipal: 9000000, emiInRupees: 90000, emiSchedule: [{ month: 'Jan 2030', emiAmount: 90000, closingBalance: 8900000, partClosure: null, paid: false }] } } },
    emiSchedule: [{ month: 'Jan 2030', principalAmount: 9000000, emiAmount: 90000, interestPaid: 67500, principlePaid: 22500, closingBalance: 8977500, partClosure: null, paid: true }],
    loanTransactions: [{ description: 'x', amount: 900, toAccount: 'a', date: '2030-01-01' }],
  });

  it('scales a loan that lives in the secondary region (amounts, schedule, transactions) but not rates, sqft or euro fields', () => {
    const { data } = migrateToEuroOnly(loanDoc('India') as never);
    const loan = data.homeLoan as unknown as Record<string, any>;
    expect(loan).toMatchObject({ loanPrincipal: 100000, loanSanctioned: 100000, emiAmount: 1000, annualInterestRate: 0.09, migratedFrom: { currency: 'INR', amount: 9000000, rate: 90 } });
    expect(loan.propertyLoan).toMatchObject({ totalProjectCost: 200000, plotAreaSqft: 1200, emiInEuro: 1000, plotSubCosts: [{ name: 'Land', amount: 10000 }] });
    expect(loan.loanProfiles['Home Loan']).toMatchObject({ loanPrincipal: 100000, emiInRupees: 1000 });
    expect(loan.loanProfiles['Home Loan'].emiSchedule[0]).toMatchObject({ emiAmount: 1000, closingBalance: 98888.89, partClosure: null, paid: false });
    expect(data.emiSchedule![0]).toMatchObject({ principalAmount: 100000, emiAmount: 1000, interestPaid: 750, principlePaid: 250, paid: true });
    expect(data.loanTransactions![0].amount).toBe(10);
  });

  it('leaves a loan in the first (base) region alone, and a loan is converted only once', () => {
    const base = loanDoc('Belgium');
    const { data } = migrateToEuroOnly(base as never);
    expect((data.homeLoan as unknown as Record<string, unknown>).loanPrincipal).toBe(9000000);
    const once = migrateToEuroOnly(loanDoc('India') as never).data;
    expect(migrateToEuroOnly(once).data.homeLoan).toBe(once.homeLoan);
  });

  it('keeps a secondary-region loan unconverted and flagged without a rate', () => {
    const doc = loanDoc('India');
    delete (doc.settings as Record<string, unknown>).eurToInrRate;
    const { data, needsReview } = migrateToEuroOnly(doc as never);
    expect(needsReview).toBe(1);
    expect(data.homeLoan).toMatchObject({ loanPrincipal: 9000000, migratedFrom: { needsReview: true } });
  });
});

describe('old backups, exports and demo data', () => {
  it('importing an old backup file converts it (sanitizeBackup) and reports unconverted records', () => {
    const clean = sanitizeBackup(oldDoc())!;
    expect(clean.needsReview).toBe(0);
    expect(clean.data.indiaExpenses).toEqual([]);
    expect(clean.counts.indiaExpenses).toBe(0);
    expect(clean.data.expenses!.find((e) => e.name === 'Food')!.amounts.default).toBe(310);
    expect(clean.data.settings).toMatchObject({ baseCurrencyCode: 'EUR', schemaVersion: EURO_SCHEMA_VERSION });

    const noRate = oldDoc();
    delete (noRate.settings as Record<string, unknown>).eurToInrRate;
    expect(sanitizeBackup(noRate)!.needsReview).toBe(2);
  });

  it('importing the same old backup twice never adds anything twice', () => {
    const a = sanitizeBackup(oldDoc())!.data;
    const b = sanitizeBackup(oldDoc())!.data;
    expect(a).toEqual(b);
    const reimported = sanitizeBackup({ ...a })!.data;
    expect(reimported.expenses).toEqual(a.expenses);
  });

  it('an old backup with only a secondary list keeps it for the confirm step instead of replacing the stored expenses', () => {
    const clean = sanitizeBackup({ indiaExpenses: [{ name: 'Temple', amount: 90, source: 'salary' }], settings: oldDoc().settings })!;
    expect(clean.data.indiaExpenses).toHaveLength(1);
    expect(clean.data.expenses).toBeUndefined();
  });

  it('new exports carry the schema version and none of the secondary fields', () => {
    const out = withEuroSchema(oldDoc() as never) as unknown as Record<string, any>;
    expect(out).not.toHaveProperty('indiaExpenses');
    expect(out.settings).not.toHaveProperty('eurToInrRate');
    expect(out.settings).not.toHaveProperty('secondaryCurrencyCode');
    expect(out.settings).toMatchObject({ schemaVersion: EURO_SCHEMA_VERSION, baseCurrencyCode: 'EUR', displayCurrency: 'EUR' });
    // and an export imports back without any conversion
    expect(migrateToEuroOnly(out).changed).toBe(false);
  });

  it('demo data is already euro only and needs no migration', () => {
    const demo = buildDemoData(oldDoc() as unknown as AppData, new Date(2031, 4, 15));
    expect(demo.settings.schemaVersion).toBe(EURO_SCHEMA_VERSION);
    expect(migrateToEuroOnly(demo).changed).toBe(false);
  });

  it('fresh documents start in euro / Belgium with the version stamp', () => {
    expect(euroSettingsDefaults()).toEqual({ displayCurrency: 'EUR', baseCurrencyCode: 'EUR', regions: [{ id: 'region1', name: 'Belgium' }], setupCompleted: false, schemaVersion: EURO_SCHEMA_VERSION });
  });
});
