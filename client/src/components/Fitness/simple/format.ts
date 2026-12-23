export { formatInt } from '../../../utils/format';

export const formatKg = (n: number, locale?: string) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);

export const formatVolumeL = (ml: number, locale?: string) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(ml / 1000)} L`;
