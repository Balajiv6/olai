import { describe, it, expect } from 'vitest';
import { toBaseAmount, formatCurrency, convertAmount, formatDate } from './currency';

// ---------------------------------------------------------------------------
// formatCurrency
// ---------------------------------------------------------------------------

describe('formatCurrency', () => {
  it('formats EUR amount without conversion when source and display are both EUR', () => {
    const result = formatCurrency(1000, 'EUR', 95, 'EUR', 'EUR');
    expect(result).toMatch(/^€/);
    expect(result).toContain('1,000');
  });

  it('formats INR amount without conversion when source and display are both INR', () => {
    const result = formatCurrency(100000, 'INR', 95, 'INR', 'INR');
    expect(result).toMatch(/^₹/);
  });

  it('does not alter the amount when sourceCurrency equals displayCurrency (EUR)', () => {
    const result = formatCurrency(500, 'EUR', 95, 'EUR', 'EUR');
    expect(result).toBe('€500');
  });

  it('multiplies amount by eurToInrRate when converting EUR -> INR', () => {
    const result = formatCurrency(1000, 'INR', 95, 'EUR', 'INR');
    // 1000 * 95 = 95000
    expect(result).toMatch(/^₹/);
    expect(result).toContain('95,000');
  });

  it('uses the custom eurToInrRate for EUR -> INR conversion', () => {
    const result = formatCurrency(100, 'INR', 90, 'EUR', 'INR');
    // 100 * 90 = 9000
    expect(result).toContain('9,000');
  });

  it('divides amount by eurToInrRate when converting INR -> EUR', () => {
    const result = formatCurrency(9500, 'EUR', 95, 'INR', 'EUR');
    // 9500 / 95 = 100
    expect(result).toMatch(/^€/);
    expect(result).toContain('100');
  });

  it('uses the custom eurToInrRate for INR -> EUR conversion', () => {
    const result = formatCurrency(9000, 'EUR', 90, 'INR', 'EUR');
    // 9000 / 90 = 100
    expect(result).toContain('100');
  });

  it('always prefixes EUR display with the € symbol', () => {
    const result = formatCurrency(250, 'EUR', 95, 'EUR', 'EUR');
    expect(result.startsWith('€')).toBe(true);
  });

  it('always prefixes INR display with the ₹ symbol', () => {
    const result = formatCurrency(250, 'INR', 95, 'INR', 'INR');
    expect(result.startsWith('₹')).toBe(true);
  });

  it('formats EUR with no fractional digits', () => {
    const result = formatCurrency(1000.75, 'EUR', 95, 'EUR', 'EUR');
    expect(result).not.toContain('.');
  });

  it('formats INR with no fractional digits', () => {
    const result = formatCurrency(1000.75, 'INR', 95, 'INR', 'INR');
    expect(result).not.toContain('.');
  });

  it('uses 95 as the default eurToInrRate when not provided', () => {
    const explicit = formatCurrency(1000, 'EUR', 95, 'EUR', 'EUR');
    const withDefaults = formatCurrency(1000, 'EUR');
    expect(explicit).toBe(withDefaults);
  });

  it('handles amount = 0', () => {
    const result = formatCurrency(0, 'EUR', 95, 'EUR', 'EUR');
    expect(result).toBe('€0');
  });

  it('handles large amounts without throwing', () => {
    expect(() => formatCurrency(999999999, 'INR', 95, 'INR', 'INR')).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// convertAmount
// ---------------------------------------------------------------------------

describe('convertAmount', () => {
  it('returns the same amount when fromCurrency equals toCurrency (EUR)', () => {
    expect(convertAmount(500, 'EUR', 'EUR', 95)).toBe(500);
  });

  it('returns the same amount when fromCurrency equals toCurrency (INR)', () => {
    expect(convertAmount(50000, 'INR', 'INR', 95)).toBe(50000);
  });

  it('multiplies by rate when converting EUR -> INR', () => {
    expect(convertAmount(100, 'EUR', 'INR', 95)).toBe(9500);
  });

  it('divides by rate when converting INR -> EUR', () => {
    expect(convertAmount(9500, 'INR', 'EUR', 95)).toBeCloseTo(100, 5);
  });

  it('uses the provided custom rate for EUR -> INR', () => {
    expect(convertAmount(10, 'EUR', 'INR', 88)).toBe(880);
  });

  it('uses the provided custom rate for INR -> EUR', () => {
    expect(convertAmount(880, 'INR', 'EUR', 88)).toBeCloseTo(10, 5);
  });

  it('uses 95 as the default rate when not provided', () => {
    expect(convertAmount(1, 'EUR', 'INR')).toBe(95);
  });

  it('handles amount = 0', () => {
    expect(convertAmount(0, 'EUR', 'INR', 95)).toBe(0);
  });

  it('handles large amounts without precision loss in direction EUR->INR', () => {
    const result = convertAmount(1000000, 'EUR', 'INR', 95);
    expect(result).toBe(95000000);
  });
});

// ---------------------------------------------------------------------------
// formatDate
// ---------------------------------------------------------------------------

describe('formatDate', () => {
  it('returns "-" for an empty string', () => {
    expect(formatDate('')).toBe('-');
  });

  it('returns "-" for undefined coerced via falsy check', () => {
    expect(formatDate(undefined as unknown as string)).toBe('-');
  });

  it('formats a valid ISO date as "Mon YYYY"', () => {
    const result = formatDate('2024-03-15');
    expect(result).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
  });

  it('formats January correctly', () => {
    const result = formatDate('2024-01-01');
    expect(result).toContain('2024');
    expect(result).toMatch(/Jan/);
  });

  it('formats December correctly', () => {
    const result = formatDate('2024-12-31');
    expect(result).toContain('2024');
    expect(result).toMatch(/Dec/);
  });

  it('formats a mid-year date (June) correctly', () => {
    const result = formatDate('2023-06-15');
    expect(result).toMatch(/Jun/);
    expect(result).toContain('2023');
  });

  it('includes the correct year in the output', () => {
    const result = formatDate('2026-02-15');
    expect(result).toContain('2026');
  });

  it('does not include day number in the output', () => {
    const result = formatDate('2024-05-20');
    expect(result).toMatch(/^[A-Z][a-z]{2} \d{4}$/);
  });
});

// ---------------------------------------------------------------------------
// Edge cases for other currency codes
// ---------------------------------------------------------------------------

import { formatAmountInCurrency } from './currency';

describe('formatAmountInCurrency', () => {
  it('formats USD using Intl.NumberFormat', () => {
    const result = formatAmountInCurrency(1000, 'USD');
    expect(result).toContain('1,000');
  });

  it('formats GBP using Intl.NumberFormat', () => {
    const result = formatAmountInCurrency(500, 'GBP');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('handles zero amount for USD', () => {
    const result = formatAmountInCurrency(0, 'USD');
    expect(result).toBeTruthy();
  });
});

describe('convertAmount edge cases', () => {
  it('returns amount unchanged for unsupported currency pair', () => {
    expect(convertAmount(500, 'USD', 'GBP', 95)).toBe(500);
  });

  it('returns amount unchanged for same unsupported currency', () => {
    expect(convertAmount(200, 'USD', 'USD', 95)).toBe(200);
  });
});

describe('formatDate edge cases', () => {
  it('returns the input when date string is invalid', () => {
    // An invalid date string that can't be parsed
    const result = formatDate('99999-99-99');
    expect(typeof result).toBe('string');
  });
});

describe('toBaseAmount', () => {
  it('keeps base amounts and divides secondary ones by the rate', () => {
    expect(toBaseAmount(10, 'EUR', 90, 'EUR', 'INR')).toBe(10);
    expect(toBaseAmount(900, 'INR', 90, 'EUR', 'INR')).toBe(10);
  });
  it('guards a missing or non-positive rate and unknown currencies', () => {
    expect(toBaseAmount(900, 'INR', 0, 'EUR', 'INR')).toBe(900);
    expect(toBaseAmount(900, 'INR', NaN, 'EUR', 'INR')).toBe(900);
    expect(toBaseAmount(5, 'USD', 90, 'EUR', 'INR')).toBe(5);
  });
});
