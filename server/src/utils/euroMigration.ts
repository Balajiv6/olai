/**
 * Server copy of `client/src/utils/euroMigration.ts` (the two packages share no code): keep both in step.
 * Euro-only migration. Older documents (and old backups) can hold a secondary region in a second currency: an
 * `indiaExpenses` list, a rate (`settings.eurToInrRate`, secondary = base x rate), savings goals in another currency
 * and a loan that lives in the secondary region. The app is now euro only, so all of that is converted into base
 * (euro) records once. Nothing is dropped silently:
 *  - every converted record keeps a `migratedFrom` tag with the original amount, currency and rate;
 *  - with a missing, zero or invalid rate the amount is kept as is and tagged `needsReview` so the user can fix it
 *    (never a division by zero);
 *  - the run is idempotent: the secondary list is cleared and `settings.schemaVersion` is stamped, so a second run
 *    (or importing the same backup again) changes nothing.
 * Pure functions, no React, no mutation of the input.
 */

/** The only currency and region of the app. */
export const APP_CURRENCY = 'EUR';
export const APP_REGION = 'Belgium';
/** Documents with `settings.schemaVersion >= EURO_SCHEMA_VERSION` have been through this migration. */
export const EURO_SCHEMA_VERSION = 2;

/** Currency, region and version fields of a fresh euro-only document. */
export const euroSettingsDefaults = () => ({
  displayCurrency: APP_CURRENCY,
  baseCurrencyCode: APP_CURRENCY,
  regions: [{ id: 'region1', name: APP_REGION }],
  setupCompleted: false,
  schemaVersion: EURO_SCHEMA_VERSION,
});

type Doc = Record<string, any>;
type Expense = Record<string, any>;
type SavingsGoal = Record<string, any>;
interface MigratedFrom { currency: string; amount: number; rate?: number; needsReview?: boolean }

export interface EuroMigration<T> {
  data: T;
  /** True when anything was converted, cleared or normalised (the caller then persists the result). */
  changed: boolean;
  /** Records kept unconverted because the rate was missing or invalid. */
  needsReview: number;
  /** The secondary list was left alone because the document holds no `expenses` list to merge it into (partial backup). */
  deferred: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const validRate = (r: unknown): r is number => typeof r === 'number' && Number.isFinite(r) && r > 0;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Amount in the base currency; the caller guarantees a valid rate. */
const toBase = (amount: number, rate: number) => round2(amount / rate);

/** Scales every listed numeric key of an object (missing and non-numeric keys are left alone). */
function scaleKeys<T extends Record<string, any>>(obj: T, keys: readonly string[], rate: number): T {
  const out: Record<string, any> = { ...obj };
  for (const k of keys) if (num(out[k])) out[k] = toBase(out[k], rate);
  return out as T;
}

const LOAN_KEYS = ['loanPrincipal', 'loanSanctioned', 'prepaymentAmount', 'emiAmount', 'emiInRupees'] as const;
const PROPERTY_KEYS = [
  'guidedValuePerSqft', 'promoterValuePerSqft', 'loanConstructionEstimation', 'actualConstructionEstimation', 'additionalLoanAmount', 'amountForGoldLoan',
  'amountReleasedForPlot', 'extraAmountPaidForLand', 'extraCostRegistration', 'totalCostForPlot', 'loanAmountInLock', 'amountPaidFromLoan',
  'extraCostConstruction', 'totalConstructionCost', 'possibleExtraWeatherTail', 'possibleExtraInterior', 'totalProjectCost', 'totalInteriorCost',
] as const;
const SCHEDULE_KEYS = [
  'principalAmount', 'emiAmount', 'interestPaid', 'principlePaid', 'closingBalance', 'closingBalanceWithPayment', 'interestPaidSoFar',
  'preclosureAmount', 'principalPaidSoFar', 'partClosure',
] as const;

const scaleSchedule = (rows: unknown, rate: number) => (Array.isArray(rows) ? rows.map((r) => (r && typeof r === 'object' ? scaleKeys(r, SCHEDULE_KEYS, rate) : r)) : rows);
const scaleSubCosts = (rows: unknown, rate: number) => (Array.isArray(rows) ? rows.map((r) => (r && typeof r === 'object' ? scaleKeys(r, ['amount'], rate) : r)) : rows);

function scaleLoan(loan: Record<string, any>, rate: number): Record<string, any> {
  let out = scaleKeys(loan, LOAN_KEYS, rate);
  if (loan.propertyLoan && typeof loan.propertyLoan === 'object') {
    out.propertyLoan = scaleKeys(loan.propertyLoan, PROPERTY_KEYS, rate);
    for (const k of ['plotSubCosts', 'constructionSubCosts', 'interiorCosts']) if (k in loan.propertyLoan) out.propertyLoan[k] = scaleSubCosts(loan.propertyLoan[k], rate);
    out.propertyLoan = scaleKeys(out.propertyLoan, ['emiInRupees'], rate);
  }
  if (loan.loanProfiles && typeof loan.loanProfiles === 'object') {
    out.loanProfiles = Object.fromEntries(Object.entries(loan.loanProfiles).map(([name, p]: [string, any]) => {
      if (!p || typeof p !== 'object') return [name, p];
      const sp = scaleKeys(p, LOAN_KEYS, rate);
      if ('emiSchedule' in p) sp.emiSchedule = scaleSchedule(p.emiSchedule, rate);
      return [name, sp];
    }));
  }
  return out;
}

/** Base-currency settings: always EUR / Belgium, no secondary currency and no rate; legacy keys are removed. */
function normaliseSettings(settings: Record<string, any>): Record<string, any> {
  const { eurToInrRate: _rate, secondaryCurrencyCode: _second, ...rest } = settings;
  const first = Array.isArray(settings.regions) && settings.regions[0] && typeof settings.regions[0].id === 'string' ? settings.regions[0].id : 'region1';
  return {
    ...rest,
    baseCurrencyCode: APP_CURRENCY,
    displayCurrency: APP_CURRENCY,
    regions: [{ id: first, name: APP_REGION }],
    schemaVersion: EURO_SCHEMA_VERSION,
  };
}

/** True when the loan lives in the secondary region (same rule the loan page used: any region other than the first). */
function loanIsSecondary(loan: Record<string, any> | undefined, regions: { name: string }[] | undefined, secondary: string | undefined, base: string | undefined): boolean {
  if (!loan || !secondary || secondary === base || (regions || []).length < 2) return false;
  return regions!.findIndex((r) => r.name === loan.loanRegion) !== 0;
}

/**
 * Converts a (possibly partial) document to euro only. Returns the same object when there is nothing to do.
 * `settings.schemaVersion` is stamped only when the document carries settings, so a partial backup without
 * settings never claims to be migrated.
 */
export function migrateToEuroOnly<T extends Doc>(input: T): EuroMigration<T> {
  const settings = input.settings as Record<string, any> | undefined;
  const region2 = Array.isArray(input.indiaExpenses) ? input.indiaExpenses : [];
  const versioned = typeof settings?.schemaVersion === 'number' && settings.schemaVersion >= EURO_SCHEMA_VERSION;
  const rateRaw = settings?.eurToInrRate;
  const rate = validRate(rateRaw) ? rateRaw : null;
  const secondary: string | undefined = settings?.secondaryCurrencyCode || undefined;
  const base: string | undefined = settings?.baseCurrencyCode || undefined;
  const hasExpenses = Array.isArray(input.expenses);

  const goalsToConvert = (Array.isArray(input.savingsGoals) ? input.savingsGoals : [])
    .filter((g: SavingsGoal) => !!g && !g.migratedFrom && !!secondary && secondary !== base && g.currency === secondary);
  const loanConverts = !versioned && loanIsSecondary(input.homeLoan as any, settings?.regions, secondary, base) && !(input.homeLoan as any)?.migratedFrom;

  const nothingToDo = region2.length === 0 && goalsToConvert.length === 0 && !loanConverts && (versioned || !settings);
  if (nothingToDo) return { data: input, changed: false, needsReview: 0, deferred: false };

  const out: Record<string, any> = { ...input };
  let needsReview = 0;
  let deferred = false;

  // 1. Secondary-region expenses into the main list (merged by name so the combined planned amount is unchanged).
  if (region2.length > 0) {
    if (!hasExpenses) {
      deferred = true;
    } else {
      const periodIds: string[] = Array.isArray(input.expensePeriods) ? input.expensePeriods.map((p: any) => p.id).filter((id: unknown) => typeof id === 'string') : [];
      const list: Expense[] = (input.expenses as Expense[]).map((e) => ({ ...e }));
      for (const r of region2) {
        if (!r || typeof r.name !== 'string' || !num(r.amount)) continue;
        const converted = rate ? toBase(r.amount, rate) : r.amount;
        if (!rate) needsReview += 1;
        const tag: MigratedFrom = { currency: secondary || '', amount: r.amount, ...(rate ? { rate } : {}), ...(rate ? {} : { needsReview: true }) };
        const idx = list.findIndex((e) => e.name === r.name);
        if (idx >= 0) {
          const e = list[idx];
          const keys = Object.keys(e.amounts || {});
          const amounts: Record<string, number> = { ...(e.amounts || {}) };
          if (keys.length === 0) amounts.default = converted;
          else for (const k of keys) amounts[k] = round2((amounts[k] || 0) + converted);
          list[idx] = { ...e, amounts, migratedFrom: e.migratedFrom ? { ...e.migratedFrom, amount: e.migratedFrom.amount + r.amount, ...(rate ? {} : { needsReview: true }) } : tag, ...(r.groupId && !e.groupId ? { groupId: r.groupId } : {}) };
        } else {
          const amounts: Record<string, number> = { default: converted };
          for (const id of periodIds) amounts[id] = converted;
          list.push({ name: r.name, amounts, source: r.source || 'salary', ...(r.funding ? { funding: r.funding } : {}), ...(r.groupId ? { groupId: r.groupId } : {}), migratedFrom: tag });
        }
      }
      out.expenses = list;
      out.indiaExpenses = [];
    }
  }

  // 2. Savings goals in another currency.
  if (goalsToConvert.length > 0) {
    out.savingsGoals = (input.savingsGoals as SavingsGoal[]).map((g) => {
      if (!goalsToConvert.includes(g)) return g;
      const tag: MigratedFrom = { currency: g.currency, amount: g.targetAmount, ...(rate ? { rate } : { needsReview: true }) };
      if (!rate) { needsReview += 1; return { ...g, currency: APP_CURRENCY, migratedFrom: tag }; }
      const plan = (rows: SavingsGoal['monthlyPlan']) => (Array.isArray(rows) ? rows.map((m) => ({ ...m, amount: toBase(m.amount, rate) })) : rows);
      return {
        ...g, currency: APP_CURRENCY, migratedFrom: tag,
        targetAmount: toBase(g.targetAmount, rate), remainingAmount: toBase(g.remainingAmount, rate), amountSavedSoFar: toBase(g.amountSavedSoFar, rate),
        monthlyPlan: plan(g.monthlyPlan), actualPlan: plan(g.actualPlan),
      };
    });
  }

  // 3. A loan that lives in the secondary region (and its transactions / schedule).
  if (loanConverts) {
    const loan = input.homeLoan as Record<string, any>;
    const tag: MigratedFrom = { currency: secondary!, amount: num(loan.loanPrincipal) ? loan.loanPrincipal : (loan.loanSanctioned ?? 0), ...(rate ? { rate } : { needsReview: true }) };
    if (!rate) {
      needsReview += 1;
      out.homeLoan = { ...loan, migratedFrom: tag };
    } else {
      out.homeLoan = { ...scaleLoan(loan, rate), migratedFrom: tag };
      if (Array.isArray(input.emiSchedule)) out.emiSchedule = scaleSchedule(input.emiSchedule, rate);
      if (Array.isArray(input.loanTransactions)) out.loanTransactions = input.loanTransactions.map((t: any) => (t && typeof t === 'object' ? scaleKeys(t, ['amount'], rate) : t));
      if (Array.isArray(input.constructionTransactions)) out.constructionTransactions = input.constructionTransactions.map((t: any) => (t && typeof t === 'object' ? scaleKeys(t, ['amount'], rate) : t));
    }
  }

  // 4. Settings: EUR / Belgium, version stamp, legacy keys removed (not when the secondary list had to wait).
  if (settings && !deferred) out.settings = normaliseSettings(settings);

  return { data: out as T, changed: true, needsReview, deferred };
}
