import { describe, it, expect } from 'vitest';
import type { EMIEntry, SavingsGoal, TodoItem, WalkSession } from '../types';
import type { BudgetSummary } from './budgets';
import { DEFAULT_GROUPS } from './expenseGroups';
import {
  BUDGET_NEAR_PERCENT, buildAttention, budgetStatus, goalsNeedingAttention, overBudgetCategories, overdueTodos, stepsProgress, todosInAction,
  closestToLimit, overBudgetChips, overBudgetGroups, pickGoalsForTile, daysUntil, isGoalOffTrack, isSameLocalDay, nextEmi, todaySteps,
} from './dashboardOverview';

const TODAY = new Date(2031, 4, 15, 14, 30); // 15 May 2031, afternoon (arbitrary fixed test date)

const todo = (over: Partial<TodoItem>): TodoItem => ({ id: 'x', name: 'x', priority: 'low', status: 'yet to start', isAppointment: false, ...over });
const emi = (month: string, paid: boolean): EMIEntry => ({
  month, principalAmount: 0, emiAmount: 100, interestPaid: 0, principlePaid: 0, closingBalance: 0, closingBalanceWithPayment: 0,
  interestPaidSoFar: 0, preclosureAmount: 0, principalPaidSoFar: 0, partClosure: null, paid,
});
const summary = (category: string, monthlyLimit: number, percentSpent: number): BudgetSummary => ({
  id: category, category, monthlyLimit, actualSpent: 0, remainingAmount: 0, percentSpent, tone: 'normal', thresholdReached: 0,
});
const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({
  id: 'g', title: 'G', targetAmount: 100, priority: 1, isAchieved: false, remainingAmount: 100, amountSavedSoFar: 0, currency: 'X', monthlyPlan: [], actualPlan: [], ...over,
});

describe('isSameLocalDay / daysUntil', () => {
  it('compares local calendar days', () => {
    expect(isSameLocalDay(new Date(2031, 4, 15, 0, 1), new Date(2031, 4, 15, 23, 59))).toBe(true);
    expect(isSameLocalDay(new Date(2031, 4, 15), new Date(2031, 4, 16))).toBe(false);
    expect(isSameLocalDay(new Date(2031, 4, 15), new Date(2030, 4, 15))).toBe(false);
  });
  it('counts whole calendar days regardless of time of day', () => {
    expect(daysUntil(new Date(2031, 4, 15, 1), TODAY)).toBe(0);
    expect(daysUntil(new Date(2031, 4, 16, 0, 5), new Date(2031, 4, 15, 23, 55))).toBe(1);
    expect(daysUntil(new Date(2031, 4, 14), TODAY)).toBe(-1);
    expect(daysUntil(new Date(2031, 5, 15), TODAY)).toBe(31);
  });
  it('is correct across a DST-style month boundary', () => {
    expect(daysUntil(new Date(2031, 10, 1), new Date(2031, 9, 25))).toBe(7);
  });
});

describe('nextEmi', () => {
  it('returns the first unpaid entry with day taken from the loan start date', () => {
    const r = nextEmi([emi('Apr 2031', true), emi('May 2031', false), emi('Jun 2031', false)], TODAY, new Date(2030, 0, 20).toISOString());
    expect(r?.entry.month).toBe('May 2031');
    expect(r?.dueDate).toEqual(new Date(2031, 4, 20));
    expect(r?.daysUntil).toBe(5);
  });
  it('clamps the day to the month length', () => {
    const r = nextEmi([emi('Feb 2031', false)], new Date(2031, 1, 1), new Date(2030, 0, 31).toISOString());
    expect(r?.dueDate).toEqual(new Date(2031, 1, 28));
    expect(r?.daysUntil).toBe(27);
  });
  it('falls back to the 1st when the start date is missing or invalid', () => {
    expect(nextEmi([emi('Jun 2031', false)], TODAY)?.dueDate).toEqual(new Date(2031, 5, 1));
    expect(nextEmi([emi('Jun 2031', false)], TODAY, 'garbage')?.dueDate).toEqual(new Date(2031, 5, 1));
  });
  it('is negative when the unpaid EMI is in the past', () => {
    expect(nextEmi([emi('Mar 2031', false)], TODAY, new Date(2030, 0, 5).toISOString())?.daysUntil).toBeLessThan(0);
  });
  it('returns null when everything is paid or the schedule is empty', () => {
    expect(nextEmi([emi('Apr 2031', true)], TODAY)).toBeNull();
    expect(nextEmi([], TODAY)).toBeNull();
  });
});

describe('BUDGET_NEAR_PERCENT', () => {
  it('exposes the near threshold', () => expect(BUDGET_NEAR_PERCENT).toBe(90));
});

describe('nearest open goal (pickGoalsForTile)', () => {
  const nearestGoal = (gs: SavingsGoal[]) => pickGoalsForTile(gs, [], 1)[0] ?? null;
  const plan = (...months: string[]) => months.map((m) => ({ month: m, amount: 10 }));
  it('is null when there are no open goals', () => {
    expect(nearestGoal([])).toBeNull();
    expect(nearestGoal([goal({ isAchieved: true })])).toBeNull();
  });
  it('picks the goal whose last plan month is earliest, comparing as YYYY-MM', () => {
    const a = goal({ id: 'a', monthlyPlan: plan('2031-01-01', '2031-12-01') });
    const b = goal({ id: 'b', monthlyPlan: plan('2031-03-01', '2031-06-15') });
    expect(nearestGoal([a, b])?.id).toBe('b');
  });
  it('puts goals without a plan last and skips achieved ones', () => {
    const none = goal({ id: 'none', priority: 1 });
    const planned = goal({ id: 'planned', priority: 5, monthlyPlan: plan('2032-01-01') });
    const done = goal({ id: 'done', isAchieved: true, monthlyPlan: plan('2030-01-01') });
    expect(nearestGoal([none, planned, done])?.id).toBe('planned');
    expect(nearestGoal([none, done])?.id).toBe('none');
  });
  it('breaks ties by lower priority number', () => {
    const a = goal({ id: 'a', priority: 3, monthlyPlan: plan('2031-06-01') });
    const b = goal({ id: 'b', priority: 2, monthlyPlan: plan('2031-06-20') });
    expect(nearestGoal([a, b])?.id).toBe('b');
    expect(nearestGoal([goal({ id: 'p', priority: 4 }), goal({ id: 'q', priority: 2 })])?.id).toBe('q');
  });
});

describe('isGoalOffTrack', () => {
  const plan = [{ month: '2031-03-01', amount: 100 }, { month: '2031-04-01', amount: 100 }, { month: '2031-05-01', amount: 100 }, { month: '2031-08-01', amount: 500 }];
  it('is true when planned before this month exceeds actual saved before this month', () => {
    expect(isGoalOffTrack(goal({ monthlyPlan: plan, actualPlan: [{ month: '2031-03-01', amount: 100 }] }), TODAY)).toBe(true);
  });
  it('is false when actual covers the plan up to the current month, ignoring future months', () => {
    expect(isGoalOffTrack(goal({ monthlyPlan: plan, actualPlan: [{ month: '2031-03-01', amount: 150 }, { month: '2031-04-01', amount: 60 }] }), TODAY)).toBe(false);
  });
  it('ignores the month in progress and is false without a plan', () => {
    expect(isGoalOffTrack(goal({ monthlyPlan: [{ month: '2031-05-31', amount: 1 }] }), TODAY)).toBe(false);
    expect(isGoalOffTrack(goal({ monthlyPlan: [{ month: '2031-04-30', amount: 1 }] }), TODAY)).toBe(true);
    expect(isGoalOffTrack(goal({ monthlyPlan: [{ month: '2031-06-01', amount: 1 }] }), TODAY)).toBe(false);
    expect(isGoalOffTrack(goal({}), TODAY)).toBe(false);
  });
});

describe('todaySteps', () => {
  const session = (start: Date, steps: number, healthKitSteps?: number): WalkSession => ({
    id: 's', startTime: start.toISOString(), endTime: start.toISOString(), durationSec: 0, distanceKm: 0, avgPaceMinPerKm: 0, caloriesBurned: 0, steps, healthKitSteps, route: [],
  });
  it('sums sessions that started today, preferring HealthKit steps', () => {
    const sessions = [session(new Date(2031, 4, 15, 7), 1000), session(new Date(2031, 4, 15, 18), 500, 700), session(new Date(2031, 4, 14, 23), 9999)];
    expect(todaySteps(sessions, TODAY)).toBe(1700);
  });
  it('delegates to stepsForDay: Health total wins, manual total adds walks', () => {
    const sessions = [session(new Date(2031, 4, 15, 7), 1000)];
    expect(todaySteps(sessions, TODAY, { '2031-05-15': { healthSteps: 6000 } })).toBe(6000);
    expect(todaySteps(sessions, TODAY, { '2031-05-15': { steps: 2000 } })).toBe(3000);
    expect(todaySteps(sessions, TODAY, { '2031-05-14': { healthSteps: 9000 } })).toBe(1000);
  });
  it('uses zero HealthKit steps when explicitly zero and returns 0 for no sessions', () => {
    expect(todaySteps([session(new Date(2031, 4, 15, 7), 400, 0)], TODAY)).toBe(0);
    expect(todaySteps([], TODAY)).toBe(0);
  });
});

describe('overdueTodos / todosInAction', () => {
  const at = (d: number, h = 9) => new Date(2031, 4, d, h).toISOString();
  const todos: TodoItem[] = [
    todo({ id: 'old', isAppointment: true, appointmentDate: at(10) }),
    todo({ id: 'older', isAppointment: true, appointmentDate: at(5) }),
    todo({ id: 'oldProg', isAppointment: true, appointmentDate: at(11), status: 'in progress' }),
    todo({ id: 'lateToday', isAppointment: true, appointmentDate: at(15, 18), appointmentTime: '18:00', priority: 'low' }),
    todo({ id: 'earlyToday', isAppointment: true, appointmentDate: at(15, 8), appointmentTime: '08:00', priority: 'low' }),
    todo({ id: 'progHigh', status: 'in progress', priority: 'high' }),
    todo({ id: 'progLow', status: 'in progress', priority: 'low' }),
    todo({ id: 'doneToday', isAppointment: true, appointmentDate: at(15), status: 'done' }),
    todo({ id: 'future', isAppointment: true, appointmentDate: at(20) }),
    todo({ id: 'plain' }),
  ];
  it('lists overdue oldest first and matches the count helper', () => {
    expect(overdueTodos(todos, TODAY).map((t) => t.id)).toEqual(['older', 'old', 'oldProg']);
  });
  it('only counts appointments strictly before the start of today, never plain tasks or done items', () => {
    expect(overdueTodos([todo({ isAppointment: true, appointmentDate: new Date(2031, 4, 15, 0, 0).toISOString() })], TODAY)).toHaveLength(0);
    expect(overdueTodos([todo({ isAppointment: false, appointmentDate: new Date(2031, 3, 1).toISOString() })], TODAY)).toHaveLength(0);
    expect(overdueTodos([todo({ isAppointment: true, appointmentDate: new Date(2031, 3, 1).toISOString(), status: 'done' })], TODAY)).toHaveLength(0);
    expect(overdueTodos([todo({ isAppointment: true }), todo({ isAppointment: true, appointmentDate: 'not-a-date' })], TODAY)).toHaveLength(0);
  });
  it('puts today appointments first by time, then in-progress by priority, never overdue or done', () => {
    expect(todosInAction(todos, TODAY).map((t) => t.id)).toEqual(['earlyToday', 'lateToday', 'progHigh', 'progLow']);
  });
  it('is empty when nothing is in action', () => {
    expect(todosInAction([todo({ id: 'p' })], TODAY)).toEqual([]);
  });
});

describe('overBudgetCategories / budgetStatus', () => {
  it('lists only categories above 100% with a limit, worst first', () => {
    const s = [summary('A', 100, 101), summary('B', 100, 100), summary('C', 100, 150), summary('D', 0, 300)];
    expect(overBudgetCategories(s)).toEqual([{ category: 'C', percent: 150 }, { category: 'A', percent: 101 }]);
  });
  it('reports none, under and over', () => {
    expect(budgetStatus([])).toBe('none');
    expect(budgetStatus([summary('A', 0, 0)])).toBe('none');
    expect(budgetStatus([summary('A', 100, 100)])).toBe('under');
    expect(budgetStatus([summary('A', 100, 100.5)])).toBe('over');
  });
});

describe('overBudgetGroups / overBudgetChips', () => {
  const sum = (category: string, monthlyLimit: number, actualSpent: number): BudgetSummary => ({
    ...summary(category, monthlyLimit, monthlyLimit > 0 ? (actualSpent / monthlyLimit) * 100 : 0), actualSpent,
  });
  const map = { Visa: 'card', Amex: 'card', Food: 'monthly', Gas: 'monthly', Misc: 'gone' };

  it('flags a group over its summed limit, with the percent of summed spend to summed limit', () => {
    const s3 = [sum('Visa', 100, 100), sum('Amex', 100, 100.5)];
    expect(overBudgetGroups(s3, map, DEFAULT_GROUPS)).toEqual([{ groupId: 'card', name: 'Credit card', percent: (200.5 / 200) * 100 }]);
  });
  it('does not flag a group whose summed spend equals or is below its summed limit', () => {
    expect(overBudgetGroups([sum('Visa', 100, 80), sum('Amex', 100, 80)], map, DEFAULT_GROUPS)).toEqual([]);
    expect(overBudgetGroups([sum('Visa', 100, 100), sum('Amex', 100, 100)], map, DEFAULT_GROUPS)).toEqual([]);
  });
  it('excludes categories without a limit and without a group mapping', () => {
    const s = [sum('Visa', 0, 500), sum('Food', 100, 150), sum('Loose', 100, 500)];
    const out = overBudgetGroups(s, map, DEFAULT_GROUPS);
    expect(out.map((g) => g.groupId)).toEqual(['monthly']);
    expect(out[0].percent).toBe(150);
  });
  it('routes an unknown group id to other, sorts worst first and translates names through nameOf', () => {
    const s = [sum('Misc', 100, 120), sum('Visa', 100, 300)];
    const out = overBudgetGroups(s, map, DEFAULT_GROUPS, (g) => `n:${g.id}`);
    expect(out).toEqual([{ groupId: 'card', name: 'n:card', percent: 300 }, { groupId: 'other', name: 'n:other', percent: 120 }]);
  });
  it('chips list groups first and keep a category out of its own group chip', () => {
    const s = [sum('Visa', 100, 150), sum('Amex', 100, 100), sum('Food', 100, 120), sum('Loose', 100, 200)];
    const chips = overBudgetChips(s, map, DEFAULT_GROUPS);
    expect(chips.map((c) => c.key)).toEqual(['group:card', 'group:monthly', 'category:Loose']);
    expect(chips.filter((c) => c.kind === 'category').map((c) => c.label)).not.toContain('Visa');
    expect(chips.filter((c) => c.kind === 'category').map((c) => c.label)).not.toContain('Food');
  });
  it('falls back to plain categories when nothing is organised', () => {
    const s = [sum('A', 100, 101), sum('C', 100, 150)];
    const chips = overBudgetChips(s, {}, DEFAULT_GROUPS);
    expect(chips).toEqual([
      { key: 'category:C', label: 'C', percent: 150, kind: 'category' },
      { key: 'category:A', label: 'A', percent: 101, kind: 'category' },
    ]);
    expect(overBudgetChips([], map, DEFAULT_GROUPS)).toEqual([]);
  });
});

describe('goalsNeedingAttention', () => {
  const behind = (id: string, priority: number, extra: Partial<SavingsGoal> = {}) =>
    goal({ id, priority, monthlyPlan: [{ month: '2031-01-01', amount: 100 }], actualPlan: [], ...extra });
  it('returns open off-track goals by priority', () => {
    const r = goalsNeedingAttention([behind('b', 2), behind('a', 1), behind('done', 1, { isAchieved: true }), goal({ id: 'noplan' })], TODAY);
    expect(r.map((g) => g.id)).toEqual(['a', 'b']);
  });
});

describe('stepsProgress', () => {
  it('clamps the fraction and flags reached', () => {
    expect(stepsProgress(5000, 10000)).toEqual({ fraction: 0.5, reached: false });
    expect(stepsProgress(12000, 10000)).toEqual({ fraction: 1, reached: true });
    expect(stepsProgress(0, 10000)).toEqual({ fraction: 0, reached: false });
  });
  it('gives 0 for a non-positive goal', () => {
    expect(stepsProgress(500, 0)).toEqual({ fraction: 0, reached: false });
  });
});

describe('buildAttention', () => {
  it('is empty when nothing applies', () => {
    expect(buildAttention({ emi: null, overdueCount: 0 })).toEqual([]);
    expect(buildAttention({ emi: { daysUntil: 8 }, overdueCount: 0 })).toEqual([]);
  });
  it('orders EMI overdue, to-do overdue, EMI soon', () => {
    expect(buildAttention({ emi: { daysUntil: -3 }, overdueCount: 2 })).toEqual([
      { id: 'emiOverdue', tone: 'bad', route: '/loans', params: { days: 3 } },
      { id: 'todoOverdue', tone: 'bad', route: '/planner?tab=appointments', params: { count: 2 } },
    ]);
  });
  it('uses warn for EMI soon and bad when due today', () => {
    expect(buildAttention({ emi: { daysUntil: 7 }, overdueCount: 0 })[0]).toEqual({ id: 'emiSoon', tone: 'warn', route: '/loans', params: { days: 7 } });
    expect(buildAttention({ emi: { daysUntil: 0 }, overdueCount: 1 }).map((i) => [i.id, i.tone])).toEqual([['todoOverdue', 'bad'], ['emiSoon', 'bad']]);
  });
});

describe('closestToLimit', () => {
  it('returns up to max categories by percent, ignoring limits <= 0', () => {
    const list = [summary('Food', 100, 40), summary('Fun', 100, 95), summary('Gas', 0, 300), summary('Rent', 500, 70), summary('Misc', 50, 10)];
    expect(closestToLimit(list).map((c) => c.category)).toEqual(['Fun', 'Rent', 'Food']);
    expect(closestToLimit(list, 1)).toEqual([{ category: 'Fun', percent: 95 }]);
    expect(closestToLimit(list, 0)).toEqual([]);
  });
  it('breaks ties alphabetically and handles empty input', () => {
    expect(closestToLimit([summary('B', 10, 50), summary('A', 10, 50)]).map((c) => c.category)).toEqual(['A', 'B']);
    expect(closestToLimit([])).toEqual([]);
  });
  it('includes over-limit categories first when they exist', () => {
    expect(closestToLimit([summary('A', 10, 80), summary('B', 10, 124)])[0]).toEqual({ category: 'B', percent: 124 });
  });
});

describe('pickGoalsForTile', () => {
  const plan = (...months: string[]) => months.map((m) => ({ month: m, amount: 10 }));
  it('puts behind-plan goals first by priority, then open goals nearest first, without duplicates', () => {
    const a = goal({ id: 'a', priority: 3, monthlyPlan: plan('2031-12-01') });
    const b = goal({ id: 'b', priority: 2, monthlyPlan: plan('2031-03-01') });
    const c = goal({ id: 'c', priority: 1, monthlyPlan: plan('2031-06-01') });
    expect(pickGoalsForTile([a, b, c], [a, c]).map((g) => g.id)).toEqual(['c', 'a', 'b']);
  });
  it('skips achieved goals and respects max', () => {
    const done = goal({ id: 'done', isAchieved: true });
    const open = [1, 2, 3, 4, 5].map((n) => goal({ id: `g${n}`, priority: n }));
    expect(pickGoalsForTile([done, ...open], []).map((g) => g.id)).toEqual(['g1', 'g2', 'g3', 'g4']);
    expect(pickGoalsForTile(open, [], 2)).toHaveLength(2);
    expect(pickGoalsForTile([done], [done])).toEqual([]);
    expect(pickGoalsForTile([], [])).toEqual([]);
  });
});
