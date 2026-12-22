import { describe, it, expect } from 'vitest';
import type { ConstructionTransaction } from '../types';
import { generateEMISchedule } from './emiCalculator';
import {
  monthlyRateOf, applyEmiEdit, isYetToPayStatus, loanCurrencyCode, loanState, loanFlowAmounts, loanFlowParams, celebrationKey, hasCelebrated, markCelebrated,
  emiSummaryOf, loanSummary, monthsElapsed, closedMonthLabel, emiSplitSeries, emiSplitGranularity, splitShares, groupPastTransactions, smoothPath,
  simulateRemaining, prepaymentRows, prepaymentTotals, prepaymentMarkers, scheduleRows, scheduleRowsForPdf,
} from './loans';

const schedule = () => generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [] });

describe('monthlyRateOf', () => {
  it('treats values above 1 as percentages', () => {
    expect(monthlyRateOf(9.6)).toBeCloseTo(0.008, 6);
    expect(monthlyRateOf(0.096)).toBeCloseTo(0.008, 6);
    expect(monthlyRateOf(0)).toBe(0);
  });
});

describe('applyEmiEdit', () => {
  it('returns null for an unknown month', () => expect(applyEmiEdit(schedule(), 'Foo 1999', 'paid', true, 0.0075)).toBeNull());

  it('updates plain fields without recalculating', () => {
    const s = schedule();
    const r = applyEmiEdit(s, s[2].month, 'paid', true, 0.0075)!;
    expect(r.recalculated).toBe(false);
    expect(r.schedule[2].paid).toBe(true);
    expect(r.schedule[3]).toEqual(s[3]);
  });

  it('recalculates following months and shortens the loan after a part closure', () => {
    const s = schedule();
    const r = applyEmiEdit(s, s[5].month, 'partClosure', 40000, 0.09 / 12)!;
    expect(r.recalculated).toBe(true);
    expect(r.schedule[5].partClosure).toBe(40000);
    expect(r.schedule[5].closingBalance).toBeCloseTo(s[5].closingBalance - 40000, 0);
    expect(r.schedule.length).toBeLessThan(s.length);
    expect(r.schedule[r.schedule.length - 1].closingBalance).toBe(0);
    expect(r.schedule[6].principalAmount).toBe(r.schedule[5].closingBalance);
  });

  it('treats a cleared part closure as zero and keeps the closing balance consistent', () => {
    const s = schedule();
    const withPc = applyEmiEdit(s, s[5].month, 'partClosure', 1000, 0.09 / 12)!.schedule;
    const cleared = applyEmiEdit(withPc, s[5].month, 'partClosure', null, 0.09 / 12)!.schedule;
    expect(cleared[5].partClosure).toBe(0);
    expect(cleared[5].closingBalance).toBeCloseTo(s[5].closingBalance, 0);
  });

  it('keeps later part closures when recalculating', () => {
    const s = schedule();
    const first = applyEmiEdit(s, s[20].month, 'partClosure', 5000, 0.09 / 12)!.schedule;
    const second = applyEmiEdit(first, s[5].month, 'partClosure', 2000, 0.09 / 12)!.schedule;
    expect(second.find((e) => e.month === s[20].month)?.partClosure).toBe(5000);
  });
});

describe('applyEmiEdit revert', () => {
  const r = 0.09 / 12;
  it('a closure that clears the loan, then set back to 0, restores the full schedule', () => {
    const s = schedule();
    const cleared = applyEmiEdit(s, s[5].month, 'partClosure', 1_000_000, r)!.schedule;
    expect(cleared.length).toBe(6);
    expect(cleared[5].closingBalance).toBe(0);
    const back = applyEmiEdit(cleared, s[5].month, 'partClosure', 0, r)!.schedule;
    expect(back.map((e) => e.month)).toEqual(s.map((e) => e.month));
    back.forEach((e, i) => expect(Math.abs(e.closingBalance - s[i].closingBalance)).toBeLessThan(1));
    expect(back[back.length - 1].closingBalance).toBe(0);
    expect(back[6].paid).toBe(false);
  });

  it('reducing a closure extends the schedule again with consecutive month keys', () => {
    const s = schedule();
    const big = applyEmiEdit(s, s[5].month, 'partClosure', 100000, r)!.schedule;
    const smaller = applyEmiEdit(big, s[5].month, 'partClosure', 20000, r)!.schedule;
    expect(smaller.length).toBeGreaterThan(big.length);
    expect(smaller.length).toBeLessThan(s.length);
    expect(smaller[smaller.length - 1].closingBalance).toBe(0);
    smaller.forEach((e, i) => expect(e.month).toBe(s[i].month));
  });

  it('keeps paid flags of surviving rows and does not loop when the EMI cannot amortise', () => {
    const s = schedule();
    s[8] = { ...s[8], paid: true };
    const r1 = applyEmiEdit(s, s[5].month, 'partClosure', 1000, r)!.schedule;
    expect(r1[8].paid).toBe(true);
    const stuck = applyEmiEdit(s, s[5].month, 'partClosure', 0, 0.5)!.schedule; // interest exceeds the EMI
    expect(stuck.length).toBeGreaterThan(0);
  });
});

describe('monthly keys and yet-to-pay status', () => {
  it('compares the status case-insensitively', () => {
    expect(isYetToPayStatus('Yet to be paid')).toBe(true);
    expect(isYetToPayStatus(' yet to be paid ')).toBe(true);
    expect(isYetToPayStatus('Paid')).toBe(false);
  });
  it('treats any "Yet to ..." date placeholder as undated', () => {
    const tx = (date: string): ConstructionTransaction => ({ type: 't', amount: 1, date, status: 's' });
    expect(groupPastTransactions([tx('Yet to be paid'), tx('Yet to Pay')], 'year').map((g) => g.key)).toEqual(['']);
  });
});

describe('loanCurrencyCode', () => {
  const regions = [{ name: 'A' }, { name: 'B' }];
  it('uses the base currency for the first region and the secondary one otherwise', () => {
    expect(loanCurrencyCode(regions, 'A', 'EUR', 'INR')).toBe('EUR');
    expect(loanCurrencyCode(regions, 'B', 'EUR', 'INR')).toBe('INR');
  });
  it('falls back to the secondary currency for unknown or missing regions', () => {
    expect(loanCurrencyCode(regions, 'Z', 'EUR', 'INR')).toBe('INR');
    expect(loanCurrencyCode(regions, undefined, 'EUR', 'INR')).toBe('INR');
    expect(loanCurrencyCode(undefined, 'A', 'EUR', 'INR')).toBe('INR');
  });
});

// ---- Loans v11 helpers ----
const NOW = new Date(2031, 5, 15); // Jun 2031, a parameter so no test depends on the clock
const sched = () => generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [] });

describe('loanState', () => {
  it('is none for an empty schedule, even when closedOn is set', () => {
    expect(loanState([], NOW)).toBe('none');
    expect(loanState([], NOW, '2031-01')).toBe('none');
  });
  it('is active while months remain', () => expect(loanState(sched(), NOW)).toBe('active'));
  it('is closed once the last month has been reached', () => expect(loanState(sched(), new Date(2033, 11, 1))).toBe('closed'));
  it('is active the month before the last one', () => {
    const s = sched();
    const last = s[s.length - 1].month;
    expect(last).toBe('Oct 2033');
    expect(loanState(s, new Date(2033, 8, 30))).toBe('active');
    expect(loanState(s, new Date(2033, 9, 1))).toBe('closed');
  });
  it('is closed when every instalment is ticked paid', () => {
    expect(loanState(sched().map((e) => ({ ...e, paid: true })), NOW)).toBe('closed');
  });
  it('is closed when nothing is left to repay (final prepayment already due)', () => {
    const s = generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [{ month: 'Jan 2031', amount: 200000 }] });
    expect(s.length).toBe(3);
    expect(loanState(s, NOW)).toBe('closed');
    expect(loanState(s, new Date(2030, 10, 20))).toBe('active');
  });
  it('closedOn forces the closed state, malformed values are ignored', () => {
    expect(loanState(sched(), new Date(2030, 10, 20), '2031-01')).toBe('closed');
    expect(loanState(sched(), new Date(2030, 10, 20), '2031-13')).toBe('active');
    expect(loanState(sched(), new Date(2030, 10, 20), 'soon')).toBe('active');
    expect(loanState(sched(), new Date(2030, 10, 20), '')).toBe('active');
  });
});

describe('loanFlowAmounts', () => {
  it('is null without a schedule', () => expect(loanFlowAmounts([], NOW, 'none')).toBeNull());
  it('reports progress by date while active', () => {
    const a = loanFlowAmounts(sched(), NOW, 'active')!;
    expect(a.paid).toBeGreaterThan(0);
    expect(a.remaining).toBeGreaterThan(0);
    expect(a.paid + a.remaining).toBeCloseTo(120000, 0);
    expect(a.endLabel).toBe('Oct 2033');
  });
  it('is fully paid when closed (also when forced by closedOn)', () => {
    const a = loanFlowAmounts(sched(), new Date(2030, 10, 20), 'closed')!;
    expect(a.remaining).toBe(0);
    expect(a.paid).toBeCloseTo(120000, 0);
  });
});

describe('loanFlowParams', () => {
  it('trickles at 0%: 2 coins, 4.5s', () => expect(loanFlowParams(0, 100, 'active')).toEqual({ pct: 0, coins: 2, dur: 4.5 }));
  it('streams at 99%: 6 coins, 2.4s', () => {
    const p = loanFlowParams(99, 1, 'active');
    expect(p.coins).toBe(6);
    expect(p.dur).toBe(2.4);
  });
  it('scales in between', () => {
    const p = loanFlowParams(50, 50, 'active');
    expect(p).toEqual({ pct: 0.5, coins: 4, dur: 3.5 });
  });
  it('closed is a one-shot burst of 6 coins in 1.6s', () => expect(loanFlowParams(100, 0, 'closed')).toEqual({ pct: 1, coins: 6, dur: 1.6 }));
  it('guards against an empty total and non-finite input', () => {
    expect(loanFlowParams(0, 0, 'active').pct).toBe(0);
    expect(loanFlowParams(NaN, 10, 'active').pct).toBe(0);
    expect(loanFlowParams(500, -100, 'active').coins).toBeLessThanOrEqual(6);
  });
});

describe('celebration key and flag', () => {
  it('builds a key from name, start and principal (sanctioned as fallback)', () => {
    expect(celebrationKey({ loanName: 'Home', loanStartDate: '2030-11-01', loanPrincipal: 5, loanSanctioned: 9 })).toBe('Home|2030-11-01|5');
    expect(celebrationKey({ loanName: 'Home', loanStartDate: '2030-11-01', loanPrincipal: 0, loanSanctioned: 9 })).toBe('Home|2030-11-01|9');
    expect(celebrationKey(undefined)).toBe('||0');
  });
  it('differs for a new loan', () => {
    expect(celebrationKey({ loanName: 'Car', loanStartDate: '2040-01-01', loanPrincipal: 5, loanSanctioned: 0 })).not.toBe(celebrationKey({ loanName: 'Home', loanStartDate: '2030-11-01', loanPrincipal: 5, loanSanctioned: 0 }));
  });
  it('marks once and reads back', () => {
    const one = markCelebrated(null, 'a');
    expect(JSON.parse(one)).toEqual(['a']);
    expect(markCelebrated(one, 'a')).toBe(one);
    const two = markCelebrated(one, 'b');
    expect(hasCelebrated(two, 'a')).toBe(true);
    expect(hasCelebrated(two, 'b')).toBe(true);
    expect(hasCelebrated(two, 'c')).toBe(false);
  });
  it('survives corrupt storage', () => {
    expect(hasCelebrated('not json', 'a')).toBe(false);
    expect(hasCelebrated('{"a":1}', 'a')).toBe(false);
    expect(hasCelebrated(null, 'a')).toBe(false);
    expect(JSON.parse(markCelebrated('not json', 'a'))).toEqual(['a']);
    expect(JSON.parse(markCelebrated('[1,"x"]', 'a'))).toEqual(['x', 'a']);
  });
});

describe('emiSummaryOf', () => {
  it('is zeroed for an empty schedule', () => {
    const z = emiSummaryOf([], 36, '2030-11-01');
    expect(z.actualTotalPayment).toBe(0);
    expect(z.partClosureEntries).toEqual([]);
    expect(z.actualEndDate).toBe('');
  });
  it('counts prepayments as payments and reports months saved', () => {
    const s = generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [{ month: 'Jan 2031', amount: 200000 }] });
    const r = emiSummaryOf(s, 36, '2030-11-01');
    expect(r.totalPartClosures).toBeGreaterThan(0);
    expect(r.partClosureEntries[0].month).toBe('Jan 2031');
    expect(r.partClosureEntries[0].closingBalance).toBe(0);
    expect(r.monthsSaved).toBe(33);
    expect(r.yearsSaved).toBe(2);
    expect(r.remainingMonthsSaved).toBe(9);
    expect(r.actualEndDate).toBe('Jan 2031');
    expect(r.originalEndDate).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
  });
  it('tolerates an unparsable start date', () => {
    expect(emiSummaryOf(sched(), 36, '').originalEndDate).toBe('');
  });
});

describe('loanSummary', () => {
  const hl = { loanPrincipal: 120000, loanSanctioned: 120000, annualInterestRate: 0.09, interestRate: 0.09, loanTenureMonths: 36, loanStartDate: '2030-11-01', emiAmount: 3816 };
  const txs: ConstructionTransaction[] = [{ type: 'Plot', amount: 100000, date: '2030-01-01', status: 'Paid' }, { type: 'House', amount: 100000, date: '2030-02-01', status: 'Paid' }];
  it('merges loan and project cost', () => {
    const r = loanSummary({ homeLoan: hl, schedule: sched(), transactions: txs });
    expect(r.propertyCost).toBe(200000);
    expect(r.loanAmount).toBe(120000);
    expect(r.ownMoney).toBe(80000);
    expect(r.loanShare).toBeCloseTo(0.6, 6);
    expect(r.rate).toBeCloseTo(0.09, 6);
    expect(r.emi).toBe(3816);
    expect(r.tenureMonths).toBe(36);
    expect(r.actualMonths).toBe(36);
    expect(r.startMonth).toBe('Nov 2030');
    expect(r.endMonth).toBe('Oct 2033');
    expect(r.interestTotal).toBeGreaterThan(0);
    expect(r.prepayTotal).toBe(0);
    expect(r.prepayEntries).toEqual([]);
    expect(r.monthsSaved).toBe(0);
  });
  it('floors own money at 0 and caps the loan share at 1 when the loan exceeds the cost', () => {
    const r = loanSummary({ homeLoan: hl, schedule: sched(), transactions: [{ type: 'x', amount: 50000, date: '', status: '' }] });
    expect(r.ownMoney).toBe(0);
    expect(r.loanShare).toBe(1);
  });
  it('falls back to propertyLoan.totalProjectCost, then to no property cost', () => {
    const withFallback = loanSummary({ homeLoan: { ...hl, propertyLoan: { totalProjectCost: 300000 } }, schedule: sched(), transactions: [] });
    expect(withFallback.propertyCost).toBe(300000);
    const none = loanSummary({ homeLoan: hl, schedule: sched(), transactions: [] });
    expect(none.propertyCost).toBe(0);
    expect(none.loanShare).toBe(0);
    expect(none.ownMoney).toBe(0);
  });
  it('uses the sanctioned amount, a percent-style rate and the first EMI as fallbacks', () => {
    const r = loanSummary({ homeLoan: { loanSanctioned: 120000, interestRate: 9, loanTenureMonths: 36, loanStartDate: '2030-11-01' }, schedule: sched(), transactions: [] });
    expect(r.loanAmount).toBe(120000);
    expect(r.rate).toBeCloseTo(0.09, 6);
    expect(r.emi).toBe(sched()[0].emiAmount);
  });
  it('reports prepayments, months saved and interest saved', () => {
    const s = generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [{ month: 'Jan 2031', amount: 200000 }] });
    const r = loanSummary({ homeLoan: hl, schedule: s, transactions: [] });
    expect(r.prepayTotal).toBeGreaterThan(0);
    expect(r.prepayEntries).toHaveLength(1);
    expect(r.monthsSaved).toBe(33);
    expect(r.interestSaved).toBeGreaterThan(0);
  });
  it('is safe with an empty loan', () => {
    const r = loanSummary({ homeLoan: {}, schedule: [], transactions: [] });
    expect(r.loanAmount).toBe(0);
    expect(r.emi).toBe(0);
    expect(r.startMonth).toBe('');
    expect(r.interestSaved).toBe(0);
  });
});

describe('emiSplitSeries', () => {
  it('splits by year; principal and prepayment never double count', () => {
    const s = generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [{ month: 'Mar 2032', amount: 30000 }] });
    const series = emiSplitSeries(s, 'year');
    expect(series.map((p) => p.label)).toEqual(['2030', '2031', '2032', '2033']);
    const principal = series.reduce((a, p) => a + p.principal, 0);
    const prepay = series.reduce((a, p) => a + p.prepay, 0);
    expect(prepay).toBe(30000);
    // principal + prepayment repays the loan exactly once
    expect(principal + prepay).toBeCloseTo(120000, 0);
    expect(series[2].total).toBeCloseTo(series[2].principal + series[2].interest + series[2].prepay, 2);
  });
  it('principlePaid excludes the part closure of the same row', () => {
    const s = generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: [{ month: 'Jan 2031', amount: 50000 }] });
    const row = s.find((e) => e.month === 'Jan 2031')!;
    // opening = principal paid + part closure + closing: the closure is NOT inside principlePaid
    expect(row.principlePaid + (row.partClosure || 0) + row.closingBalance).toBeCloseTo(row.principalAmount, 0);
    expect(row.principlePaid).toBeLessThan(10000);
  });
  it('works for a one-year loan by month', () => {
    const s = generateEMISchedule({ principal: 12000, annualInterestRate: 0.12, tenureMonths: 6, startDate: '2030-01-01', existingPartClosures: [] });
    const series = emiSplitSeries(s, 'month');
    expect(series.map((p) => p.label)).toEqual(['Jan 2030', 'Feb 2030', 'Mar 2030', 'Apr 2030', 'May 2030', 'Jun 2030']);
    expect(series.every((p) => p.prepay === 0)).toBe(true);
    expect(emiSplitGranularity(s)).toBe('month');
    expect(emiSplitSeries(s, 'year')).toHaveLength(1);
  });
  it('is empty for an empty schedule', () => {
    expect(emiSplitSeries([], 'year')).toEqual([]);
    expect(emiSplitGranularity([])).toBe('month');
  });
  it('picks years for multi-year loans', () => expect(emiSplitGranularity(sched())).toBe('year'));
});

describe('splitShares', () => {
  it('computes interest and principal share of the total', () => {
    expect(splitShares([{ label: 'a', principal: 60, interest: 30, prepay: 10, total: 100 }])).toEqual({ principalPct: 70, interestPct: 30 });
  });
  it('is zero for no data', () => expect(splitShares([])).toEqual({ principalPct: 0, interestPct: 0 }));
});

describe('groupPastTransactions', () => {
  const tx = (date: string, amount: number, type = 'Plot'): ConstructionTransaction => ({ type, amount, date, status: 's' });
  const list = [tx('2030-01-05', 10, 'Plot'), tx('', 5, 'House'), tx('2031-03-02', 20, ' House '), tx('Yet to Pay', 7, 'Plot'), tx('2030-06-20', 1, 'Plot')];
  it('by year: newest first, undated last, source indices and totals kept', () => {
    const g = groupPastTransactions(list, 'year');
    expect(g.map((x) => x.key)).toEqual(['2031', '2030', '']);
    expect(g[1].count).toBe(2);
    expect(g[1].total).toBe(11);
    expect(g[1].items.map((i) => i.index)).toEqual([4, 0]); // newest first inside a year
    expect(g[2].items.map((i) => i.index)).toEqual([1, 3]);
    expect(g[2].total).toBe(12);
  });
  it('by type: trimmed types, biggest subtotal first', () => {
    const g = groupPastTransactions(list, 'type');
    expect(g.map((x) => [x.key, x.total])).toEqual([['House', 25], ['Plot', 18]]);
  });
  it('breaks equal subtotals alphabetically', () => {
    expect(groupPastTransactions([tx('', 1, 'B'), tx('', 1, 'A')], 'type').map((x) => x.key)).toEqual(['A', 'B']);
  });
  it('handles empty input and floating point sums', () => {
    expect(groupPastTransactions([], 'year')).toEqual([]);
    expect(groupPastTransactions([tx('2030-01-01', 0.1), tx('2030-01-02', 0.2)], 'year')[0].total).toBe(0.3);
  });
  it('puts an undated group last whatever the insertion order', () => {
    expect(groupPastTransactions([tx('', 1), tx('2030-01-05', 1)], 'year').map((x) => x.key)).toEqual(['2030', '']);
  });
});

describe('smoothPath', () => {
  it('is empty without points and a bare move for one point', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([{ x: 1, y: 2 }])).toBe('M1 2');
  });
  it('draws a straight line for two points as a cubic', () => {
    expect(smoothPath([{ x: 0, y: 0 }, { x: 30, y: 30 }])).toBe('M0 0 C10 10 20 20 30 30');
  });
  it('can continue an existing path', () => {
    expect(smoothPath([{ x: 0, y: 0 }, { x: 3, y: 3 }], 'L').startsWith('L0 0')).toBe(true);
  });
  it('stays monotone: a plateau never overshoots', () => {
    const d = smoothPath([{ x: 0, y: 10 }, { x: 10, y: 10 }, { x: 20, y: 0 }, { x: 30, y: 0 }]);
    const ys = Array.from(d.matchAll(/C[\d.-]+ ([\d.-]+) [\d.-]+ ([\d.-]+) /g)).flatMap((m) => [Number(m[1]), Number(m[2])]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(10);
  });
  it('handles duplicate x without NaN', () => {
    expect(smoothPath([{ x: 0, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 }])).not.toContain('NaN');
  });
});

describe('monthsElapsed and closedMonthLabel', () => {
  it('counts instalments up to and including the current month', () => {
    expect(monthsElapsed(sched(), new Date(2030, 9, 31))).toBe(0);
    expect(monthsElapsed(sched(), new Date(2030, 10, 1))).toBe(1);
    expect(monthsElapsed(sched(), new Date(2031, 0, 20))).toBe(3);
    expect(monthsElapsed(sched(), new Date(2040, 0, 1))).toBe(36);
    expect(monthsElapsed([], NOW)).toBe(0);
  });
  it('uses the forced month, else the last instalment, else nothing', () => {
    expect(closedMonthLabel(sched(), '2031-03')).toBe('Mar 2031');
    expect(closedMonthLabel(sched(), 'bad')).toBe('Oct 2033');
    expect(closedMonthLabel(sched())).toBe('Oct 2033');
    expect(closedMonthLabel([])).toBe('');
  });
});

describe('prepayments (design spec 20.C)', () => {
  const RATE = 0.09;
  const withPrepay = (closures: { month: string; amount: number }[]) =>
    generateEMISchedule({ principal: 120000, annualInterestRate: RATE, tenureMonths: 36, startDate: '2030-11-01', existingPartClosures: closures });
  const one = () => withPrepay([{ month: 'Jan 2031', amount: 30000 }]);

  it('emiSummaryOf: a prepayment row opens at the balance after the EMI (not opening + closing)', () => {
    const s = one();
    const e = s.find((x) => x.month === 'Jan 2031')!;
    const r = emiSummaryOf(s, 36, '2030-11-01');
    expect(r.partClosureEntries[0].openingBalance).toBe(Math.round((e.principalAmount - e.principlePaid) * 100) / 100);
    expect(r.partClosureEntries[0].openingBalance).not.toBe(e.principalAmount + e.closingBalance);
    expect(r.partClosureEntries[0].openingBalance - r.partClosureEntries[0].amount).toBeCloseTo(r.partClosureEntries[0].closingBalance, 2);
  });

  it('simulateRemaining guards: empty balance, no EMI, never-amortising EMI, and the 1200 month cap', () => {
    expect(simulateRemaining(0, 0.01, 100)).toEqual({ months: 0, interest: 0 });
    expect(simulateRemaining(-5, 0.01, 100)).toEqual({ months: 0, interest: 0 });
    expect(simulateRemaining(1000, 0.01, 0)).toEqual({ months: 0, interest: 0 });
    expect(simulateRemaining(1000, 0.01, 10)).toEqual({ months: 0, interest: 0 }); // emi == interest: never amortises
    expect(simulateRemaining(1000, 0.01, 5)).toEqual({ months: 0, interest: 0 });
    const r = simulateRemaining(1200, 0, 100);
    expect(r.months).toBe(12);
    expect(r.interest).toBe(0);
    expect(simulateRemaining(1000, 0.01, 11).months).toBeLessThanOrEqual(1200);
  });

  it('prepaymentRows: none gives an empty list', () => {
    expect(prepaymentRows(schedule(), new Date(2031, 0, 15), RATE)).toEqual([]);
    expect(prepaymentRows([], new Date(2031, 0, 15), RATE)).toEqual([]);
  });

  it('prepaymentRows: made vs planned around the month boundary of `now`', () => {
    const s = withPrepay([{ month: 'Jan 2031', amount: 30000 }, { month: 'Mar 2031', amount: 10000 }]);
    const lastDayOfJan = new Date(2031, 0, 31, 23, 59);
    const rows = prepaymentRows(s, lastDayOfJan, RATE);
    expect(rows.map((r) => [r.month, r.status])).toEqual([['Jan 2031', 'made'], ['Mar 2031', 'planned']]);
    expect(prepaymentRows(s, new Date(2030, 11, 31), RATE).map((r) => r.status)).toEqual(['planned', 'planned']);
    expect(prepaymentRows(s, new Date(2031, 1, 1), RATE).map((r) => r.status)).toEqual(['made', 'planned']);
  });

  it('prepaymentRows: balances and savings estimates', () => {
    const s = one();
    const [row] = prepaymentRows(s, new Date(2031, 5, 1), RATE);
    const e = s[row.scheduleIndex];
    expect(row.amount).toBe(30000);
    expect(row.balanceBefore).toBeCloseTo(e.principalAmount - e.principlePaid, 2);
    expect(row.balanceAfter).toBe(e.closingBalance);
    expect(row.balanceBefore - row.amount).toBeCloseTo(row.balanceAfter, 2);
    expect(row.interestSaved).toBeGreaterThan(0);
    expect(row.monthsSaved).toBeGreaterThan(0);
    expect(row.monthsSaved).toBeLessThan(36);
  });

  it('prepaymentRows: a clearing prepayment saves all the remaining months and leaves a zero balance', () => {
    const s = withPrepay([{ month: 'Jan 2031', amount: 200000 }]);
    const [row] = prepaymentRows(s, new Date(2031, 5, 1), RATE);
    expect(row.balanceAfter).toBe(0);
    const before = simulateRemaining(row.balanceBefore, RATE / 12, s[row.scheduleIndex].emiAmount);
    expect(row.monthsSaved).toBe(before.months);
    expect(row.interestSaved).toBe(before.interest);
  });

  it('prepaymentRows: accepts a percentage rate like the stored settings', () => {
    const s = one();
    expect(prepaymentRows(s, new Date(2031, 5, 1), 9)[0].interestSaved).toBe(prepaymentRows(s, new Date(2031, 5, 1), 0.09)[0].interestSaved);
  });

  it('prepaymentTotals splits made and planned', () => {
    const s = withPrepay([{ month: 'Jan 2031', amount: 30000 }, { month: 'Mar 2031', amount: 10000 }]);
    const rows = prepaymentRows(s, new Date(2031, 0, 10), RATE);
    expect(prepaymentTotals(rows)).toEqual({ count: 2, total: 40000, made: 30000, planned: 10000 });
    expect(prepaymentTotals([])).toEqual({ count: 0, total: 0, made: 0, planned: 0 });
  });

  it('prepaymentMarkers: yearly buckets share one index, monthly use the month key, rows without a bucket are skipped', () => {
    const s = withPrepay([{ month: 'Jan 2031', amount: 30000 }, { month: 'Mar 2031', amount: 10000 }]);
    const rows = prepaymentRows(s, new Date(2031, 0, 10), RATE);
    const years = emiSplitSeries(s, 'year');
    const yearly = prepaymentMarkers(rows, years, 'year');
    expect(yearly).toHaveLength(2);
    expect(yearly[0].seriesIndex).toBe(yearly[1].seriesIndex); // two prepayments in one year = one pin bucket
    expect(years[yearly[0].seriesIndex].label).toBe('2031');
    const months = emiSplitSeries(s, 'month');
    const monthly = prepaymentMarkers(rows, months, 'month');
    expect(months[monthly[0].seriesIndex].label).toBe('Jan 2031');
    expect(months[monthly[1].seriesIndex].label).toBe('Mar 2031');
    expect(prepaymentMarkers(rows, [{ label: '1999', principal: 1, interest: 1, prepay: 0, total: 2 }], 'year')).toEqual([]);
    expect(monthly[0]).toMatchObject({ month: 'Jan 2031', amount: 30000, status: 'made' });
  });

  it('scheduleRows: entries + prepayments rows, with the balance invariants', () => {
    const s = withPrepay([{ month: 'Jan 2031', amount: 30000 }, { month: 'Mar 2031', amount: 10000 }]);
    const rows = scheduleRows(s, new Date(2031, 0, 10));
    expect(rows).toHaveLength(s.length + 2);
    rows.forEach((row, i) => {
      if (row.kind === 'prepay') {
        const prev = rows[i - 1];
        expect(prev.entry.month).toBe(row.entry.month);
        expect(row.key).toBe(`${row.entry.month}#prepay`);
        expect(row.opening).toBe(prev.closing); // the EMI row closes where the prepayment row opens
        expect(row.closing).toBe(row.entry.closingBalance);
        expect(Math.round((row.opening - (row.entry.partClosure || 0)) * 100) / 100).toBe(Math.max(0, row.closing));
        expect(row.status).toBeDefined();
      } else {
        expect(row.key).toBe(row.entry.month);
        expect(row.opening).toBe(row.entry.principalAmount);
      }
    });
    const emiRows = rows.filter((r) => r.kind === 'emi');
    expect(emiRows).toHaveLength(s.length);
    expect(rows.find((r) => r.key === 'Jan 2031#prepay')!.status).toBe('made');
    expect(rows.find((r) => r.key === 'Mar 2031#prepay')!.status).toBe('planned');
    // next row's opening equals the previous row's closing across the whole table
    rows.slice(1).forEach((row, i) => { if (row.kind === 'emi') expect(row.opening).toBe(rows[i].closing); });
  });

  it('scheduleRows without prepayments is one row per month', () => {
    const s = schedule();
    expect(scheduleRows(s, new Date(2031, 0, 1))).toHaveLength(s.length);
  });

  it('scheduleRowsForPdf keeps every step-th month, the last month and every prepayment month', () => {
    const s = withPrepay([{ month: 'Mar 2031', amount: 10000 }]);
    const rows = scheduleRowsForPdf(s, new Date(2031, 0, 10), 6);
    const months = rows.filter((r) => r.kind === 'emi').map((r) => r.entry.month);
    expect(months).toContain(s[0].month);
    expect(months).toContain(s[6].month);
    expect(months).toContain('Mar 2031');
    expect(months).toContain(s[s.length - 1].month);
    expect(months).not.toContain(s[1].month);
    expect(rows.some((r) => r.key === 'Mar 2031#prepay')).toBe(true);
  });
});

describe('loanSummary extraCosts', () => {
  it('adds registration and construction costs', () => {
    const r = loanSummary({ homeLoan: { loanPrincipal: 1000, loanTenureMonths: 12, propertyLoan: { extraCostRegistration: 40, extraCostConstruction: 60 } } as never, schedule: [], transactions: [] });
    expect(r.extraCosts).toBe(100);
    expect(loanSummary({ homeLoan: {} as never, schedule: [], transactions: [] }).extraCosts).toBe(0);
  });
});

describe('applyEmiEdit keeps the balance invariants (design spec 20.B.5)', () => {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const RATE = 0.09 / 12;
  const expectInvariants = (s: ReturnType<typeof schedule>) => {
    s.forEach((e, i) => {
      expect(e.closingBalance).toBe(Math.max(0, r2(e.principalAmount - e.principlePaid - (e.partClosure || 0))));
      if (i + 1 < s.length) expect(s[i + 1].principalAmount).toBe(e.closingBalance);
    });
  };

  it('after adding, editing and clearing a prepayment, and adding one on a later month', () => {
    let s = schedule();
    s = applyEmiEdit(s, s[4].month, 'partClosure', 20000, RATE)!.schedule;
    expectInvariants(s);
    s = applyEmiEdit(s, s[4].month, 'partClosure', 35000, RATE)!.schedule;
    expectInvariants(s);
    const later = s[s.length - 6].month;
    s = applyEmiEdit(s, later, 'partClosure', 3000, RATE)!.schedule;
    expectInvariants(s);
    s = applyEmiEdit(s, s[4].month, 'partClosure', 0, RATE)!.schedule;
    expectInvariants(s);
    expect(s[4].partClosure).toBe(0);
  });
});
