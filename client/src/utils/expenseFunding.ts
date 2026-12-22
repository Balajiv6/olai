import type { Expense, FundingShare, Income, RegionExpense } from '../types';
import type { MonthRow } from './expensesView';

/** Key of the salary pool in allocations and source lines. */
export const SALARY_KEY = 'salary';

const norm = (s: string): string => s.trim().toLowerCase();

/** Key of a benefit pool (case-insensitive on the type name). */
export const benefitKey = (type: string): string => `benefit:${norm(type)}`;

/** Key of the pool a share draws from. */
export const shareKey = (s: FundingShare): string => (s.benefit && s.benefit.trim() ? benefitKey(s.benefit) : SALARY_KEY);

/** What an expense spends in the month: the entered actual when the month has actuals, else the plan (sums to `summarize().effectiveSpent`). */
export const rowSpent = (r: MonthRow, monthHasActuals: boolean): number => (monthHasActuals ? (r.actual ?? 0) : r.planned);

/** Distinct benefit types of the income list, in order of first appearance. */
export function benefitTypesOf(income: Income[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of income) {
    for (const b of i.benefits || []) {
      const k = norm(b.type || '');
      if (k && !seen.has(k)) { seen.add(k); out.push(b.type.trim()); }
    }
  }
  return out;
}

/** Shares that a legacy `source` stands for when an expense has no `funding` detail: benefits = the first benefit, both = half and half. */
export function impliedShares(source: Expense['source'] | undefined, benefitTypes: string[]): FundingShare[] {
  const first = benefitTypes[0];
  if (!first) return [];
  if (source === 'foodCard') return [{ benefit: first, percent: 100 }];
  if (source === 'both') return [{ benefit: first, percent: 50 }];
  return [];
}

/** Shares of one expense: its own `funding`, else its legacy source, else the category default, else salary (no shares). */
export function resolveShares(
  own: { funding?: FundingShare[]; source?: Expense['source'] },
  groupFunding: FundingShare[] | undefined,
  benefitTypes: string[],
): FundingShare[] {
  if (own.funding !== undefined) return own.funding;
  if (own.source && own.source !== 'salary') return impliedShares(own.source, benefitTypes);
  return groupFunding ?? [];
}

/** Legacy `source` label for a set of shares (keeps the old field meaningful). */
export function deriveSource(shares: FundingShare[]): Expense['source'] {
  const benefit = shares.filter((s) => shareKey(s) !== SALARY_KEY);
  if (benefit.length === 0) return 'salary';
  const full = benefit.length === 1 && benefit[0].percent === 100;
  return full ? 'foodCard' : 'both';
}

const cents = (n: number): number => Math.round(n * 100);

/**
 * Splits `total` over funding pools. Percent shares are of the total, amount shares are fixed; each is capped by what is
 * left, in order. The rest is paid from salary, so the values always add up to `total` (to the cent).
 */
export function allocate(total: number, shares: FundingShare[]): Record<string, number> {
  const out: Record<string, number> = {};
  const all = Math.max(0, cents(total));
  let left = all;
  for (const s of shares) {
    const want = typeof s.percent === 'number' ? Math.round((all * Math.min(100, Math.max(0, s.percent))) / 100) : Math.max(0, cents(s.amount ?? 0));
    const take = Math.min(left, want);
    if (take <= 0) continue;
    const k = shareKey(s);
    out[k] = (out[k] ?? 0) + take;
    left -= take;
  }
  if (left > 0) out[SALARY_KEY] = (out[SALARY_KEY] ?? 0) + left;
  for (const k of Object.keys(out)) out[k] = out[k] / 100;
  return out;
}

export interface SourceLine {
  key: string;
  /** Benefit type; undefined = salary. */
  benefit?: string;
  income: number;
  funded: number;
  /** income - funded (negative = the pool is overspent). */
  left: number;
}

/** Income pools: salary first, then one per benefit type (summed over all income sources). */
export function incomePools(income: Income[]): SourceLine[] {
  const lines: SourceLine[] = [{ key: SALARY_KEY, income: income.reduce((s, i) => s + (i.salary || 0), 0), funded: 0, left: 0 }];
  const byKey = new Map<string, SourceLine>();
  for (const i of income) {
    for (const b of i.benefits || []) {
      const type = (b.type || '').trim();
      if (!type) continue;
      const k = benefitKey(type);
      let line = byKey.get(k);
      if (!line) { line = { key: k, benefit: type, income: 0, funded: 0, left: 0 }; byKey.set(k, line); lines.push(line); }
      line.income += b.amount || 0;
    }
  }
  return lines;
}

/**
 * Per income source: income, the expenses funded from it and what is left. Pools with no income that are still funded
 * (a benefit removed from income) are listed too. The funded sum equals the spent sum, so
 * `sum(left) = total income - total spent` (the "Left to save" figure).
 */
export function buildSourceLines(
  income: Income[],
  rows: MonthRow[],
  monthHasActuals: boolean,
  sharesFor: (name: string) => FundingShare[],
): SourceLine[] {
  const lines = incomePools(income);
  const byKey = new Map(lines.map((l) => [l.key, l]));
  for (const r of rows) {
    const shares = sharesFor(r.name);
    const alloc = allocate(rowSpent(r, monthHasActuals), shares);
    for (const [k, v] of Object.entries(alloc)) {
      let line = byKey.get(k);
      if (!line) {
        const label = shares.find((s) => shareKey(s) === k)?.benefit?.trim();
        line = { key: k, benefit: label, income: 0, funded: 0, left: 0 };
        byKey.set(k, line); lines.push(line);
      }
      line.funded += v;
    }
  }
  for (const l of lines) { l.funded = Math.round(l.funded * 100) / 100; l.left = Math.round((l.income - l.funded) * 100) / 100; }
  return lines;
}

/** Share lookup by expense name: own funding or legacy source (region 1 first, then region 2), else the category default. */
export function buildSharesLookup(
  expenses: Expense[],
  region2: RegionExpense[],
  nameToGroup: Record<string, string>,
  groupFunding: Record<string, FundingShare[] | undefined>,
  benefitTypes: string[],
): (name: string) => FundingShare[] {
  return (name) => {
    const e1 = expenses.find((e) => e.name === name);
    const e2 = region2.find((e) => e.name === name);
    const withDetail = [e1, e2].find((e) => e && e.funding !== undefined);
    const nonSalary = [e1, e2].find((e) => e && e.source !== 'salary');
    const own = withDetail ?? nonSalary ?? e1 ?? e2;
    return resolveShares({ funding: own?.funding, source: own?.source }, groupFunding[nameToGroup[name] ?? 'other'], benefitTypes);
  };
}

/** Drops invalid shares: bad numbers, unknown shape, more than 20 entries. `undefined` when the input is not an array. */
export function sanitizeFunding(raw: unknown): FundingShare[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: FundingShare[] = [];
  for (const o of raw.slice(0, 20)) {
    if (!o || typeof o !== 'object') continue;
    const r = o as Record<string, unknown>;
    const benefit = typeof r.benefit === 'string' && r.benefit.trim() ? r.benefit.trim().slice(0, 200) : undefined;
    if (typeof r.percent === 'number' && Number.isFinite(r.percent)) out.push({ ...(benefit ? { benefit } : {}), percent: Math.min(100, Math.max(0, r.percent)) });
    else if (typeof r.amount === 'number' && Number.isFinite(r.amount)) out.push({ ...(benefit ? { benefit } : {}), amount: Math.max(0, r.amount) });
  }
  return out;
}

/** Error key when shares cannot all be honoured: percentages above 100 in total. */
export function fundingError(shares: FundingShare[]): 'percentOver' | null {
  const pct = shares.reduce((s, x) => s + (typeof x.percent === 'number' ? x.percent : 0), 0);
  return pct > 100 ? 'percentOver' : null;
}

/** True when two share lists mean the same thing. */
export const sameShares = (a: FundingShare[], b: FundingShare[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Shares to start from when the user picks a mode: salary = none, benefits = 100% of the first benefit, both = split 50%. Keeps an existing benefit choice. */
export function sharesForMode(mode: Expense['source'], current: FundingShare[], benefitTypes: string[]): FundingShare[] {
  if (mode === 'salary') return [];
  const benefit = current.find((s) => shareKey(s) !== SALARY_KEY)?.benefit ?? benefitTypes[0];
  if (!benefit) return [];
  if (mode === 'foodCard') return [{ benefit, percent: 100 }];
  const split = current.filter((s) => shareKey(s) !== SALARY_KEY);
  return split.length > 0 && deriveSource(split) === 'both' ? split : [{ benefit, percent: 50 }];
}

/** Short text for shares, e.g. "Food Card 60%, Salary 40%" (salary is the remainder, shown only when something else pays). */
export function describeShares(shares: FundingShare[], salaryLabel: string, fmt: (n: number) => string): string {
  const benefit = shares.filter((s) => shareKey(s) !== SALARY_KEY);
  if (benefit.length === 0) return salaryLabel;
  const parts = benefit.map((s) => `${s.benefit} ${typeof s.percent === 'number' ? `${s.percent}%` : fmt(s.amount ?? 0)}`);
  const pct = benefit.every((s) => typeof s.percent === 'number') ? benefit.reduce((n, s) => n + (s.percent ?? 0), 0) : null;
  if (pct === null || pct < 100) parts.push(salaryLabel);
  return parts.join(', ');
}
