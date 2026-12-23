import { migrateToEuroOnly, euroSettingsDefaults, EURO_SCHEMA_VERSION } from './euroMigration';

const doc = (over: Record<string, unknown> = {}) => ({
  expenses: [{ name: 'Rent', amounts: { default: 100 }, source: 'salary' }],
  expensePeriods: [{ id: 'p1', name: 'P1' }],
  indiaExpenses: [{ name: 'Care', amount: 900, source: 'salary' }],
  settings: { eurToInrRate: 90, secondaryCurrencyCode: 'INR', baseCurrencyCode: 'EUR', regions: [{ id: 'a', name: 'Belgium' }, { id: 'b', name: 'India' }] },
  ...over,
});

describe('server migrateToEuroOnly', () => {
  it('converts with a valid rate and is idempotent', () => {
    const a = migrateToEuroOnly(doc());
    expect(a.changed).toBe(true);
    expect(a.data.indiaExpenses).toEqual([]);
    expect(a.data.expenses.find((e: any) => e.name === 'Care')).toMatchObject({ amounts: { default: 10, p1: 10 }, migratedFrom: { amount: 900, rate: 90 } });
    const b = migrateToEuroOnly(a.data);
    expect(b.changed).toBe(false);
    expect(b.data).toBe(a.data);
  });

  it.each([undefined, 0, -1, NaN, 'x'])('keeps the amount and flags it for rate %s', (rate) => {
    const d = doc();
    (d.settings as any).eurToInrRate = rate;
    const r = migrateToEuroOnly(d);
    expect(r.needsReview).toBe(1);
    expect(r.data.expenses.find((e: any) => e.name === 'Care')).toMatchObject({ amounts: { default: 900 }, migratedFrom: { needsReview: true } });
  });

  it('defers a secondary list when there is no expenses list, and leaves documents without settings alone', () => {
    const deferred = migrateToEuroOnly({ indiaExpenses: [{ name: 'x', amount: 1 }], settings: doc().settings });
    expect(deferred.deferred).toBe(true);
    expect(deferred.data.indiaExpenses).toHaveLength(1);
    const plain = { expenses: [] };
    expect(migrateToEuroOnly(plain).data).toBe(plain);
  });

  it('does not mutate the input and exposes the euro defaults', () => {
    const d = doc();
    const frozen = JSON.stringify(d);
    migrateToEuroOnly(d);
    expect(JSON.stringify(d)).toBe(frozen);
    expect(euroSettingsDefaults()).toMatchObject({ baseCurrencyCode: 'EUR', displayCurrency: 'EUR', schemaVersion: EURO_SCHEMA_VERSION });
  });
});
