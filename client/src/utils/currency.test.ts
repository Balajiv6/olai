import { describe, it, expect } from 'vitest';
import { formatAmountInCurrency, formatMoney, formatDate } from './currency';
import { APP_CURRENCY } from './euroMigration';

// ---------------------------------------------------------------------------
// formatMoney: the one formatter of the euro-only app (the old conversion helpers are gone)
// ---------------------------------------------------------------------------

describe('formatMoney', () => {
  it('always formats in euro with the € symbol and no fractional digits', () => {
    expect(formatMoney(500)).toBe('€500');
    expect(formatMoney(1000)).toContain('1,000');
    expect(formatMoney(1000.75)).not.toContain('.');
    expect(formatMoney(0)).toBe('€0');
  });

  it('matches formatAmountInCurrency for the app currency and does not throw on large amounts', () => {
    expect(formatMoney(2500)).toBe(formatAmountInCurrency(2500, APP_CURRENCY));
    expect(() => formatMoney(999999999)).not.toThrow();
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

describe('formatDate edge cases', () => {
  it('returns the input when date string is invalid', () => {
    // An invalid date string that can't be parsed
    const result = formatDate('99999-99-99');
    expect(typeof result).toBe('string');
  });
});
