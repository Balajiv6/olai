import { useCallback, useMemo } from 'react';
import { useAppData } from '../../context/AppContext';
import { useMask } from '../../context/PrivacyContext';
import { convertAmount, formatCurrency, toBaseAmount } from '../../utils/currency';
import { isSavingsGoal, measuredValueFor, type AnyGoal, type PlanContext } from '../../utils/goals';
import type { Goal, SavingsGoal, TodoItem } from '../../types';

/** Reads and writes goals of every area. Finance goals live in `savingsGoals`, the others in `goals`. */
export function useGoalStore() {
  const { data, updateData } = useAppData();
  const savings: SavingsGoal[] = useMemo(() => data?.savingsGoals ?? [], [data?.savingsGoals]);
  const goals: Goal[] = useMemo(() => data?.goals ?? [], [data?.goals]);
  const todos: TodoItem[] = useMemo(() => data?.todos ?? [], [data?.todos]);
  const entries = data?.fitnessEntries;

  /** Plan context of one goal: the to-dos and the latest measured value (weight reads body measurements). */
  const ctxFor = useCallback((g: AnyGoal): PlanContext => ({ todos, measured: measuredValueFor(g, entries ?? []) }), [todos, entries]);

  /** Saves one goal (and optionally the to-dos a plan edit created or changed) in a single write. */
  const commit = useCallback(async (next: AnyGoal, nextTodos?: TodoItem[]) => {
    const patch: Partial<NonNullable<typeof data>> = {};
    if (isSavingsGoal(next)) patch.savingsGoals = savings.map((g) => (g.id === next.id ? next : g));
    else patch.goals = goals.some((g) => g.id === next.id) ? goals.map((g) => (g.id === next.id ? next : g)) : [...goals, next];
    if (nextTodos) patch.todos = nextTodos;
    await updateData(patch);
  }, [savings, goals, updateData]);

  const remove = useCallback(async (g: AnyGoal) => {
    if (isSavingsGoal(g)) await updateData({ savingsGoals: savings.filter((x) => x.id !== g.id) });
    else await updateData({ goals: goals.filter((x) => x.id !== g.id) });
  }, [savings, goals, updateData]);

  const commitMany = useCallback(async (patch: { savingsGoals?: SavingsGoal[]; goals?: Goal[] }) => { await updateData(patch); }, [updateData]);

  return { data, savings, goals, todos, ctxFor, commit, remove, commitMany, updateData };
}

/** Currency formatters for the goal screens, in the user's display currency (privacy mask applied). */
export function useGoalMoney() {
  const { data } = useAppData();
  const { mask } = useMask();
  const settings = data?.settings;
  const base = settings?.baseCurrencyCode || '';
  const second = settings?.secondaryCurrencyCode || '';
  const curr = settings?.displayCurrency || base;
  const rate = settings?.eurToInrRate ?? 1;
  /** Amount in its own currency, shown in the display currency. */
  const fc = (amount: number, src: string = base) => mask(formatCurrency(amount, curr, rate, src, curr, base, second));
  /** Goal currency to the base currency (a bad rate leaves it unchanged). */
  const toBase = (amount: number, from: string) => toBaseAmount(amount, from || base, rate, base, second);
  const fromBase = (amount: number, to: string) => (!to || to === base || !(rate > 0) ? amount : convertAmount(amount, base, to, rate, base, second));
  return { fc, toBase, fromBase, base, curr };
}
