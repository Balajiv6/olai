import { describe, it, expect } from 'vitest';
import {
  calculateEMI,
  calculateEMISummary,
  generateEMISchedule,
  recalculateAfterPartClosure,
  calculateRemainingTenure,
  calculateInterestSavings,
  getEMIScheduleStats,
} from './emiCalculator';
import type { EMIEntry } from '../types';

// Helper to build a minimal EMIEntry for stats tests
function makeEntry(overrides: Partial<EMIEntry> = {}): EMIEntry {
  return {
    month: 'Jan 2024',
    principalAmount: 100000,
    emiAmount: 8757,
    interestPaid: 779,
    principlePaid: 7978,
    closingBalance: 92022,
    closingBalanceWithPayment: 92022,
    interestPaidSoFar: 779,
    preclosureAmount: 93862.44,
    principalPaidSoFar: 7978,
    partClosure: null,
    paid: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// calculateEMI
// ---------------------------------------------------------------------------

describe('calculateEMI', () => {
  it('returns 0 for principal = 0', () => {
    expect(calculateEMI(0, 9.35, 12)).toBe(0);
  });

  it('returns 0 for tenureMonths = 0', () => {
    expect(calculateEMI(100000, 9.35, 0)).toBe(0);
  });

  it('returns principal / tenure when interest rate is 0', () => {
    expect(calculateEMI(120000, 0, 12)).toBeCloseTo(10000, 2);
  });

  it('calculates a known EMI value for standard inputs', () => {
    // 100000 at 9.35% for 12 months → ~8757
    const emi = calculateEMI(100000, 9.35, 12);
    expect(emi).toBeGreaterThan(8700);
    expect(emi).toBeLessThan(8800);
  });

  it('treats rate > 1 as percentage (9.35) vs decimal (0.0935)', () => {
    const emiPercent = calculateEMI(100000, 9.35, 12);
    const emiDecimal = calculateEMI(100000, 0.0935, 12);
    expect(emiPercent).toBeCloseTo(emiDecimal, 1);
  });

  it('higher principal produces higher EMI', () => {
    const emi1 = calculateEMI(100000, 9.35, 12);
    const emi2 = calculateEMI(200000, 9.35, 12);
    expect(emi2).toBeGreaterThan(emi1);
  });

  it('longer tenure produces lower EMI', () => {
    const emi1 = calculateEMI(100000, 9.35, 12);
    const emi2 = calculateEMI(100000, 9.35, 24);
    expect(emi2).toBeLessThan(emi1);
  });

  it('higher interest rate produces higher EMI', () => {
    const emi1 = calculateEMI(100000, 8.5, 12);
    const emi2 = calculateEMI(100000, 10.0, 12);
    expect(emi2).toBeGreaterThan(emi1);
  });

  it('returns a positive number for a large loan', () => {
    const emi = calculateEMI(5000000, 9.35, 240);
    expect(emi).toBeGreaterThan(0);
  });

  it('is rounded to 2 decimal places', () => {
    const emi = calculateEMI(100000, 9.35, 12);
    const decimals = (emi.toString().split('.')[1] || '').length;
    expect(decimals).toBeLessThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// calculateEMISummary
// ---------------------------------------------------------------------------

describe('calculateEMISummary', () => {
  it('returns totalPayment = emi * tenureMonths (approx)', () => {
    const result = calculateEMISummary(100000, 9.35, 12);
    expect(result.totalPayment).toBeCloseTo(result.emi * 12, -2);
  });

  it('totalInterest = totalPayment - principal', () => {
    const result = calculateEMISummary(100000, 9.35, 12);
    expect(result.totalInterest).toBe(result.totalPayment - 100000);
  });

  it('returns non-negative totalInterest', () => {
    const result = calculateEMISummary(100000, 9.35, 12);
    expect(result.totalInterest).toBeGreaterThanOrEqual(0);
  });

  it('emi in summary matches calculateEMI result', () => {
    const emi = calculateEMI(100000, 9.35, 12);
    const summary = calculateEMISummary(100000, 9.35, 12);
    expect(summary.emi).toBe(Math.round(emi));
  });

  it('all values are integers (rounded)', () => {
    const result = calculateEMISummary(150000, 8.5, 24);
    expect(Number.isInteger(result.emi)).toBe(true);
    expect(Number.isInteger(result.totalPayment)).toBe(true);
    expect(Number.isInteger(result.totalInterest)).toBe(true);
  });

  it('interest is 0 for 0% rate', () => {
    const result = calculateEMISummary(120000, 0, 12);
    expect(result.totalInterest).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// generateEMISchedule
// ---------------------------------------------------------------------------

describe('generateEMISchedule', () => {
  const baseParams = {
    principal: 100000,
    annualInterestRate: 9.35,
    tenureMonths: 12,
    startDate: '2024-01-01',
  };

  it('returns empty array for principal = 0', () => {
    expect(generateEMISchedule({ ...baseParams, principal: 0 })).toHaveLength(0);
  });

  it('returns empty array for tenure = 0', () => {
    expect(generateEMISchedule({ ...baseParams, tenureMonths: 0 })).toHaveLength(0);
  });

  it('returns schedule with length <= tenure months', () => {
    const schedule = generateEMISchedule(baseParams);
    expect(schedule.length).toBeLessThanOrEqual(12);
    expect(schedule.length).toBeGreaterThan(0);
  });

  it('last entry has closingBalance = 0', () => {
    const schedule = generateEMISchedule(baseParams);
    expect(schedule[schedule.length - 1].closingBalance).toBe(0);
  });

  it('first entry has principalAmount = principal - prepayment', () => {
    const schedule = generateEMISchedule(baseParams);
    expect(schedule[0].principalAmount).toBe(100000);
  });

  it('all entries have paid = false by default', () => {
    const schedule = generateEMISchedule(baseParams);
    schedule.forEach(e => expect(e.paid).toBe(false));
  });

  it('interestPaidSoFar accumulates strictly upward across entries', () => {
    const schedule = generateEMISchedule(baseParams);
    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i].interestPaidSoFar).toBeGreaterThan(schedule[i - 1].interestPaidSoFar);
    }
  });

  it('respects prepaymentAmount by reducing the opening balance for month 1', () => {
    const schedulePrepay = generateEMISchedule({ ...baseParams, prepaymentAmount: 20000 });
    expect(schedulePrepay[0].principalAmount).toBe(80000);
  });

  it('prepayment reduces the opening balance for subsequent entries', () => {
    const scheduleNoPrepay = generateEMISchedule(baseParams);
    const schedulePrepay = generateEMISchedule({ ...baseParams, prepaymentAmount: 20000 });
    // With prepayment, EMI is calculated on reduced principal so closing balance should be lower
    expect(schedulePrepay[0].principalAmount).toBeLessThan(scheduleNoPrepay[0].principalAmount);
  });

  it('respects existingPartClosures by inserting partClosure on the matched month', () => {
    const schedule = generateEMISchedule({
      ...baseParams,
      existingPartClosures: [{ month: 'Mar 2024', amount: 10000 }],
    });
    const marEntry = schedule.find(e => e.month === 'Mar 2024');
    expect(marEntry).toBeDefined();
    expect(marEntry!.partClosure).toBe(10000);
  });

  it('months without a part closure have partClosure = null', () => {
    const schedule = generateEMISchedule({
      ...baseParams,
      existingPartClosures: [{ month: 'Mar 2024', amount: 10000 }],
    });
    const janEntry = schedule.find(e => e.month === 'Jan 2024');
    expect(janEntry!.partClosure).toBeNull();
  });

  it('a part closure reduces the closing balance for that month', () => {
    const scheduleNoClosure = generateEMISchedule(baseParams);
    const scheduleWithClosure = generateEMISchedule({
      ...baseParams,
      existingPartClosures: [{ month: 'Feb 2024', amount: 15000 }],
    });
    const febNoClosure = scheduleNoClosure.find(e => e.month === 'Feb 2024')!;
    const febWithClosure = scheduleWithClosure.find(e => e.month === 'Feb 2024')!;
    expect(febWithClosure.closingBalance).toBeLessThan(febNoClosure.closingBalance);
  });

  it('preclosureAmount is approximately 2% above the closing balance', () => {
    const schedule = generateEMISchedule(baseParams);
    const first = schedule[0];
    expect(first.preclosureAmount).toBeCloseTo(first.closingBalance * 1.02, 1);
  });

  it('EMI amount is the same across all entries', () => {
    const schedule = generateEMISchedule(baseParams);
    const emi0 = schedule[0].emiAmount;
    // All instalments are equal except the last, which clears the rounding residue.
    schedule.slice(0, -1).forEach(e => expect(e.emiAmount).toBe(emi0));
    const last = schedule[schedule.length - 1];
    expect(last.emiAmount).toBeLessThanOrEqual(emi0);
    expect(last.emiAmount).toBeGreaterThan(emi0 - 1);
  });

  it('fully repays the loan: final closing balance is zero', () => {
    const schedule = generateEMISchedule(baseParams);
    expect(schedule[schedule.length - 1].closingBalance).toBe(0);
  });

  it('month keys are locale independent (English short names)', () => {
    const schedule = generateEMISchedule({ ...baseParams, startDate: '2024-01-15' });
    expect(schedule[0].month).toBe('Jan 2024');
    expect(schedule[1].month).toBe('Feb 2024');
  });

  it('works correctly for a long tenure (240 months)', () => {
    const schedule = generateEMISchedule({
      principal: 2000000,
      annualInterestRate: 8.5,
      tenureMonths: 240,
      startDate: '2020-01-01',
    });
    expect(schedule.length).toBeGreaterThan(100);
    // Final balance should be near zero (small rounding residual is acceptable)
    expect(schedule[schedule.length - 1].closingBalance).toBeLessThan(10);
  });

  it('treats rate as decimal when < 1 (0.0935 = 9.35%)', () => {
    const schedulePercent = generateEMISchedule(baseParams);
    const scheduleDecimal = generateEMISchedule({ ...baseParams, annualInterestRate: 0.0935 });
    expect(schedulePercent.length).toBe(scheduleDecimal.length);
    expect(schedulePercent[0].interestPaid).toBeCloseTo(scheduleDecimal[0].interestPaid, 1);
  });

  it('closing balance never goes negative', () => {
    const schedule = generateEMISchedule(baseParams);
    schedule.forEach(e => expect(e.closingBalance).toBeGreaterThanOrEqual(0));
  });

  it('next entry principalAmount equals previous closingBalance', () => {
    const schedule = generateEMISchedule(baseParams);
    for (let i = 1; i < schedule.length; i++) {
      expect(schedule[i].principalAmount).toBe(schedule[i - 1].closingBalance);
    }
  });

  it('interestPaid for first month = principalAmount * (rate/12)', () => {
    const schedule = generateEMISchedule(baseParams);
    const r = 9.35 / 100 / 12;
    const expectedInterest = Math.round(100000 * r * 100) / 100;
    expect(schedule[0].interestPaid).toBeCloseTo(expectedInterest, 1);
  });
});

// ---------------------------------------------------------------------------
// recalculateAfterPartClosure
// ---------------------------------------------------------------------------

describe('recalculateAfterPartClosure', () => {
  function buildSchedule() {
    return generateEMISchedule({
      principal: 120000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
  }

  it('returns the original schedule reference when the month is not found', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Dec 2099', 10000, 9.35);
    expect(result).toBe(schedule);
  });

  it('sets partClosure on the matched month entry', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Mar 2024', 10000, 9.35);
    const marEntry = result.find(e => e.month === 'Mar 2024')!;
    expect(marEntry.partClosure).toBe(10000);
  });

  it('closing balance of the matched month is reduced by the part closure', () => {
    const schedule = buildSchedule();
    const marBefore = schedule.find(e => e.month === 'Mar 2024')!;
    const result = recalculateAfterPartClosure(schedule, 'Mar 2024', 10000, 9.35);
    const marAfter = result.find(e => e.month === 'Mar 2024')!;
    expect(marAfter.closingBalance).toBeLessThan(marBefore.closingBalance);
  });

  it('subsequent months are recalculated and the loan ends earlier', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Mar 2024', 20000, 9.35);
    expect(result.length).toBeLessThan(schedule.length);
  });

  it('last entry in the recalculated schedule has closingBalance = 0', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Mar 2024', 20000, 9.35);
    expect(result[result.length - 1].closingBalance).toBe(0);
  });

  it('entries before the part-closure month are preserved unchanged', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Mar 2024', 10000, 9.35);
    expect(result[0].month).toBe(schedule[0].month);
    expect(result[0].closingBalance).toBe(schedule[0].closingBalance);
    expect(result[1].month).toBe(schedule[1].month);
    expect(result[1].closingBalance).toBe(schedule[1].closingBalance);
  });

  it('handles part closure on the very first month', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Jan 2024', 20000, 9.35);
    expect(result[0].partClosure).toBe(20000);
    expect(result.length).toBeLessThan(schedule.length);
  });

  it('handles rate as decimal (0.0935) equivalently to percentage (9.35)', () => {
    const schedule = buildSchedule();
    const resultPercent = recalculateAfterPartClosure(schedule, 'Mar 2024', 10000, 9.35);
    const resultDecimal = recalculateAfterPartClosure(schedule, 'Mar 2024', 10000, 0.0935);
    expect(resultPercent.length).toBe(resultDecimal.length);
  });

  it('closing balance never goes negative after recalculation', () => {
    const schedule = buildSchedule();
    const result = recalculateAfterPartClosure(schedule, 'Mar 2024', 10000, 9.35);
    result.forEach(e => expect(e.closingBalance).toBeGreaterThanOrEqual(0));
  });
});

// ---------------------------------------------------------------------------
// calculateRemainingTenure
// ---------------------------------------------------------------------------

describe('calculateRemainingTenure', () => {
  it('returns 0 when balance is 0', () => {
    expect(calculateRemainingTenure(0, 2000, 9.35)).toBe(0);
  });

  it('returns 0 when balance is negative', () => {
    expect(calculateRemainingTenure(-1000, 2000, 9.35)).toBe(0);
  });

  it('returns 0 when emi is 0', () => {
    expect(calculateRemainingTenure(100000, 0, 9.35)).toBe(0);
  });

  it('returns 0 when emi is negative', () => {
    expect(calculateRemainingTenure(100000, -500, 9.35)).toBe(0);
  });

  it('returns 0 when EMI is smaller than monthly interest (term formula undefined)', () => {
    // Monthly interest on 100000 at 9.35% ≈ 779; an EMI of 100 cannot reduce balance
    expect(calculateRemainingTenure(100000, 100, 9.35)).toBe(0);
  });

  it('returns a positive integer for a valid loan scenario', () => {
    const tenure = calculateRemainingTenure(100000, 8757, 9.35);
    expect(tenure).toBeGreaterThan(0);
    expect(Number.isInteger(tenure)).toBe(true);
  });

  it('returns a shorter tenure when the balance is smaller', () => {
    const tenureLarge = calculateRemainingTenure(200000, 8757, 9.35);
    const tenureSmall = calculateRemainingTenure(50000, 8757, 9.35);
    expect(tenureSmall).toBeLessThan(tenureLarge);
  });

  it('handles rate as decimal (0.0935) equivalently to percentage (9.35)', () => {
    const tenurePercent = calculateRemainingTenure(100000, 8757, 9.35);
    const tenureDecimal = calculateRemainingTenure(100000, 8757, 0.0935);
    expect(tenurePercent).toBe(tenureDecimal);
  });

  it('returns a higher tenure for a higher balance at the same EMI and rate', () => {
    const t1 = calculateRemainingTenure(100000, 5000, 9.35);
    const t2 = calculateRemainingTenure(300000, 5000, 9.35);
    expect(t2).toBeGreaterThan(t1);
  });
});

// ---------------------------------------------------------------------------
// calculateInterestSavings
// ---------------------------------------------------------------------------

describe('calculateInterestSavings', () => {
  it('returns a non-negative value for a positive part closure', () => {
    const savings = calculateInterestSavings(50000, 24, 9.35);
    expect(savings).toBeGreaterThanOrEqual(0);
  });

  it('returns 0 for a part closure amount of 0', () => {
    expect(calculateInterestSavings(0, 24, 9.35)).toBe(0);
  });

  it('returns 0 when remaining months is 0', () => {
    expect(calculateInterestSavings(50000, 0, 9.35)).toBe(0);
  });

  it('larger part closure amount produces larger savings', () => {
    const savingsSmall = calculateInterestSavings(10000, 24, 9.35);
    const savingsLarge = calculateInterestSavings(100000, 24, 9.35);
    expect(savingsLarge).toBeGreaterThan(savingsSmall);
  });

  it('more remaining months produces larger savings for the same amount', () => {
    const savingsShort = calculateInterestSavings(50000, 12, 9.35);
    const savingsLong = calculateInterestSavings(50000, 60, 9.35);
    expect(savingsLong).toBeGreaterThan(savingsShort);
  });

  it('handles rate as decimal (0.0935) equivalently to percentage (9.35)', () => {
    const savingsPercent = calculateInterestSavings(50000, 24, 9.35);
    const savingsDecimal = calculateInterestSavings(50000, 24, 0.0935);
    expect(savingsPercent).toBeCloseTo(savingsDecimal, 1);
  });

  it('result is rounded to 2 decimal places', () => {
    const savings = calculateInterestSavings(50000, 24, 9.35);
    const decimalPart = savings.toString().split('.')[1] || '';
    expect(decimalPart.length).toBeLessThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// getEMIScheduleStats
// ---------------------------------------------------------------------------

describe('getEMIScheduleStats', () => {
  it('returns all-zero stats for an empty schedule', () => {
    const stats = getEMIScheduleStats([]);
    expect(stats).toEqual({
      totalEMIs: 0,
      paidEMIs: 0,
      remainingEMIs: 0,
      totalInterest: 0,
      interestPaidSoFar: 0,
      remainingInterest: 0,
      currentBalance: 0,
      totalPartClosures: 0,
    });
  });

  it('counts totalEMIs equal to schedule length', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    const stats = getEMIScheduleStats(schedule);
    expect(stats.totalEMIs).toBe(schedule.length);
  });

  it('counts paidEMIs and remainingEMIs correctly', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    schedule[0].paid = true;
    schedule[1].paid = true;
    const stats = getEMIScheduleStats(schedule);
    expect(stats.paidEMIs).toBe(2);
    expect(stats.remainingEMIs).toBe(schedule.length - 2);
  });

  it('paidEMIs is 0 and remainingEMIs equals totalEMIs when none are paid', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 6,
      startDate: '2024-01-01',
    });
    const stats = getEMIScheduleStats(schedule);
    expect(stats.paidEMIs).toBe(0);
    expect(stats.remainingEMIs).toBe(stats.totalEMIs);
  });

  it('totalInterest equals interestPaidSoFar of the last schedule entry', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    const stats = getEMIScheduleStats(schedule);
    expect(stats.totalInterest).toBe(schedule[schedule.length - 1].interestPaidSoFar);
  });

  it('totalPartClosures sums all non-null partClosure values', () => {
    const schedule = generateEMISchedule({
      principal: 200000,
      annualInterestRate: 9.35,
      tenureMonths: 24,
      startDate: '2024-01-01',
      existingPartClosures: [
        { month: 'Mar 2024', amount: 10000 },
        { month: 'Jun 2024', amount: 15000 },
      ],
    });
    const stats = getEMIScheduleStats(schedule);
    expect(stats.totalPartClosures).toBe(25000);
  });

  it('totalPartClosures is 0 when there are no part closures', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 6,
      startDate: '2024-01-01',
    });
    const stats = getEMIScheduleStats(schedule);
    expect(stats.totalPartClosures).toBe(0);
  });

  it('remainingInterest = totalInterest - interestPaidSoFar', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    schedule[0].paid = true;
    schedule[1].paid = true;
    const stats = getEMIScheduleStats(schedule);
    expect(stats.remainingInterest).toBeCloseTo(stats.totalInterest - stats.interestPaidSoFar, 2);
  });

  it('currentBalance is the closingBalance of the last paid entry', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    schedule[0].paid = true;
    schedule[1].paid = true;
    const stats = getEMIScheduleStats(schedule);
    expect(stats.currentBalance).toBe(schedule[1].closingBalance);
  });

  it('handles a schedule where all EMIs are paid', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    schedule.forEach(e => (e.paid = true));
    const stats = getEMIScheduleStats(schedule);
    expect(stats.paidEMIs).toBe(stats.totalEMIs);
    expect(stats.remainingEMIs).toBe(0);
  });

  it('interestPaidSoFar equals totalInterest when all EMIs are paid', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 12,
      startDate: '2024-01-01',
    });
    schedule.forEach(e => (e.paid = true));
    const stats = getEMIScheduleStats(schedule);
    expect(stats.interestPaidSoFar).toBe(stats.totalInterest);
    expect(stats.remainingInterest).toBe(0);
  });

  it('works correctly with a single-entry schedule', () => {
    const entry = makeEntry({ paid: false, interestPaidSoFar: 750, closingBalance: 0 });
    const stats = getEMIScheduleStats([entry]);
    expect(stats.totalEMIs).toBe(1);
    expect(stats.paidEMIs).toBe(0);
    expect(stats.remainingEMIs).toBe(1);
    expect(stats.totalInterest).toBe(750);
    expect(stats.currentBalance).toBe(0);
  });

  it('currentBalance uses first entry when no EMIs are paid', () => {
    const schedule = generateEMISchedule({
      principal: 100000,
      annualInterestRate: 9.35,
      tenureMonths: 6,
      startDate: '2024-01-01',
    });
    const stats = getEMIScheduleStats(schedule);
    // When no entries are paid, currentEntry falls back to schedule[0]
    expect(stats.currentBalance).toBe(schedule[0].closingBalance);
  });
});

describe('formatMonthKey / calculateInterestSavings', () => {
  it('formats month keys without relying on locale', async () => {
    const { formatMonthKey } = await import('./emiCalculator');
    expect(formatMonthKey(new Date(2026, 11, 5))).toBe('Dec 2026');
  });

  it('treats a 1% rate as 1%, not 100%', () => {
    expect(calculateEMI(120000, 1, 12)).toBeCloseTo(10054.25, 1);
  });

  it('interest savings equal the interest of an equivalent loan', async () => {
    const { calculateInterestSavings } = await import('./emiCalculator');
    const savings = calculateInterestSavings(100000, 120, 9);
    const expected = calculateEMI(100000, 9, 120) * 120 - 100000;
    expect(savings).toBeCloseTo(expected, 0);
  });
});

// ---------------------------------------------------------------------------
// Balance invariants with prepayments (design spec 20.B.5)
// ---------------------------------------------------------------------------
describe('schedule balance invariants', () => {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const expectInvariants = (schedule: EMIEntry[]) => {
    schedule.forEach((e, i) => {
      expect(e.closingBalance).toBe(Math.max(0, r2(e.principalAmount - e.principlePaid - (e.partClosure || 0))));
      if (i + 1 < schedule.length) expect(schedule[i + 1].principalAmount).toBe(e.closingBalance);
    });
  };
  const base = () => generateEMISchedule({
    principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: '2030-11-01',
    existingPartClosures: [{ month: 'Jan 2031', amount: 20000 }, { month: 'Jul 2031', amount: 15000 }],
  });

  it('closing = opening - principal - prepayment and next opening = closing (generated)', () => {
    expectInvariants(base());
    expectInvariants(generateEMISchedule({ principal: 50000, annualInterestRate: 0.07, tenureMonths: 24, startDate: '2030-01-01', existingPartClosures: [] }));
  });

  it('holds after recalculateAfterPartClosure', () => {
    const s = base();
    const next = recalculateAfterPartClosure(s, 'Apr 2031', 10000, 0.09);
    expectInvariants(next);
    expect(next.find((e) => e.month === 'Apr 2031')!.partClosure).toBe(10000);
  });
});
