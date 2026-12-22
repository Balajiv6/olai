import dayjs from 'dayjs';
import type { ConstructionTransaction, EMIEntry, HomeLoanCalculator } from '../types';
import { calculateEMI, formatMonthKey, parseMonthKey } from './emiCalculator';
import { clamp01, loanProgress } from './visuals';

/** Currency code of a loan: the base currency when its region is the first region, otherwise the secondary one. */
export function loanCurrencyCode(
  regions: { name: string }[] | undefined,
  loanRegion: string | undefined,
  baseCurrencyCode: string,
  secondaryCurrencyCode: string,
): string {
  return (regions || []).findIndex((r) => r.name === loanRegion) === 0 ? baseCurrencyCode : secondaryCurrencyCode;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Monthly rate from a stored annual rate.
 * Heuristic: values above 1 are percentages (9.35 means 9.35%), values <= 1 are already decimals (0.0935).
 * So a stored rate of exactly 1 is read as 100% a year, never as 1%; store 1% as 0.01.
 */
export function monthlyRateOf(rate: number): number {
  const annual = rate > 1 ? rate / 100 : rate;
  return annual / 12;
}

export interface EmiEditResult { schedule: EMIEntry[]; recalculated: boolean }

/** Hard stop when regenerating a tail (50 years), so a bad EMI that never amortises cannot loop forever. */
const MAX_TAIL_ROWS = 600;

/**
 * Applies a manual edit of one schedule row. A part-closure edit recalculates that month and every later month
 * (closing balance = opening - principal paid - part closure). The tail is rebuilt from the EMI and rate, so it
 * is trimmed once the loan clears and extended again (new rows) when a closure is reduced or removed; reverting
 * a large closure therefore restores the full schedule instead of losing rows.
 */
export function applyEmiEdit(schedule: EMIEntry[], month: string, field: string, value: unknown, monthlyRate: number): EmiEditResult | null {
  const globalIndex = schedule.findIndex((e) => e.month === month);
  if (globalIndex < 0) return null;
  const updated = [...schedule];

  if (field !== 'partClosure') {
    updated[globalIndex] = { ...updated[globalIndex], [field]: value };
    return { schedule: updated, recalculated: false };
  }

  const newPartClosureAmount = (value as number) || 0;
  const oldPartClosureAmount = updated[globalIndex].partClosure || 0;
  const r = monthlyRate;
  const emi = updated[globalIndex].emiAmount;
  const currentEntry = updated[globalIndex];

  const interest = round2(r * currentEntry.principalAmount);
  const principlePaid = round2(emi - interest);
  const newClosingBalance = round2(currentEntry.principalAmount - principlePaid - newPartClosureAmount);

  updated[globalIndex] = {
    ...updated[globalIndex],
    partClosure: newPartClosureAmount,
    interestPaid: interest,
    principlePaid,
    closingBalance: Math.max(0, newClosingBalance),
    closingBalanceWithPayment: Math.max(0, newClosingBalance),
    principalPaidSoFar: round2(currentEntry.principalPaidSoFar - oldPartClosureAmount - (currentEntry.principlePaid || 0) + principlePaid + newPartClosureAmount),
    preclosureAmount: round2(Math.max(0, newClosingBalance) * 1.02),
  };

  let principal = Math.max(0, newClosingBalance);
  let interestPaidSoFar = updated[globalIndex].interestPaidSoFar;
  let principalPaidSoFar = updated[globalIndex].principalPaidSoFar;
  let lastRow = updated[globalIndex];
  let i = globalIndex + 1;

  while (principal > 0 && i - globalIndex <= MAX_TAIL_ROWS) {
    const existing = updated[i];
    const existingPartClosure = existing?.partClosure || 0;
    const interestForMonth = round2(r * principal);
    if (emi - interestForMonth <= 0) break; // the EMI never amortises; keep what exists rather than loop
    let principalForMonth = round2(Math.min(emi - interestForMonth, principal));
    let closingBalance = round2(principal - principalForMonth - existingPartClosure);
    // A rounding residue (under one currency unit) is absorbed by this instalment instead of adding a row.
    if (closingBalance > 0 && closingBalance < 1) { principalForMonth = round2(principalForMonth + closingBalance); closingBalance = 0; }

    interestPaidSoFar = round2(interestPaidSoFar + interestForMonth);
    principalPaidSoFar = round2(principalPaidSoFar + principalForMonth + existingPartClosure);

    const row: EMIEntry = {
      ...(existing ?? {
        month: formatMonthKey(nextMonth(lastRow.month)), partClosure: null, paid: false,
      } as EMIEntry),
      principalAmount: principal,
      emiAmount: principal + interestForMonth < emi ? round2(principal + interestForMonth) : emi,
      interestPaid: interestForMonth,
      principlePaid: principalForMonth,
      closingBalance: Math.max(0, closingBalance),
      closingBalanceWithPayment: Math.max(0, closingBalance),
      interestPaidSoFar,
      principalPaidSoFar,
      preclosureAmount: round2(Math.max(0, closingBalance) * 1.02),
    };
    updated[i] = row;
    lastRow = row;
    principal = Math.max(0, closingBalance);
    i++;
  }

  // The loan is cleared: rows after that month are not needed (they are regenerated if a closure is reverted).
  const clearedAt = updated.findIndex((e, idx) => idx >= globalIndex && e.closingBalance <= 0);
  if (clearedAt !== -1 && clearedAt < updated.length - 1) updated.splice(clearedAt + 1);
  return { schedule: updated, recalculated: true };
}

const nextMonth = (monthKey: string): Date => {
  const d = parseMonthKey(monthKey);
  d.setMonth(d.getMonth() + 1);
  return d;
};

/** Placeholder shown in the date column of a not-yet-paid transaction. */
export const YET_TO_PAY_DATE = 'Yet to Pay';
/** Status value of a not-yet-paid transaction (a different field from the date placeholder above). */
export const YET_TO_PAY_STATUS = 'Yet to be paid';
export const isYetToPayStatus = (status: string): boolean => status.trim().toLowerCase() === YET_TO_PAY_STATUS.toLowerCase();

const isYetToPayText = (d: string): boolean => /^yet to /i.test(d.trim());
const hasDate = (d: string) => Boolean(d) && !isYetToPayText(d) && dayjs(d).isValid();

const round1 = (n: number) => Math.round(n * 10) / 10;
/** A loan counts as repaid when less than this is left (rounding residue). */
const CLOSED_EPSILON = 0.5;

export type LoanState = 'none' | 'active' | 'closed';

const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1).getTime();

/** `YYYY-MM` (as stored in `homeLoan.closedOn`) -> first of that month, or null when malformed. */
const parseClosedOn = (closedOn?: string): number | null => {
  const m = /^(\d{4})-(\d{2})$/.exec((closedOn || '').trim());
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? new Date(Number(m[1]), month - 1, 1).getTime() : null;
};

/**
 * none = no schedule. closed when the user forced it with a valid `closedOn` (YYYY-MM), nothing is left to repay,
 * every instalment is ticked paid, or the last instalment clears the balance and its month has been reached.
 */
export function loanState(schedule: EMIEntry[], now: Date, closedOn?: string): LoanState {
  if (schedule.length === 0) return 'none';
  if (parseClosedOn(closedOn) !== null) return 'closed';
  const progress = loanProgress(schedule, now);
  if (progress && progress.remaining <= CLOSED_EPSILON) return 'closed';
  if (schedule.every((e) => e.paid)) return 'closed';
  const last = schedule[schedule.length - 1];
  if (last.closingBalance <= CLOSED_EPSILON && parseMonthKey(last.month).getTime() <= monthStart(now)) return 'closed';
  return 'active';
}

/** Paid/remaining principal for the hero scene; a closed loan is always fully paid (also when forced by `closedOn`). */
export function loanFlowAmounts(schedule: EMIEntry[], now: Date, state: LoanState): { paid: number; remaining: number; emi: number; endLabel: string } | null {
  const progress = loanProgress(schedule, now);
  if (!progress) return null;
  if (state === 'closed') {
    const total = progress.paid + progress.remaining;
    return { ...progress, paid: total, remaining: 0 };
  }
  return progress;
}

/** Instalments whose month has been reached (this month included). */
export function monthsElapsed(schedule: EMIEntry[], now: Date): number {
  const limit = monthStart(now);
  return schedule.filter((e) => parseMonthKey(e.month).getTime() <= limit).length;
}

/** Month shown as "closed": the forced `closedOn` (YYYY-MM) when valid, otherwise the last instalment month. */
export function closedMonthLabel(schedule: EMIEntry[], closedOn?: string): string {
  const forced = parseClosedOn(closedOn);
  if (forced !== null) return formatMonthKey(new Date(forced));
  return schedule.length > 0 ? schedule[schedule.length - 1].month : '';
}

export interface LoanFlowParams { pct: number; coins: number; dur: number }

/** Scene tuning: more repaid means a steadier, faster stream of coins. Closed loans get a one-shot burst of 6. */
export function loanFlowParams(paid: number, remaining: number, state: 'active' | 'closed'): LoanFlowParams {
  const total = paid + remaining;
  if (state === 'closed') return { pct: 1, coins: 6, dur: 1.6 };
  const pct = total > 0 ? clamp01(paid / total) : 0;
  return { pct, coins: 2 + Math.ceil(pct * 4), dur: round1(4.5 - 2.1 * pct) };
}

/** Identifies one loan for the once-only celebration, so a later loan celebrates again. */
export function celebrationKey(homeLoan: Pick<HomeLoanCalculator, 'loanName' | 'loanStartDate' | 'loanPrincipal' | 'loanSanctioned'> | undefined): string {
  const l = homeLoan || ({} as Partial<HomeLoanCalculator>);
  return `${l.loanName || ''}|${l.loanStartDate || ''}|${l.loanPrincipal || l.loanSanctioned || 0}`;
}

const parseKeys = (raw: string | null): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
};

export const hasCelebrated = (raw: string | null, key: string): boolean => parseKeys(raw).includes(key);

/** Returns the new stored value (JSON array of keys) with `key` added once. */
export function markCelebrated(raw: string | null, key: string): string {
  const keys = parseKeys(raw);
  if (!keys.includes(key)) keys.push(key);
  return JSON.stringify(keys);
}

export interface EmiSummary {
  actualTotalPayment: number;
  actualTotalInterest: number;
  totalPartClosures: number;
  actualEndDate: string;
  originalEndDate: string;
  monthsSaved: number;
  yearsSaved: number;
  remainingMonthsSaved: number;
  partClosureEntries: { month: string; amount: number; openingBalance: number; closingBalance: number }[];
}

/** Totals of a schedule, counting prepayments (part closures) as payments. `originalTenureMonths` is the planned tenure. */
export function emiSummaryOf(schedule: EMIEntry[], originalTenureMonths: number, startDate: string): EmiSummary {
  if (schedule.length === 0) {
    return { actualTotalPayment: 0, actualTotalInterest: 0, totalPartClosures: 0, actualEndDate: '', originalEndDate: '', monthsSaved: 0, yearsSaved: 0, remainingMonthsSaved: 0, partClosureEntries: [] };
  }
  let payment = 0;
  let interest = 0;
  let prepaid = 0;
  const partClosureEntries: EmiSummary['partClosureEntries'] = [];
  schedule.forEach((e) => {
    payment += e.emiAmount;
    interest += e.interestPaid;
    if (e.partClosure && e.partClosure > 0) {
      prepaid += e.partClosure;
      payment += e.partClosure;
      partClosureEntries.push({ month: e.month, amount: e.partClosure, openingBalance: round2(e.principalAmount - e.principlePaid), closingBalance: e.closingBalance });
    }
  });
  const end = new Date(startDate);
  end.setMonth(end.getMonth() + originalTenureMonths);
  const monthsSaved = Math.max(0, originalTenureMonths - schedule.length);
  return {
    actualTotalPayment: round2(payment),
    actualTotalInterest: round2(interest),
    totalPartClosures: round2(prepaid),
    actualEndDate: schedule[schedule.length - 1].month,
    originalEndDate: Number.isNaN(end.getTime()) ? '' : formatMonthKey(end),
    monthsSaved,
    yearsSaved: Math.floor(monthsSaved / 12),
    remainingMonthsSaved: monthsSaved % 12,
    partClosureEntries,
  };
}

export interface LoanSummaryInput {
  homeLoan: Partial<HomeLoanCalculator>;
  schedule: EMIEntry[];
  transactions: ConstructionTransaction[];
}

export interface LoanSummaryData {
  propertyCost: number;
  loanAmount: number;
  ownMoney: number;
  /** Share of the property cost covered by the loan (0..1); 0 when the cost is unknown. */
  loanShare: number;
  /** Annual rate as a fraction (0.0935). */
  rate: number;
  tenureMonths: number;
  actualMonths: number;
  emi: number;
  startMonth: string;
  endMonth: string;
  interestTotal: number;
  totalPayment: number;
  prepayTotal: number;
  prepayEntries: { month: string; amount: number }[];
  /** Registration + construction extra costs paid on top of the loan. */
  extraCosts: number;
  monthsSaved: number;
  interestSaved: number;
}

/** Everything the merged "Loan summary" card and the chart insight need. */
export function loanSummary({ homeLoan, schedule, transactions }: LoanSummaryInput): LoanSummaryData {
  const txCost = transactions.reduce((s, tx) => s + (Number(tx.amount) || 0), 0);
  const propertyCost = txCost > 0 ? txCost : Math.max(0, homeLoan.propertyLoan?.totalProjectCost || 0);
  const loanAmount = homeLoan.loanPrincipal || homeLoan.loanSanctioned || 0;
  const tenureMonths = homeLoan.loanTenureMonths || 0;
  const rate = monthlyRateOf(homeLoan.annualInterestRate || homeLoan.interestRate || 0) * 12;
  const sum = emiSummaryOf(schedule, tenureMonths, homeLoan.loanStartDate || '');
  const calculated = tenureMonths > 0 && loanAmount > 0 ? calculateEMI(loanAmount, rate, tenureMonths) : 0;
  const interestSaved = calculated > 0 ? Math.max(0, round2(calculated * tenureMonths - loanAmount - sum.actualTotalInterest)) : 0;
  return {
    propertyCost,
    loanAmount,
    ownMoney: Math.max(0, propertyCost - loanAmount),
    loanShare: propertyCost > 0 ? clamp01(loanAmount / propertyCost) : 0,
    rate,
    tenureMonths,
    actualMonths: schedule.length,
    emi: homeLoan.emiAmount ?? homeLoan.propertyLoan?.emiInRupees ?? schedule[0]?.emiAmount ?? 0,
    startMonth: schedule[0]?.month || '',
    endMonth: sum.actualEndDate,
    interestTotal: sum.actualTotalInterest,
    totalPayment: sum.actualTotalPayment,
    prepayTotal: sum.totalPartClosures,
    prepayEntries: sum.partClosureEntries.map((p) => ({ month: p.month, amount: p.amount })),
    extraCosts: (homeLoan.propertyLoan?.extraCostRegistration || 0) + (homeLoan.propertyLoan?.extraCostConstruction || 0),
    monthsSaved: sum.monthsSaved,
    interestSaved,
  };
}

export interface SplitPoint { label: string; principal: number; interest: number; prepay: number; total: number }

/**
 * Where the money went per year (or per month). `principlePaid` in a schedule row never contains that row's
 * `partClosure` (generateEMISchedule and applyEmiEdit keep them apart), so the three bands never double count.
 */
export function emiSplitSeries(schedule: EMIEntry[], granularity: 'year' | 'month'): SplitPoint[] {
  const out: SplitPoint[] = [];
  schedule.forEach((e) => {
    const label = granularity === 'year' ? e.month.trim().split(/\s+/).pop() || '' : e.month;
    let row = out.find((r) => r.label === label);
    if (!row) { row = { label, principal: 0, interest: 0, prepay: 0, total: 0 }; out.push(row); }
    row.principal += e.principlePaid;
    row.interest += e.interestPaid;
    row.prepay += e.partClosure || 0;
  });
  return out.map((r) => {
    const principal = round2(r.principal);
    const interest = round2(r.interest);
    const prepay = round2(r.prepay);
    return { label: r.label, principal, interest, prepay, total: round2(principal + interest + prepay) };
  });
}

/** Years when the loan spans at least two calendar years, otherwise months (never a single dot). */
export function emiSplitGranularity(schedule: EMIEntry[]): 'year' | 'month' {
  return emiSplitSeries(schedule, 'year').length >= 2 ? 'year' : 'month';
}

/** Share of the whole outflow that went to principal (incl. prepayments) and to interest, in whole percent. */
export function splitShares(series: SplitPoint[]): { principalPct: number; interestPct: number } {
  const total = series.reduce((s, p) => s + p.total, 0);
  if (total <= 0) return { principalPct: 0, interestPct: 0 };
  const interest = series.reduce((s, p) => s + p.interest, 0);
  const interestPct = Math.round((interest / total) * 100);
  return { principalPct: 100 - interestPct, interestPct };
}

export interface PastGroup { key: string; label: string; count: number; total: number; items: { tx: ConstructionTransaction; index: number }[] }

/**
 * Read-only grouping of transactions. By year: newest first, undated (key "") last, rows newest first.
 * By type: trimmed type, biggest subtotal first. `index` is the position in the source list.
 */
export function groupPastTransactions(txs: ConstructionTransaction[], mode: 'year' | 'type'): PastGroup[] {
  const map = new Map<string, PastGroup>();
  txs.forEach((tx, index) => {
    const key = mode === 'year' ? (hasDate(tx.date) ? dayjs(tx.date).format('YYYY') : '') : (tx.type || '').trim();
    let g = map.get(key);
    if (!g) { g = { key, label: key, count: 0, total: 0, items: [] }; map.set(key, g); }
    g.items.push({ tx, index });
    g.count += 1;
    g.total = round2(g.total + (Number(tx.amount) || 0));
  });
  const groups = Array.from(map.values());
  if (mode === 'year') {
    groups.forEach((g) => g.items.sort((a, b) => (hasDate(b.tx.date) ? dayjs(b.tx.date).valueOf() : 0) - (hasDate(a.tx.date) ? dayjs(a.tx.date).valueOf() : 0)));
    return groups.sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : b.key.localeCompare(a.key)));
  }
  return groups.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
}

export interface PathPoint { x: number; y: number }
const fix = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Smooth monotone cubic (Fritsch-Carlson) path through the points, which must be sorted by x.
 * `cmd` is the first command: 'M' to start a path, 'L' to continue one. One point gives just the move.
 */
export function smoothPath(points: PathPoint[], cmd: 'M' | 'L' = 'M'): string {
  const n = points.length;
  if (n === 0) return '';
  let d = `${cmd}${fix(points[0].x)} ${fix(points[0].y)}`;
  if (n === 1) return d;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    slope.push(dx[i] === 0 ? 0 : (points[i + 1].y - points[i].y) / dx[i]);
  }
  const m: number[] = new Array(n);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const h = Math.hypot(a, b);
    if (h > 3) { m[i] = (3 * a / h) * slope[i]; m[i + 1] = (3 * b / h) * slope[i]; }
  }
  for (let i = 0; i < n - 1; i++) {
    const c1x = points[i].x + dx[i] / 3;
    const c2x = points[i + 1].x - dx[i] / 3;
    d += ` C${fix(c1x)} ${fix(points[i].y + (m[i] * dx[i]) / 3)} ${fix(c2x)} ${fix(points[i + 1].y - (m[i + 1] * dx[i]) / 3)} ${fix(points[i + 1].x)} ${fix(points[i + 1].y)}`;
  }
  return d;
}

// ---------------------------------------------------------------------------------------------------------------------
// Prepayments (design spec 20.C). Months are parsed with parseMonthKey, `now` is always a parameter.
// ---------------------------------------------------------------------------------------------------------------------

export interface PrepaymentRow {
  month: string;
  scheduleIndex: number;
  amount: number;
  /** Balance after the EMI, before the prepayment. */
  balanceBefore: number;
  balanceAfter: number;
  status: 'made' | 'planned';
  /** Estimates for this prepayment alone. */
  interestSaved: number;
  monthsSaved: number;
}

const MAX_SIM_MONTHS = 1200;

/** Months and interest to clear `balance` at monthly rate `r` with a fixed `emi`. Never-amortising loans give zeros. */
export function simulateRemaining(balance: number, r: number, emi: number): { months: number; interest: number } {
  if (!(balance > 0) || !(emi > 0)) return { months: 0, interest: 0 };
  if (emi <= balance * r) return { months: 0, interest: 0 };
  let b = balance;
  let months = 0;
  let interest = 0;
  while (b > 0.005 && months < MAX_SIM_MONTHS) {
    const i = b * r;
    interest += i;
    b = b + i - emi;
    months += 1;
  }
  return { months, interest: round2(interest) };
}

/** One row per schedule entry with a prepayment, in schedule order. `annualRate` is a fraction (0.0935) or a percentage (9.35). */
export function prepaymentRows(schedule: EMIEntry[], now: Date, annualRate: number): PrepaymentRow[] {
  const r = monthlyRateOf(annualRate);
  const current = monthStart(now);
  const rows: PrepaymentRow[] = [];
  schedule.forEach((e, scheduleIndex) => {
    if (!(e.partClosure && e.partClosure > 0)) return;
    const balanceBefore = round2(e.principalAmount - e.principlePaid);
    const before = simulateRemaining(balanceBefore, r, e.emiAmount);
    const after = simulateRemaining(e.closingBalance, r, e.emiAmount);
    rows.push({
      month: e.month,
      scheduleIndex,
      amount: e.partClosure,
      balanceBefore,
      balanceAfter: e.closingBalance,
      status: parseMonthKey(e.month).getTime() <= current ? 'made' : 'planned',
      interestSaved: Math.max(0, round2(before.interest - after.interest)),
      monthsSaved: Math.max(0, before.months - after.months),
    });
  });
  return rows;
}

export function prepaymentTotals(rows: PrepaymentRow[]): { count: number; total: number; made: number; planned: number } {
  const sum = (status?: PrepaymentRow['status']) => round2(rows.filter((x) => !status || x.status === status).reduce((a, x) => a + x.amount, 0));
  return { count: rows.length, total: sum(), made: sum('made'), planned: sum('planned') };
}

export interface PrepayMarker { month: string; amount: number; status: 'made' | 'planned'; seriesIndex: number }

/** Pins for the split chart: the bucket whose label is the year (last token) or the month key. Rows without a bucket are skipped. */
export function prepaymentMarkers(rows: PrepaymentRow[], series: SplitPoint[], granularity: 'year' | 'month'): PrepayMarker[] {
  const out: PrepayMarker[] = [];
  rows.forEach((row) => {
    const label = granularity === 'year' ? row.month.trim().split(/\s+/).pop() || '' : row.month;
    const seriesIndex = series.findIndex((p) => p.label === label);
    if (seriesIndex >= 0) out.push({ month: row.month, amount: row.amount, status: row.status, seriesIndex });
  });
  return out;
}

export interface ScheduleRow { key: string; kind: 'emi' | 'prepay'; entry: EMIEntry; opening: number; closing: number; status?: 'made' | 'planned' }

/** Table rows: every month yields an EMI row, and a month with a prepayment yields a second row right under it. */
export function scheduleRows(schedule: EMIEntry[], now: Date): ScheduleRow[] {
  const current = monthStart(now);
  const out: ScheduleRow[] = [];
  schedule.forEach((e) => {
    const hasPrepay = !!(e.partClosure && e.partClosure > 0);
    const afterEmi = round2(e.principalAmount - e.principlePaid);
    out.push({ key: e.month, kind: 'emi', entry: e, opening: e.principalAmount, closing: hasPrepay ? afterEmi : e.closingBalance });
    if (hasPrepay) {
      out.push({
        key: `${e.month}#prepay`, kind: 'prepay', entry: e, opening: afterEmi, closing: e.closingBalance,
        status: parseMonthKey(e.month).getTime() <= current ? 'made' : 'planned',
      });
    }
  });
  return out;
}

/** PDF sampling: every `step`-th month, the last one, and every month with a prepayment, expanded like `scheduleRows`. */
export function scheduleRowsForPdf(schedule: EMIEntry[], now: Date, step: number): ScheduleRow[] {
  const keep = new Set<string>();
  schedule.forEach((e, i) => {
    if (step > 0 && i % step === 0) keep.add(e.month);
    if (i === schedule.length - 1) keep.add(e.month);
    if (e.partClosure && e.partClosure > 0) keep.add(e.month);
  });
  return scheduleRows(schedule, now).filter((row) => keep.has(row.entry.month));
}
