import { COMMON_CURRENCIES } from '../constants/currencies';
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

/**
 * Convert and format an amount for display.
 * Handles conversion between base and secondary currencies using the exchange rate.
 * Defaults (EUR/INR) ensure backward compatibility with existing data.
 *
 * @param amount            - raw amount in sourceCurrency
 * @param displayCurrency   - currency code to format in (e.g. 'EUR', 'USD')
 * @param exchangeRate      - 1 baseCurrency = exchangeRate secondaryCurrency
 * @param sourceCurrency    - currency the amount is in (default: baseCurrencyCode)
 * @param targetCurrency    - currency to convert/display in (usually same as displayCurrency)
 * @param baseCurrencyCode  - primary/base currency code (default 'EUR')
 * @param secondaryCurrencyCode - secondary currency code (default 'INR')
 */
export function formatCurrency(
  amount: number,
  displayCurrency: string,
  exchangeRate: number = 95,
  sourceCurrency: string = 'EUR',
  targetCurrency: string = 'EUR',
  baseCurrencyCode: string = 'EUR',
  secondaryCurrencyCode: string = 'INR',
): string {
  let displayAmount = amount ?? 0;
  if (sourceCurrency !== targetCurrency) {
    if (sourceCurrency === baseCurrencyCode && targetCurrency === secondaryCurrencyCode) {
      displayAmount = displayAmount * exchangeRate;
    } else if (sourceCurrency === secondaryCurrencyCode && targetCurrency === baseCurrencyCode) {
      displayAmount = displayAmount / exchangeRate;
    }
  }
  return formatAmountInCurrency(displayAmount, displayCurrency);
}

/**
 * Convert amount between currencies.
 * Defaults (EUR/INR) ensure backward compatibility.
 */
export function convertAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rate: number = 95,
  baseCurrencyCode: string = 'EUR',
  secondaryCurrencyCode: string = 'INR',
): number {
  if (fromCurrency === toCurrency) return amount;
  if (fromCurrency === baseCurrencyCode && toCurrency === secondaryCurrencyCode) return amount * rate;
  if (fromCurrency === secondaryCurrencyCode && toCurrency === baseCurrencyCode) return amount / rate;
  return amount;
}

/**
 * Amount in `fromCurrency` expressed in the base currency. Guards a missing or non-positive rate
 * (returns the amount unchanged rather than Infinity/NaN). Rate = base-to-secondary (secondary = base x rate).
 */
export function toBaseAmount(amount: number, fromCurrency: string, rate: number, baseCurrencyCode: string, secondaryCurrencyCode: string): number {
  if (fromCurrency === baseCurrencyCode || fromCurrency !== secondaryCurrencyCode) return amount;
  if (!(rate > 0)) return amount;
  return amount / rate;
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

