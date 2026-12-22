import type { CurrencyConfig } from '../types/currency';

export const COMMON_CURRENCIES: CurrencyConfig[] = [
  { code: 'USD', symbol: '$',    name: 'US Dollar',          locale: 'en-US' },
  { code: 'EUR', symbol: '€',    name: 'Euro',               locale: 'en-US' },
  { code: 'GBP', symbol: '£',    name: 'British Pound',      locale: 'en-GB' },
  { code: 'INR', symbol: '₹',    name: 'Indian Rupee',       locale: 'en-IN' },
  { code: 'AED', symbol: 'AED',  name: 'UAE Dirham',         locale: 'en-US' },
  { code: 'SGD', symbol: 'S$',   name: 'Singapore Dollar',   locale: 'en-SG' },
  { code: 'CAD', symbol: 'CA$',  name: 'Canadian Dollar',    locale: 'en-CA' },
  { code: 'AUD', symbol: 'A$',   name: 'Australian Dollar',  locale: 'en-AU' },
  { code: 'JPY', symbol: '¥',    name: 'Japanese Yen',       locale: 'ja-JP' },
  { code: 'CHF', symbol: 'CHF',  name: 'Swiss Franc',        locale: 'de-CH' },
  { code: 'SAR', symbol: 'SAR',  name: 'Saudi Riyal',        locale: 'en-US' },
  { code: 'QAR', symbol: 'QAR',  name: 'Qatari Riyal',       locale: 'en-US' },
  { code: 'MYR', symbol: 'RM',   name: 'Malaysian Ringgit',  locale: 'ms-MY' },
  { code: 'NZD', symbol: 'NZ$',  name: 'New Zealand Dollar', locale: 'en-NZ' },
  { code: 'ZAR', symbol: 'R',    name: 'South African Rand', locale: 'en-ZA' },
  { code: 'BDT', symbol: 'BDT',  name: 'Bangladeshi Taka',   locale: 'en-US' },
  { code: 'LKR', symbol: 'LKR',  name: 'Sri Lankan Rupee',   locale: 'en-US' },
  { code: 'PKR', symbol: 'PKR',  name: 'Pakistani Rupee',    locale: 'en-US' },
  { code: 'SEK', symbol: 'SEK',  name: 'Swedish Krona',      locale: 'sv-SE' },
  { code: 'NOK', symbol: 'NOK',  name: 'Norwegian Krone',    locale: 'nb-NO' },
  { code: 'DKK', symbol: 'DKK',  name: 'Danish Krone',       locale: 'da-DK' },
  { code: 'HKD', symbol: 'HK$',  name: 'Hong Kong Dollar',   locale: 'en-HK' },
  { code: 'CNY', symbol: 'CN¥',  name: 'Chinese Yuan',       locale: 'zh-CN' },
  { code: 'KRW', symbol: '₩',    name: 'South Korean Won',   locale: 'ko-KR' },
  { code: 'BRL', symbol: 'R$',   name: 'Brazilian Real',     locale: 'pt-BR' },
  { code: 'MXN', symbol: 'MX$',  name: 'Mexican Peso',       locale: 'es-MX' },
  { code: 'IDR', symbol: 'IDR',  name: 'Indonesian Rupiah',  locale: 'id-ID' },
  { code: 'THB', symbol: '฿',    name: 'Thai Baht',          locale: 'th-TH' },
  { code: 'VND', symbol: '₫',    name: 'Vietnamese Dong',    locale: 'vi-VN' },
  { code: 'NPR', symbol: 'NPR',  name: 'Nepalese Rupee',     locale: 'en-US' },
];

export const DEFAULT_BASE_CURRENCY: CurrencyConfig =
  COMMON_CURRENCIES.find(c => c.code === 'EUR')!;

export const DEFAULT_SECONDARY_CURRENCY: CurrencyConfig =
  COMMON_CURRENCIES.find(c => c.code === 'INR')!;

export const DEFAULT_EXCHANGE_RATE = 1;
