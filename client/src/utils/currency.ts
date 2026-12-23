import { COMMON_CURRENCIES } from '../constants/currencies';
import { APP_CURRENCY } from './euroMigration';
import {
  formatMonthYear as fmtMonthYearIntl,
} from './format';

/**
 * Format an amount in the given currency code.
 * EUR and INR use their established symbol format.
 * All other currencies use Intl.NumberFormat with narrowSymbol.
 */
export function formatAmountInCurrency(amount: number, currencyCode: string): string {
  const value = amount ?? 0;
  if (currencyCode === 'EUR') {
    return `€${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  if (currencyCode === 'INR') {
    return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  const currInfo = COMMON_CURRENCIES.find(c => c.code === currencyCode);
  try {
    return new Intl.NumberFormat(currInfo?.locale || 'en-US', {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    const symbol = currInfo?.symbol || currencyCode;
    return `${symbol}${value.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
}

/** The one money formatter of the app: always the app currency (euro). */
export function formatMoney(amount: number): string {
  return formatAmountInCurrency(amount, APP_CURRENCY);
}

/** Format a date string as "Apr 2024" — locale-aware (month + year). */
export function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    return fmtMonthYearIntl(dateStr);
  } catch {
    return dateStr;
  }
}

