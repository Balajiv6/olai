import type { TFunction } from 'i18next';
import dayjs from 'dayjs';
import type { PlanStepKind } from '../../types';
import type { GoalProgress, StepView } from '../../utils/goals';

/** Locale-aware "Dec 2026" for a YYYY-MM month. Display only; storage stays YYYY-MM. */
export const monthLabel = (ym: string, locale: string): string => new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(dayjs(`${ym}-01`).toDate());
export const dayLabel = (day: string, locale: string): string => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(dayjs(day).toDate());

/** The "when" of a step as text: a day, a month, or "no date". */
export function whenText(s: Pick<StepView, 'ym' | 'date'>, locale: string, t: TFunction): string {
  if (s.date) return dayLabel(s.date, locale);
  if (s.ym) return monthLabel(s.ym, locale);
  return t('goals.noDate');
}

export const KIND_KEY: Record<PlanStepKind, string> = { step: 'goals.kindStep', task: 'goals.kindTask', amount: 'goals.kindAmount', target: 'goals.kindTarget' };

const num = (n: number, locale: string) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);
export const formatValue = (n: number, unit: string | undefined, locale: string): string => `${num(n, locale)}${unit ? ` ${unit}` : ''}`;

/** One line under the goal title: what the progress style measures. `money` formats a finance amount. */
export function progressLine(p: GoalProgress, locale: string, t: TFunction, money?: (n: number) => string): string {
  if (p.style === 'habit' && p.habit) return t('goals.habitLine', { count: p.habit.weekCount, per: p.habit.perWeek });
  if (p.style === 'measured' && p.target !== undefined) {
    const cur = p.current ?? 0;
    return money ? t('goals.moneyLine', { saved: money(cur), target: money(p.target) }) : t('goals.measuredLine', { current: formatValue(cur, p.unit, locale), target: formatValue(p.target, p.unit, locale) });
  }
  if (p.todos && p.todos.total > 0) return t('goals.todosLine', { done: p.todos.done, total: p.todos.total });
  if (p.steps.total > 0) return t('goals.stepsLine', { done: p.steps.done, total: p.steps.total });
  return t('goals.noPlanYet');
}
