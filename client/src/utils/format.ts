/**
 * Locale-aware formatting utilities (P2-9 preparation).
 *
 * All format functions accept an optional locale string.
 * When omitted they fall back to i18n.language, then to 'en'.
 *
 * Usage:
 *   import { formatCurrency, formatDate, formatNumber } from '../utils/format';
 *   formatCurrency(1234.5, 'EUR', 'fr')  → "1 234,50 €"
 *   formatDate('2026-03-20', undefined, 'nl') → "20 mrt. 2026"
 *   formatNumber(0.152, 'en')             → "15.2%"  (with style:'percent')
 */

import i18n from '../i18n';

function resolveLocale(locale?: string): string {
  return locale ?? i18n.language ?? 'en';
}

/**
 * Format a monetary amount using Intl.NumberFormat.
 * @param value   - numeric value
 * @param currency - ISO 4217 currency code, e.g. "EUR", "INR", "USD"
 * @param locale  - BCP 47 locale (optional, falls back to current app locale)
 */
export function formatCurrency(value: number, currency: string, locale?: string): string {
  try {
    return new Intl.NumberFormat(resolveLocale(locale), {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    // Fallback if currency code is unrecognised
    return `${currency} ${value.toFixed(2)}`;
  }
}

/**
 * Format a plain number (no currency symbol).
 */
export function formatNumber(
  value: number,
  locale?: string,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(resolveLocale(locale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    ...options,
  }).format(value);
}

/**
 * Format a date string or Date object.
 * @param value  - ISO date string, timestamp, or Date
 * @param options - Intl.DateTimeFormatOptions (default: medium date)
 * @param locale  - BCP 47 locale (optional)
 */
export function formatDate(
  value: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(resolveLocale(locale), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  }).format(date);
}

/**
 * Format a date as short month + year, e.g. "Mar 2026".
 */
export function formatMonthYear(value: string | number | Date, locale?: string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(resolveLocale(locale), { month: 'short', year: 'numeric' }).format(date);
}

/** Whole number in the active locale (no decimals). */
export function formatInt(value: number, locale?: string): string {
  return formatNumber(Math.round(value), locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
