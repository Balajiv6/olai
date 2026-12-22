export interface CurrencyConfig {
  /** ISO 4217 code e.g. "EUR", "USD", "INR" */
  code: string;
  /** Display symbol e.g. "€", "$", "₹" */
  symbol: string;
  /** Human readable name e.g. "Euro" */
  name: string;
  /** Locale string for Intl.NumberFormat e.g. "en-DE", "en-US" */
  locale: string;
}

