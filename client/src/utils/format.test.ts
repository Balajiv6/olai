import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock i18n before importing format utilities
vi.mock('../i18n', () => ({
  default: { language: 'en' },
}));

import {
  formatCurrency,
  formatNumber,
  formatDate,
  formatMonthYear,
} from './format';

describe('formatCurrency', () => {
  it('formats EUR value in English locale', () => {
    const result = formatCurrency(1234.5, 'EUR', 'en');
    expect(result).toContain('1,234.50');
    expect(result).toContain('€');
  });

  it('formats INR value in English locale', () => {
    const result = formatCurrency(50000, 'INR', 'en');
    expect(result).toContain('₹');
  });

  it('formats USD value in English locale', () => {
    const result = formatCurrency(999.99, 'USD', 'en');
    expect(result).toContain('$');
    expect(result).toContain('999.99');
  });

  it('formats zero correctly', () => {
    const result = formatCurrency(0, 'EUR', 'en');
    expect(result).toContain('0.00');
  });

  it('formats negative values', () => {
    const result = formatCurrency(-500, 'EUR', 'en');
    expect(result).toContain('500.00');
  });

  it('falls back gracefully for invalid currency code', () => {
    const result = formatCurrency(100, 'INVALID', 'en');
    // Should fall back to "INVALID 100.00"
    expect(result).toContain('100.00');
  });

  it('uses i18n language when no locale provided', () => {
    const result = formatCurrency(100, 'EUR');
    expect(result).toBeTruthy();
  });

  it('formats French locale correctly', () => {
    const result = formatCurrency(1234.5, 'EUR', 'fr');
    // In French locale, thousands separator is a space and decimal is a comma
    expect(result).toContain('€');
  });
});

describe('formatNumber', () => {
  it('formats a number with 2 decimal places', () => {
    const result = formatNumber(1234.567, 'en');
    expect(result).toBe('1,234.57');
  });

  it('formats zero', () => {
    const result = formatNumber(0, 'en');
    expect(result).toBe('0.00');
  });

  it('formats negative number', () => {
    const result = formatNumber(-42.5, 'en');
    expect(result).toBe('-42.50');
  });

  it('uses custom options when provided', () => {
    const result = formatNumber(0.5, 'en', {
      style: 'percent',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    expect(result).toBe('50%');
  });

  it('uses i18n language when no locale provided', () => {
    const result = formatNumber(100);
    expect(result).toBeTruthy();
  });

  it('formats large numbers with commas', () => {
    const result = formatNumber(1000000, 'en');
    expect(result).toBe('1,000,000.00');
  });
});

describe('formatDate', () => {
  it('formats a date string in English', () => {
    const result = formatDate('2026-03-20', undefined, 'en');
    expect(result).toContain('2026');
    expect(result).toContain('Mar');
    expect(result).toContain('20');
  });

  it('formats a Date object', () => {
    const date = new Date(2026, 2, 20); // March 20, 2026
    const result = formatDate(date, undefined, 'en');
    expect(result).toContain('2026');
  });

  it('formats a numeric timestamp', () => {
    const ts = new Date('2026-01-15').getTime();
    const result = formatDate(ts, undefined, 'en');
    expect(result).toContain('2026');
  });

  it('returns the original value for invalid date', () => {
    const result = formatDate('not-a-date');
    expect(result).toBe('not-a-date');
  });

  it('uses custom options', () => {
    const result = formatDate('2026-03-20', { month: 'long', year: 'numeric' }, 'en');
    expect(result).toContain('March');
    expect(result).toContain('2026');
  });

  it('formats Dutch locale', () => {
    const result = formatDate('2026-03-20', undefined, 'nl');
    expect(result).toContain('2026');
  });

  it('uses i18n language when no locale provided', () => {
    const result = formatDate('2026-03-20');
    expect(result).toContain('2026');
  });
});

describe('formatMonthYear', () => {
  it('returns month and year in English', () => {
    const result = formatMonthYear('2026-03-20', 'en');
    expect(result).toContain('Mar');
    expect(result).toContain('2026');
  });

  it('formats January correctly', () => {
    const result = formatMonthYear('2026-01-01', 'en');
    expect(result).toContain('Jan');
  });

  it('formats December correctly', () => {
    const result = formatMonthYear(new Date(2025, 11, 31), 'en');
    expect(result).toContain('Dec');
    expect(result).toContain('2025');
  });

  it('uses i18n language when no locale provided', () => {
    const result = formatMonthYear('2026-03-20');
    expect(result).toBeTruthy();
  });
});
