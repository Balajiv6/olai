import { describe, it, expect } from 'vitest';
import type { AppData } from '../types';
import { MODULES, disabledRoutes, getModule, hasLoanData, isModuleEnabled, isModuleOn, isRouteDisabled, migrateModules, sanitizeModules } from './modules';

const doc = (over: Record<string, unknown> = {}, modules?: Record<string, boolean>) =>
  ({ homeLoan: {}, emiSchedule: [], loanTransactions: [], constructionTransactions: [], settings: { modules }, ...over }) as unknown as AppData;
const withLoan = { homeLoan: { loanPrincipal: 100000 } };

describe('registry', () => {
  it('lists loans as optional, off by default, owning /loans', () => {
    expect(MODULES.map((m) => m.id)).toEqual(['loans']);
    expect(getModule('loans')).toMatchObject({ defaultEnabled: false, routes: ['/loans'] });
    expect(getModule('nope')).toBeUndefined();
  });
});

describe('isModuleEnabled', () => {
  it('uses the default, the explicit flag, and treats unknown ids as off', () => {
    expect(isModuleEnabled(undefined, 'loans')).toBe(false);
    expect(isModuleEnabled({ modules: {} }, 'loans')).toBe(false);
    expect(isModuleEnabled({ modules: { loans: true } }, 'loans')).toBe(true);
    expect(isModuleEnabled({ modules: { loans: false } }, 'loans')).toBe(false);
    expect(isModuleEnabled({ modules: { ghost: true } }, 'ghost')).toBe(false);
  });
});

describe('hasLoanData', () => {
  it('detects loan, EMI and transaction data and ignores an empty document', () => {
    expect(hasLoanData(null)).toBe(false);
    expect(hasLoanData(doc())).toBe(false);
    expect(hasLoanData(doc(withLoan))).toBe(true);
    expect(hasLoanData(doc({ homeLoan: { loanSanctioned: 5 } }))).toBe(true);
    expect(hasLoanData(doc({ emiSchedule: [{}] }))).toBe(true);
    expect(hasLoanData(doc({ loanTransactions: [{}] }))).toBe(true);
    expect(hasLoanData(doc({ constructionTransactions: [{}] }))).toBe(true);
  });
});

describe('migration', () => {
  it('new user: off', () => expect(isModuleOn(doc(), 'loans')).toBe(false));
  it('existing data with loans and no flag: on', () => expect(isModuleOn(doc(withLoan), 'loans')).toBe(true));
  it('explicit false wins over data', () => expect(isModuleOn(doc(withLoan, { loans: false }), 'loans')).toBe(false));
  it('explicit true on an empty document: on', () => expect(isModuleOn(doc({}, { loans: true }), 'loans')).toBe(true));
  it('unknown module and missing data are off', () => {
    expect(isModuleOn(doc(withLoan), 'ghost')).toBe(false);
    expect(isModuleOn(null, 'loans')).toBe(false);
  });
  it('migrateModules persists the flag once, and not for new users, explicit flags or documents without settings', () => {
    const m = migrateModules(doc(withLoan));
    expect(m.changed).toBe(true);
    expect(m.data.settings.modules).toEqual({ loans: true });
    expect(migrateModules(m.data).changed).toBe(false);
    expect(migrateModules(doc()).changed).toBe(false);
    expect(migrateModules(doc(withLoan, { loans: false })).changed).toBe(false);
    expect(migrateModules({ homeLoan: withLoan.homeLoan } as Partial<AppData>).changed).toBe(false);
  });
});

describe('routes', () => {
  it('lists and matches the routes of disabled modules only', () => {
    expect(disabledRoutes(doc())).toEqual(['/loans']);
    expect(disabledRoutes(doc(withLoan))).toEqual([]);
    expect(isRouteDisabled(doc(), '/loans')).toBe(true);
    expect(isRouteDisabled(doc(), '/loans/x')).toBe(true);
    expect(isRouteDisabled(doc(), '/loansx')).toBe(false);
    expect(isRouteDisabled(doc(withLoan), '/loans')).toBe(false);
  });
});

describe('sanitizeModules', () => {
  it('keeps booleans for known ids only', () => {
    expect(sanitizeModules({ loans: true, ghost: true, __proto__: { x: 1 } })).toEqual({ loans: true });
    expect(sanitizeModules({ loans: 'yes' })).toBeUndefined();
    expect(sanitizeModules([true])).toBeUndefined();
    expect(sanitizeModules(null)).toBeUndefined();
  });
});
