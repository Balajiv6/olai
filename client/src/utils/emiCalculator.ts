/**
 * EMI Calculator Utility
 * Implements the Reducing Balance EMI formula
 *
 * EMI = P × r × (1+r)^n / ((1+r)^n - 1)
 *
 * Where:
 *   P = Principal loan amount
 *   r = Monthly interest rate (annual rate / 12)
 *   n = Tenure in months
 */

import type { EMIEntry } from '../types';

export interface EMICalculationParams {
  principal: number;           // Loan principal amount
  annualInterestRate: number;  // Annual interest rate (e.g., 0.085 for 8.5%)
  tenureMonths: number;        // Loan tenure in months
  startDate: string;           // Loan start date (ISO format)
  prepaymentAmount?: number;   // Amount already prepaid (optional)
  existingPartClosures?: { month: string; amount: number }[];  // Existing part closures
}

export interface EMIResult {
  emi: number;                 // Monthly EMI amount
  totalPayment: number;        // Total amount to be paid
  totalInterest: number;       // Total interest to be paid
}

/**
 * Calculate EMI using the reducing balance formula
 *
 * @param principal - Loan principal amount
 * @param annualInterestRate - Annual interest rate (9.35 for 9.35% or 0.0935)
 * @param tenureMonths - Loan tenure in months
 * @returns Monthly EMI amount
 */
export function calculateEMI(
  principal: number,
  annualInterestRate: number,
  tenureMonths: number
): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualInterestRate <= 0) return principal / tenureMonths;

  // If rate > 1, treat as percentage (9.35), else as decimal (0.0935)
  const rate = annualInterestRate >= 1 ? annualInterestRate / 100 : annualInterestRate;
  const r = rate / 12; // Monthly interest rate
  const n = tenureMonths;

  // EMI = P × r × (1+r)^n / ((1+r)^n - 1)
  const rPowN = Math.pow(1 + r, n);
  const emi = (principal * r * rPowN) / (rPowN - 1);

  return Math.round(emi * 100) / 100; // Round to 2 decimal places
}

/**
 * Calculate EMI summary (EMI, total payment, total interest)
 */
export function calculateEMISummary(
  principal: number,
  annualInterestRate: number,
  tenureMonths: number
): EMIResult {
  const emi = calculateEMI(principal, annualInterestRate, tenureMonths);
  const totalPayment = emi * tenureMonths;
  const totalInterest = totalPayment - principal;

  return {
    emi: Math.round(emi),
    totalPayment: Math.round(totalPayment),
    totalInterest: Math.round(totalInterest),
  };
}

// Helper: Round to 2 decimal places (like Excel ROUND)
const round2 = (n: number) => Math.round(n * 100) / 100;

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Locale-independent month key such as "Jan 2024" (must match parseMonthKey). */
export function formatMonthKey(date: Date): string {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Generate full EMI schedule with month-by-month breakdown
 * Uses formulas:
 *   - Interest = ROUND((((rate/100)/12) * Principal), 2)
 *   - Principle paid = EMI - Interest
 *   - Closing Balance = ROUND((Principal - Principle paid - Part Closure), 2)
 *
 * @param params - EMI calculation parameters
 * @returns Array of EMIEntry objects for each month
 */
export function generateEMISchedule(params: EMICalculationParams): EMIEntry[] {
  const {
    principal,
    annualInterestRate,
    tenureMonths,
    startDate,
    prepaymentAmount = 0,
    existingPartClosures = [],
  } = params;

  if (principal <= 0 || tenureMonths <= 0) return [];

  // If rate > 1, treat as percentage (9.35), else as decimal (0.0935)
  const rate = annualInterestRate >= 1 ? annualInterestRate / 100 : annualInterestRate;
  const r = rate / 12; // Monthly interest rate
  const emi = calculateEMI(principal - prepaymentAmount, annualInterestRate, tenureMonths);

  const schedule: EMIEntry[] = [];
  let openingBalance = principal - prepaymentAmount;
  let interestPaidSoFar = 0;
  let principalPaidSoFar = prepaymentAmount;

  // Parse start date
  const start = new Date(startDate);

  // Create a map of part closures by month
  const partClosureMap = new Map<string, number>();
  existingPartClosures.forEach(pc => {
    partClosureMap.set(pc.month, pc.amount);
  });

  for (let i = 0; i < tenureMonths; i++) {
    // Calculate month
    const monthDate = new Date(start);
    monthDate.setMonth(monthDate.getMonth() + i);
    const monthKey = formatMonthKey(monthDate);

    // Interest = ROUND((((rate/100)/12) * Principal), 2)
    const interestForMonth = round2(openingBalance * r);

    // Principle paid = EMI - Interest
    // Never repay more than what is outstanding; the last instalment clears any rounding residue.
    const isLastScheduled = i === tenureMonths - 1;
    const principalForMonth = isLastScheduled
      ? openingBalance
      : round2(Math.min(emi - interestForMonth, openingBalance));

    // Check for part closure this month
    const partClosure = partClosureMap.get(monthKey) || null;

    // Closing Balance = ROUND((Principal - Principle paid - Part Closure), 2)
    let closingBalance = round2(openingBalance - principalForMonth - (partClosure || 0));

    // Ensure we don't go negative
    closingBalance = Math.max(0, closingBalance);

    // Update running totals
    interestPaidSoFar = round2(interestPaidSoFar + interestForMonth);
    principalPaidSoFar = round2(principalPaidSoFar + principalForMonth + (partClosure || 0));

    // Preclosure amount (outstanding + some buffer for processing)
    const preclosureAmount = round2(closingBalance * 1.02); // 2% processing fee estimate

    const entry: EMIEntry = {
      month: monthKey,
      principalAmount: openingBalance,
      emiAmount: round2(Math.min(emi, principalForMonth + interestForMonth)),
      interestPaid: interestForMonth,
      principlePaid: principalForMonth,
      closingBalance: closingBalance,
      closingBalanceWithPayment: closingBalance,
      interestPaidSoFar: interestPaidSoFar,
      preclosureAmount: preclosureAmount,
      principalPaidSoFar: principalPaidSoFar,
      partClosure: partClosure,
      paid: false,
    };

    schedule.push(entry);

    // Update opening balance for next month (next month's principal = this month's closing)
    openingBalance = closingBalance;

    // If loan is paid off, stop
    if (openingBalance <= 0) break;
  }

  return schedule;
}

/**
 * Recalculate schedule after a part closure
 * The remaining balance is recalculated but EMI stays the same (tenure reduces)
 *
 * @param currentSchedule - Current EMI schedule
 * @param partClosureMonth - Month of part closure
 * @param partClosureAmount - Amount of part closure
 * @param annualInterestRate - Annual interest rate
 * @returns Updated EMI schedule
 */
export function recalculateAfterPartClosure(
  currentSchedule: EMIEntry[],
  partClosureMonth: string,
  partClosureAmount: number,
  annualInterestRate: number
): EMIEntry[] {
  const partClosureIndex = currentSchedule.findIndex(e => e.month === partClosureMonth);
  if (partClosureIndex === -1) return currentSchedule;

  // If rate > 1, treat as percentage (9.35), else as decimal (0.0935)
  const rate = annualInterestRate >= 1 ? annualInterestRate / 100 : annualInterestRate;
  const r = rate / 12;
  const emi = currentSchedule[0]?.emiAmount || 0;

  // Copy entries up to and including the part closure month
  const newSchedule = currentSchedule.slice(0, partClosureIndex + 1).map((entry, i) => {
    if (i === partClosureIndex) {
      // Recalculate this month with formatting formulas
      const interest = round2(entry.principalAmount * r);
      const principlePaid = round2(emi - interest);
      const closingBalance = round2(entry.principalAmount - principlePaid - partClosureAmount);
      return {
        ...entry,
        partClosure: partClosureAmount,
        interestPaid: interest,
        principlePaid: principlePaid,
        closingBalance: Math.max(0, closingBalance),
        closingBalanceWithPayment: Math.max(0, closingBalance),
      };
    }
    return { ...entry };
  });

  // Get the closing balance after part closure
  let openingBalance = newSchedule[partClosureIndex].closingBalance;

  let interestPaidSoFar = newSchedule[partClosureIndex].interestPaidSoFar;
  let principalPaidSoFar = round2(newSchedule[partClosureIndex].principalPaidSoFar + partClosureAmount);

  // Update the part closure entry
  newSchedule[partClosureIndex].principalPaidSoFar = principalPaidSoFar;

  // Continue from next month until loan is paid off
  const lastEntry = newSchedule[partClosureIndex];
  const lastDate = parseMonthKey(lastEntry.month);

  let monthIndex = 1;
  while (openingBalance > 0) {
    const monthDate = new Date(lastDate);
    monthDate.setMonth(monthDate.getMonth() + monthIndex);
    const monthKey = formatMonthKey(monthDate);

    // Interest = ROUND((((rate/100)/12) * Principal), 2)
    const interestForMonth = round2(openingBalance * r);
    // Principle paid = EMI - Interest
    const principalForMonth = round2(Math.min(emi - interestForMonth, openingBalance));
    // Closing Balance = ROUND((Principal - Principle paid), 2)
    const closingBalance = round2(openingBalance - principalForMonth);

    interestPaidSoFar = round2(interestPaidSoFar + interestForMonth);
    principalPaidSoFar = round2(principalPaidSoFar + principalForMonth);

    const entry: EMIEntry = {
      month: monthKey,
      principalAmount: openingBalance,
      emiAmount: openingBalance + interestForMonth < emi ? round2(openingBalance + interestForMonth) : emi,
      interestPaid: interestForMonth,
      principlePaid: principalForMonth,
      closingBalance: Math.max(0, closingBalance),
      closingBalanceWithPayment: Math.max(0, closingBalance),
      interestPaidSoFar: interestPaidSoFar,
      preclosureAmount: round2(Math.max(0, closingBalance) * 1.02),
      principalPaidSoFar: principalPaidSoFar,
      partClosure: null,
      paid: false,
    };

    newSchedule.push(entry);
    openingBalance = Math.max(0, closingBalance);
    monthIndex++;

    // Safety limit to prevent infinite loops
    if (monthIndex > 600) break;
  }

  return newSchedule;
}

/**
 * Parse month key like "Jan 2024" to Date
 */
export function parseMonthKey(monthKey: string): Date {
  const parts = monthKey.split(' ');
  const monthStr = parts[0];
  const year = parseInt(parts[1]);

  const monthMap: Record<string, number> = {
    'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
    'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11,
  };

  return new Date(year, monthMap[monthStr] || 0, 1);
}

/**
 * Calculate remaining tenure after part closures
 */
export function calculateRemainingTenure(
  currentBalance: number,
  emi: number,
  annualInterestRate: number
): number {
  if (currentBalance <= 0 || emi <= 0) return 0;

  // If rate > 1, treat as percentage (9.35), else as decimal (0.0935)
  const rate = annualInterestRate >= 1 ? annualInterestRate / 100 : annualInterestRate;
  const r = rate / 12;

  // Using the formula: n = -log(1 - P*r/EMI) / log(1+r)
  const term = 1 - (currentBalance * r) / emi;
  if (term <= 0) return 0;

  const n = -Math.log(term) / Math.log(1 + r);
  return Math.ceil(n);
}

/**
 * Calculate interest savings from part closure
 */
export function calculateInterestSavings(
  partClosureAmount: number,
  remainingMonths: number,
  annualInterestRate: number
): number {
  // If rate > 1, treat as percentage (9.35), else as decimal (0.0935)
  const rate = annualInterestRate >= 1 ? annualInterestRate / 100 : annualInterestRate;
  const r = rate / 12;
  
  // Keeping the tenure fixed, the part-closure amount would have been repaid as its own
  // reducing-balance loan: savings = (its EMI x months) - amount.
  if (partClosureAmount <= 0 || remainingMonths <= 0) return 0;
  if (r <= 0) return 0;
  const growth = Math.pow(1 + r, remainingMonths);
  const shareEmi = (partClosureAmount * r * growth) / (growth - 1);
  const savings = shareEmi * remainingMonths - partClosureAmount;

  return round2(savings);
}

/**
 * Get EMI schedule statistics
 */
export function getEMIScheduleStats(schedule: EMIEntry[]): {
  totalEMIs: number;
  paidEMIs: number;
  remainingEMIs: number;
  totalInterest: number;
  interestPaidSoFar: number;
  remainingInterest: number;
  currentBalance: number;
  totalPartClosures: number;
} {
  if (schedule.length === 0) {
    return {
      totalEMIs: 0,
      paidEMIs: 0,
      remainingEMIs: 0,
      totalInterest: 0,
      interestPaidSoFar: 0,
      remainingInterest: 0,
      currentBalance: 0,
      totalPartClosures: 0,
    };
  }

  const paidEMIs = schedule.filter(e => e.paid).length;
  const lastPaidIndex = (() => { for (let i = schedule.length - 1; i >= 0; i--) { if (schedule[i].paid) return i; } return -1; })();
  const lastEntry = schedule[schedule.length - 1];
  const currentEntry = lastPaidIndex >= 0 ? schedule[lastPaidIndex] : schedule[0];

  const totalInterest = lastEntry.interestPaidSoFar;
  const interestPaidSoFar = currentEntry.interestPaidSoFar;
  const totalPartClosures = schedule.reduce((sum, e) => sum + (e.partClosure || 0), 0);

  return {
    totalEMIs: schedule.length,
    paidEMIs,
    remainingEMIs: schedule.length - paidEMIs,
    totalInterest,
    interestPaidSoFar,
    remainingInterest: totalInterest - interestPaidSoFar,
    currentBalance: currentEntry.closingBalance,
    totalPartClosures,
  };
}
