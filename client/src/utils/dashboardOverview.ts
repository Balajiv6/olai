import dayjs from 'dayjs';
import type { EMIEntry, ExpenseGroup, FitnessDayLog, SavingsGoal, TodoItem, WalkSession } from '../types';
import type { BudgetSummary } from './budgets';
import { OTHER_GROUP_ID } from './expenseGroups';
import { parseMonthKey } from './emiCalculator';
import { dayKey, stepsForDay } from './fitnessHub';

/** Pure helpers for the life-overview dashboard. `today` is always a parameter (no clock reads). */

export const BUDGET_NEAR_PERCENT = 90;
/** An EMI due within this many days shows up in the Today strip. */
export const EMI_SOON_DAYS = 7;

const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function isSameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const isOpen = (todo: TodoItem): boolean => todo.status !== 'done';

const appointmentOf = (todo: TodoItem): Date | null => {
  if (!todo.appointmentDate) return null;
  const d = new Date(todo.appointmentDate);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Whole calendar days from `today` to `target` (local midnight to midnight); negative if past. */
export function daysUntil(target: Date, today: Date): number {
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86400000);
}

export interface NextEmi { entry: EMIEntry; dueDate: Date; daysUntil: number }

/**
 * First unpaid schedule entry. The month comes from the entry key ("Mon YYYY"); the day of month is
 * taken from `loanStartDate` (clamped to the month length), or the 1st when it is missing/invalid.
 */
export function nextEmi(schedule: EMIEntry[], today: Date, loanStartDate?: string): NextEmi | null {
  const entry = schedule.find((e) => e.paid === false);
  if (!entry) return null;
  const month = parseMonthKey(entry.month);
  const start = loanStartDate ? new Date(loanStartDate) : null;
  const wantedDay = start && !Number.isNaN(start.getTime()) ? start.getDate() : 1;
  const monthLength = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const dueDate = new Date(month.getFullYear(), month.getMonth(), Math.min(wantedDay, monthLength));
  return { entry, dueDate, daysUntil: daysUntil(dueDate, today) };
}

const ym = (iso: string): string => dayjs(iso).format('YYYY-MM');

const lastPlanMonth = (goal: SavingsGoal): string | null => {
  const months = (goal.monthlyPlan || []).map((m) => ym(m.month)).filter((m) => m !== 'Invalid Date');
  return months.length ? months.reduce((a, b) => (a > b ? a : b)) : null;
};

/** Open goals, soonest-finishing first (last plan month; no plan last; ties by priority). */
function openGoalsNearestFirst(goals: SavingsGoal[]): SavingsGoal[] {
  const open = goals.filter((g) => !g.isAchieved);
  return [...open].sort((a, b) => {
    const la = lastPlanMonth(a);
    const lb = lastPlanMonth(b);
    if (la !== lb) {
      if (la === null) return 1;
      if (lb === null) return -1;
      return la < lb ? -1 : 1;
    }
    return a.priority - b.priority;
  });
}

/** Goals shown as vessels on the dashboard: behind-plan goals first (by priority), then the remaining open goals nearest first. */
export function pickGoalsForTile(goals: SavingsGoal[], attention: SavingsGoal[], max = 4): SavingsGoal[] {
  const attn = [...attention].filter((g) => !g.isAchieved).sort((a, b) => a.priority - b.priority);
  const ids = new Set(attn.map((g) => g.id));
  return [...attn, ...openGoalsNearestFirst(goals).filter((g) => !ids.has(g.id))].slice(0, Math.max(0, max));
}

/** Planned before the current month is more than actually saved before it (the current month is still in progress). */
export function isGoalOffTrack(goal: SavingsGoal, today: Date): boolean {
  const plan = goal.monthlyPlan || [];
  if (plan.length === 0) return false;
  const current = dayjs(today).format('YYYY-MM');
  const sumTo = (rows: { month: string; amount: number }[]) =>
    rows.filter((r) => ym(r.month) < current).reduce((s, r) => s + r.amount, 0);
  return sumTo(plan) > sumTo(goal.actualPlan || []);
}

export function todaySteps(sessions: WalkSession[], today: Date, fitnessLog?: Record<string, FitnessDayLog>): number {
  const key = dayKey(today);
  return stepsForDay(fitnessLog?.[key], sessions, key).steps;
}

const PRIORITY_RANK: Record<TodoItem['priority'], number> = { high: 0, medium: 1, low: 2 };

/** Open appointments strictly before the start of today, oldest first. */
export function overdueTodos(todos: TodoItem[], today: Date): TodoItem[] {
  const start = startOfDay(today).getTime();
  return todos
    .filter((t) => {
      if (!isOpen(t) || !t.isAppointment) return false;
      const d = appointmentOf(t);
      return d !== null && d.getTime() < start;
    })
    .sort((a, b) => (appointmentOf(a)?.getTime() ?? 0) - (appointmentOf(b)?.getTime() ?? 0));
}

/**
 * To-dos "in action": in progress, or an appointment today. Appointments first (by time), then priority.
 * Overdue items are excluded (they live in the attention tile).
 */
export function todosInAction(todos: TodoItem[], today: Date): TodoItem[] {
  const overdueIds = new Set(overdueTodos(todos, today).map((t) => t.id));
  const isToday = (t: TodoItem): boolean => {
    const d = appointmentOf(t);
    return t.isAppointment && d !== null && isSameLocalDay(d, today);
  };
  return todos
    .filter((t) => isOpen(t) && !overdueIds.has(t.id) && (t.status === 'in progress' || isToday(t)))
    .sort((a, b) => {
      const ta = isToday(a);
      const tb = isToday(b);
      if (ta !== tb) return ta ? -1 : 1;
      if (ta && tb) {
        const byTime = (a.appointmentTime || '').localeCompare(b.appointmentTime || '');
        if (byTime !== 0) return byTime;
      }
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    });
}

export interface OverBudgetCategory { category: string; percent: number }

export function overBudgetCategories(summaries: BudgetSummary[]): OverBudgetCategory[] {
  return summaries
    .filter((s) => s.monthlyLimit > 0 && s.percentSpent > 100)
    .map((s) => ({ category: s.category, percent: s.percentSpent }))
    .sort((a, b) => b.percent - a.percent);
}

export interface OverBudgetGroup { groupId: string; name: string; percent: number }

/**
 * Groups whose summed limits are exceeded (percent = summed spent / summed limit, only categories with a limit > 0 count),
 * worst first. Categories with no entry in `nameToGroup` (not organised yet) are left out and stay plain categories; an unknown group id means `other`. `nameOf` lets the caller translate the group name.
 */
export function overBudgetGroups(
  summaries: BudgetSummary[],
  nameToGroup: Record<string, string>,
  groups: ExpenseGroup[],
  nameOf: (g: ExpenseGroup) => string = (g) => g.name,
): OverBudgetGroup[] {
  const sums = new Map<string, { limit: number; spent: number }>();
  summaries.filter((s) => s.monthlyLimit > 0).forEach((s) => {
    const mapped = nameToGroup[s.category];
    if (!mapped) return; // not organised yet: stays a plain category
    const id = groups.some((g) => g.id === mapped) ? mapped : OTHER_GROUP_ID;
    const cur = sums.get(id) ?? { limit: 0, spent: 0 };
    sums.set(id, { limit: cur.limit + s.monthlyLimit, spent: cur.spent + s.actualSpent });
  });
  const out: OverBudgetGroup[] = [];
  sums.forEach((v, id) => {
    const group = groups.find((g) => g.id === id);
    const percent = (v.spent / v.limit) * 100;
    if (percent > 100) out.push({ groupId: id, name: group ? nameOf(group) : id, percent });
  });
  return out.sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
}

export interface OverBudgetChip { key: string; label: string; percent: number; kind: 'group' | 'category' }

/**
 * Chips for the Budget tile when over budget. Over-budget groups come first, then the over-budget categories that are
 * not inside a listed group (never a category twice). With no group over this is just the categories, worst first.
 */
export function overBudgetChips(
  summaries: BudgetSummary[],
  nameToGroup: Record<string, string>,
  groups: ExpenseGroup[],
  nameOf?: (g: ExpenseGroup) => string,
): OverBudgetChip[] {
  const groupsOver = overBudgetGroups(summaries, nameToGroup, groups, nameOf);
  const listed = new Set(groupsOver.map((g) => g.groupId));
  const inListed = (category: string) => {
    const mapped = nameToGroup[category];
    if (!mapped) return false;
    return listed.has(groups.some((g) => g.id === mapped) ? mapped : OTHER_GROUP_ID);
  };
  return [
    ...groupsOver.map((g) => ({ key: `group:${g.groupId}`, label: g.name, percent: g.percent, kind: 'group' as const })),
    ...overBudgetCategories(summaries).filter((c) => !inListed(c.category))
      .map((c) => ({ key: `category:${c.category}`, label: c.category, percent: c.percent, kind: 'category' as const })),
  ];
}

/** Up to `max` categories nearest their limit (percent only, never amounts); limit > 0, highest percent first, ties alphabetical. */
export function closestToLimit(summaries: BudgetSummary[], max = 3): OverBudgetCategory[] {
  return summaries
    .filter((s) => s.monthlyLimit > 0)
    .map((s) => ({ category: s.category, percent: s.percentSpent }))
    .sort((a, b) => b.percent - a.percent || a.category.localeCompare(b.category))
    .slice(0, Math.max(0, max));
}

/** `none` when no category has a limit > 0. */
export function budgetStatus(summaries: BudgetSummary[]): 'none' | 'under' | 'over' {
  if (!summaries.some((s) => s.monthlyLimit > 0)) return 'none';
  return overBudgetCategories(summaries).length > 0 ? 'over' : 'under';
}

/** Open goals that are behind their plan, by priority. */
export function goalsNeedingAttention(goals: SavingsGoal[], today: Date): SavingsGoal[] {
  return goals.filter((g) => !g.isAchieved && isGoalOffTrack(g, today)).sort((a, b) => a.priority - b.priority);
}

export function stepsProgress(steps: number, goal: number): { fraction: number; reached: boolean } {
  if (!(goal > 0)) return { fraction: 0, reached: false };
  return { fraction: Math.min(1, Math.max(0, steps / goal)), reached: steps >= goal };
}

export interface AttentionItem {
  id: 'emiOverdue' | 'todoOverdue' | 'emiSoon';
  tone: 'bad' | 'warn';
  route: string;
  params: Record<string, string | number>;
}

/** Conditional attention rows in priority order (budget and goals promote their own tiles instead). */
export function buildAttention(input: { emi: { daysUntil: number } | null; overdueCount: number }): AttentionItem[] {
  const out: AttentionItem[] = [];
  const { emi, overdueCount } = input;
  if (emi && emi.daysUntil < 0) out.push({ id: 'emiOverdue', tone: 'bad', route: '/loans', params: { days: -emi.daysUntil } });
  if (overdueCount > 0) out.push({ id: 'todoOverdue', tone: 'bad', route: '/planner?tab=appointments', params: { count: overdueCount } });
  if (emi && emi.daysUntil >= 0 && emi.daysUntil <= EMI_SOON_DAYS) {
    out.push({ id: 'emiSoon', tone: emi.daysUntil === 0 ? 'bad' : 'warn', route: '/loans', params: { days: emi.daysUntil } });
  }
  return out;
}
