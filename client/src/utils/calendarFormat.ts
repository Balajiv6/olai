/** Locale formatting for calendar items. Pure; `locale` is always passed in. */
import { parseDayKey } from './fitnessHub';

/** Day number and short month name of a `YYYY-MM-DD` key. */
export function dayParts(key: string, locale: string): { day: string; month: string } {
  const d = parseDayKey(key);
  return { day: String(d.getDate()), month: new Intl.DateTimeFormat(locale, { month: 'short' }).format(d) };
}

/** Long date line, for example "Monday 21 December". */
export const longDay = (key: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDayKey(key));

/** "December 2026" style heading of a month (`month` is 1-12). */
export const monthTitle = (year: number, month: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));

/** Short weekday names for the cells of one grid row (keys of one week). */
export const weekdayNames = (weekKeys: string[], locale: string): string[] =>
  weekKeys.map((k) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(parseDayKey(k)));

/** `HH:mm` in the locale's own clock style; empty for a missing or malformed time. */
export function timeLabel(hhmm: string | undefined, locale: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  return m ? new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(2000, 0, 1, Number(m[1]), Number(m[2]))) : '';
}
