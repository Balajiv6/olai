import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import type { SavingsGoal } from '../types';
import {
  goalMonthRows, monthStatus, setGoalPlanned, setGoalActual, renameGoalMonth, addGoalPlanMonth,
  removeGoalMonth, monthlySavingsCapacity, monthSavings, goalOutlook,
  planStatus, relationOf, addMonthsYm, buildMonthPlanGrid, monthGoalLines, goalMonthCells, savingsHeroModel,
  applyQuickSave, setGoalPlannedYm, setGoalActualYm, evenPlan, compactAmount,
} from './savingsPlan';

const goal = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 'g', title: 'Car', targetAmount: 1000, priority: 0, isAchieved: false, remainingAmount: 1000,
  amountSavedSoFar: 0, currency: 'EUR', monthlyPlan: [], actualPlan: [], ...over,
});

describe('goal month helpers', () => {
  it('unions planned and actual months sorted, with zeros for missing sides', () => {
    const rows = goalMonthRows(goal({
      monthlyPlan: [{ month: '2030-03-01', amount: 100 }, { month: '2030-01-01', amount: 50 }],
      actualPlan: [{ month: '2030-02-01', amount: 20 }, { month: '2030-01-01', amount: 50 }],
    }));
    expect(rows).toEqual([
      { month: '2030-01-01', planned: 50, actual: 50 },
      { month: '2030-02-01', planned: 0, actual: 20 },
      { month: '2030-03-01', planned: 100, actual: 0 },
    ]);
    expect(goalMonthRows({ monthlyPlan: undefined as never, actualPlan: undefined as never })).toEqual([]);
  });

  it('classifies month status', () => {
    expect(monthStatus({ planned: 10, actual: 10 })).toBe('done');
    expect(monthStatus({ planned: 10, actual: 12 })).toBe('done');
    expect(monthStatus({ planned: 10, actual: 3 })).toBe('partial');
    expect(monthStatus({ planned: 0, actual: 3 })).toBe('partial');
    expect(monthStatus({ planned: 10, actual: 0 })).toBe('pending');
    expect(monthStatus({ planned: 0, actual: 0 })).toBe('pending');
  });

  it('sets planned: updates an existing month or appends a new one', () => {
    const g = goal({ monthlyPlan: [{ month: 'm1', amount: 5 }] });
    expect(setGoalPlanned(g, 'm1', 9).monthlyPlan).toEqual([{ month: 'm1', amount: 9 }]);
    expect(setGoalPlanned(g, 'm2', 7).monthlyPlan).toEqual([{ month: 'm1', amount: 5 }, { month: 'm2', amount: 7 }]);
    expect(setGoalPlanned(goal({ monthlyPlan: undefined as never }), 'm', 1).monthlyPlan).toEqual([{ month: 'm', amount: 1 }]);
  });

  it('sets actual and derives saved, remaining and achieved from all actuals', () => {
    let g = setGoalActual(goal(), 'm1', 400);
    expect(g).toMatchObject({ amountSavedSoFar: 400, remainingAmount: 600, isAchieved: false });
    g = setGoalActual(g, 'm2', 700);
    expect(g).toMatchObject({ amountSavedSoFar: 1100, remainingAmount: 0, isAchieved: true });
    g = setGoalActual(g, 'm2', 100);
    expect(g).toMatchObject({ amountSavedSoFar: 500, remainingAmount: 500, isAchieved: false });
    expect(setGoalActual(goal({ actualPlan: undefined as never }), 'm', 5).actualPlan).toEqual([{ month: 'm', amount: 5 }]);
  });

  it('renames a month in both plans', () => {
    const g = goal({ monthlyPlan: [{ month: 'a', amount: 1 }], actualPlan: [{ month: 'a', amount: 2 }, { month: 'b', amount: 3 }] });
    const r = renameGoalMonth(g, 'a', 'z');
    expect(r.monthlyPlan).toEqual([{ month: 'z', amount: 1 }]);
    expect(r.actualPlan).toEqual([{ month: 'z', amount: 2 }, { month: 'b', amount: 3 }]);
  });

  it('adds a planned month matching on YYYY-MM', () => {
    const g = goal({ monthlyPlan: [{ month: '2030-05-01T00:00:00.000Z', amount: 5 }] });
    expect(addGoalPlanMonth(g, '2030-06-01T00:00:00.000Z', 8).monthlyPlan).toHaveLength(2);
    const overwritten = addGoalPlanMonth(g, '2030-05-15T00:00:00.000Z', 9).monthlyPlan;
    expect(overwritten).toEqual([{ month: '2030-05-01T00:00:00.000Z', amount: 9 }]);
    expect(addGoalPlanMonth(goal({ monthlyPlan: undefined as never }), '2030-06-01', 1).monthlyPlan).toHaveLength(1);
  });

  it('removes a month from both plans', () => {
    const g = goal({ monthlyPlan: [{ month: 'a', amount: 1 }, { month: 'b', amount: 1 }], actualPlan: [{ month: 'a', amount: 2 }] });
    const r = removeGoalMonth(g, 'a');
    expect(r.monthlyPlan).toEqual([{ month: 'b', amount: 1 }]);
    expect(r.actualPlan).toEqual([]);
    expect(removeGoalMonth(goal({ monthlyPlan: undefined as never, actualPlan: undefined as never }), 'a').monthlyPlan).toEqual([]);
  });
});

const base = {
  income: [{ name: 'A', salary: 3000, benefits: [{ name: 'Card', amount: 200 }] }, { name: 'B', salary: 1000, benefits: [], foodCard: 50 }],
  expenses: [{ name: 'Rent', amounts: { p1: 1000 }, source: 'salary' }, { name: 'Food', amounts: { p1: 300 }, source: 'both' }],
  indiaExpenses: [{ name: 'Food', amount: 900 }],
  actualExpenses: [] as { name: string; planned: number; actual: number | null; month: string }[],
  activePeriodId: 'p1',
  expensePeriods: [{ id: 'p1', label: 'P1' }],
  savingsGoals: [goal({ monthlyPlan: [{ month: '2030-04-01T00:00:00.000Z', amount: 500 }], actualPlan: [{ month: '2030-04-01T00:00:00.000Z', amount: 200 }] })],
};

describe('monthlySavingsCapacity', () => {
  it('is income (salary + benefits, legacy foodCard only without benefits) minus region 1 and converted region 2 expenses', () => {
    // income 3200 + 1050 = 4250; expenses 1300 + 900/90 = 1310
    expect(monthlySavingsCapacity(base as never, 90)).toBe(2940);
  });
  it('never goes negative and falls back to the last period', () => {
    expect(monthlySavingsCapacity({ ...base, activePeriodId: '' } as never, 90)).toBe(2940);
    expect(monthlySavingsCapacity({ ...base, income: [] } as never, 90)).toBe(0);
    expect(monthlySavingsCapacity({} as never, 90)).toBe(0);
  });
});

describe('monthSavings', () => {
  const april = dayjs('2030-04-15');
  it('uses planned expenses when no actuals are entered', () => {
    const r = monthSavings(base as never, 90, april);
    expect(r).toMatchObject({ planned: 500, actual: 200, leftForSavings: 2940, achievable: true, difference: 300, planAchieved: false });
  });
  it('uses actual expenses (MMMM YYYY key) when any are entered', () => {
    const data = { ...base, actualExpenses: [{ name: 'Rent', planned: 1000, actual: 4000, month: 'April 2030' }] };
    const r = monthSavings(data as never, 90, april);
    expect(r.leftForSavings).toBe(250);
    expect(r.achievable).toBe(false);
  });
  it('flags an achieved plan and handles months without a plan', () => {
    const data = { ...base, savingsGoals: [goal({ monthlyPlan: [{ month: '2030-04-01T00:00:00.000Z', amount: 100 }], actualPlan: [{ month: '2030-04-01T00:00:00.000Z', amount: 150 }] })] };
    expect(monthSavings(data as never, 90, april).planAchieved).toBe(true);
    const none = monthSavings(base as never, 90, dayjs('2031-01-01'));
    expect(none).toMatchObject({ planned: 0, actual: 0, planAchieved: false, achievable: true });
    expect(monthSavings({} as never, 90, april).leftForSavings).toBe(0);
  });
});

describe('goalOutlook', () => {
  it('reports achieved goals', () => expect(goalOutlook(goal({ isAchieved: true }))).toEqual({ kind: 'achieved' }));
  it('reports the month the plan reaches the target', () => {
    const g = goal({ targetAmount: 100, amountSavedSoFar: 20, monthlyPlan: [{ month: '2030-01-01', amount: 50 }, { month: '2030-02-01', amount: 50 }] });
    expect(goalOutlook(g)).toEqual({ kind: 'by', month: '2030-02-01', amount: 120 });
  });
  it('reports a missing plan', () => expect(goalOutlook(goal())).toEqual({ kind: 'noPlan' }));
  it('reports the shortfall when the plan does not cover the target', () => {
    const g = goal({ targetAmount: 1000, amountSavedSoFar: 100, monthlyPlan: [{ month: '2030-01-01', amount: 200 }] });
    expect(goalOutlook(g)).toEqual({ kind: 'short', shortfall: 700 });
  });
});

describe('v10 month helpers', () => {
  const today = new Date(2026, 11, 20); // December 2026
  const g = (over: Partial<SavingsGoal> = {}): SavingsGoal => goal({ id: 'a', title: 'A', priority: 1, ...over });

  it('relationOf and addMonthsYm compare YYYY-MM across year boundaries', () => {
    expect(relationOf('2026-11', today)).toBe('past');
    expect(relationOf('2026-12', today)).toBe('current');
    expect(relationOf('2027-01', today)).toBe('future');
    expect(addMonthsYm('2026-12', 1)).toBe('2027-01');
    expect(addMonthsYm('2027-01', -1)).toBe('2026-12');
    expect(addMonthsYm('2026-03', -14)).toBe('2025-01');
  });

  it('planStatus matrix', () => {
    expect(planStatus(0, 0, 'past').kind).toBe('none');
    expect(planStatus(0, 0, 'future').kind).toBe('none');
    expect(planStatus(100, 0, 'future').kind).toBe('planned');
    expect(planStatus(100, 100, 'future').kind).toBe('onPlan');
    expect(planStatus(100, 150, 'future').kind).toBe('ahead');
    expect(planStatus(100, 40, 'future').kind).toBe('planned');
    expect(planStatus(100, 40, 'current')).toEqual({ kind: 'toGo', diff: -60 });
    expect(planStatus(100, 0, 'current').kind).toBe('toGo');
    expect(planStatus(100, 100, 'current').kind).toBe('onPlan');
    expect(planStatus(100, 120, 'current')).toEqual({ kind: 'ahead', diff: 20 });
    expect(planStatus(100, 40, 'past')).toEqual({ kind: 'behind', diff: -60 });
    expect(planStatus(100, 0, 'past').kind).toBe('behind');
    expect(planStatus(100, 100, 'past').kind).toBe('onPlan');
    expect(planStatus(0, 30, 'past')).toEqual({ kind: 'ahead', diff: 30 });
  });

  it('planStatus rounds to cents and handles achieved goals', () => {
    expect(planStatus(0.3, 0.1 + 0.2, 'past')).toEqual({ kind: 'onPlan', diff: 0 });
    expect(planStatus(100, 40, 'past', true).kind).toBe('completed');
    expect(planStatus(100, 0, 'future', true).kind).toBe('completed');
    expect(planStatus(100, 100, 'past', true).kind).toBe('onPlan');
  });

  it('buildMonthPlanGrid returns 16 cells across the year change with showYear', () => {
    const cells = buildMonthPlanGrid([], today);
    expect(cells).toHaveLength(16);
    expect(cells[0].ym).toBe('2026-09');
    expect(cells[3]).toMatchObject({ ym: '2026-12', relation: 'current' });
    expect(cells[4]).toMatchObject({ ym: '2027-01', relation: 'future', showYear: true });
    expect(cells[15].ym).toBe('2027-12');
    expect(cells[0].showYear).toBe(true);
    expect(cells[1].showYear).toBe(false);
    expect(cells[0].iso).toBe(dayjs('2026-09-01').startOf('month').toISOString());
  });

  it('buildMonthPlanGrid shifts by pager steps', () => {
    expect(buildMonthPlanGrid([], today, { shift: 12 })[0].ym).toBe('2027-09');
    expect(buildMonthPlanGrid([], today, { shift: -12 })[0].ym).toBe('2025-09');
  });

  it('buildMonthPlanGrid sums planned/actual, fill, overflow, counts goals and matches legacy ISO strings', () => {
    const goals = [
      g({ monthlyPlan: [{ month: '2026-11-01T00:00:00.000Z', amount: 100 }, { month: '2026-12-01', amount: 200 }], actualPlan: [{ month: '2026-11-15T10:00:00', amount: 150 }] }),
      g({ id: 'b', monthlyPlan: [{ month: '2026-12-01', amount: 50 }], actualPlan: [{ month: '2026-12-01', amount: 50 }] }),
    ];
    const cells = buildMonthPlanGrid(goals, today);
    const nov = cells.find((c) => c.ym === '2026-11')!;
    expect(nov).toMatchObject({ planned: 100, actual: 150, overflow: true, fill: 1, goalCount: 1 });
    expect(nov.status.kind).toBe('ahead');
    const dec = cells.find((c) => c.ym === '2026-12')!;
    expect(dec).toMatchObject({ planned: 250, actual: 50, diff: -200, goalCount: 2 });
    expect(dec.fill).toBeCloseTo(0.2);
    expect(dec.status.kind).toBe('toGo');
    const empty = cells.find((c) => c.ym === '2027-05')!;
    expect(empty).toMatchObject({ planned: 0, fill: 0, goalCount: 0 });
    expect(empty.status.kind).toBe('none');
  });

  it('buildMonthPlanGrid converts currencies with toBase', () => {
    const goals = [g({ currency: 'INR', monthlyPlan: [{ month: '2027-01-01', amount: 1000 }] }), g({ id: 'b', currency: 'EUR', monthlyPlan: [{ month: '2027-01-01', amount: 10 }] })];
    const toBase = (n: number, c: string) => (c === 'INR' ? n / 100 : n);
    expect(buildMonthPlanGrid(goals, today, { toBase }).find((c) => c.ym === '2027-01')!.planned).toBe(20);
  });

  it('excludes achieved goals future planned months but keeps past actuals', () => {
    const done = g({ isAchieved: true, monthlyPlan: [{ month: '2026-10-01', amount: 100 }, { month: '2027-02-01', amount: 100 }], actualPlan: [{ month: '2026-10-01', amount: 100 }] });
    const cells = buildMonthPlanGrid([done], today);
    expect(cells.find((c) => c.ym === '2027-02')!.planned).toBe(0);
    expect(cells.find((c) => c.ym === '2027-02')!.goalCount).toBe(0);
    expect(cells.find((c) => c.ym === '2026-10')).toMatchObject({ planned: 100, actual: 100 });
  });

  it('monthGoalLines gives one row per goal sorted by priority', () => {
    const lines = monthGoalLines([
      g({ id: 'x', title: 'X', priority: 5, monthlyPlan: [{ month: '2026-12-01', amount: 100 }], actualPlan: [{ month: '2026-12-01', amount: 30 }] }),
      g({ id: 'y', title: 'Y', priority: 1 }),
    ], '2026-12', today);
    expect(lines.map((l) => l.goalId)).toEqual(['y', 'x']);
    expect(lines[1]).toMatchObject({ planned: 100, actual: 30, remaining: 70 });
    expect(lines[1].status.kind).toBe('toGo');
    expect(lines[0].status.kind).toBe('none');
  });

  it('goalMonthCells covers min(first, current-3) .. max(last planned, start+5)', () => {
    expect(goalMonthCells(g(), today)).toEqual([]);
    const a = goalMonthCells(g({ monthlyPlan: [{ month: '2026-12-01', amount: 10 }] }), today);
    expect(a[0].ym).toBe('2026-09');
    expect(a).toHaveLength(6);
    const b = goalMonthCells(g({ monthlyPlan: [{ month: '2026-05-01', amount: 10 }, { month: '2027-06-01', amount: 10 }] }), today);
    expect(b[0].ym).toBe('2026-05');
    expect(b[b.length - 1].ym).toBe('2027-06');
    const c = goalMonthCells(g({ isAchieved: true, monthlyPlan: [{ month: '2027-01-01', amount: 10 }] }), today);
    expect(c.find((x) => x.ym === '2027-01')!.status.kind).toBe('completed');
  });

  it('goalMonthCells ignores invalid months and caps a far-future plan', () => {
    expect(goalMonthCells(g({ monthlyPlan: [{ month: 'garbage', amount: 1 }] }), today)).toEqual([]);
    expect(goalMonthCells(g({ monthlyPlan: 'x' as never, actualPlan: [null as never] }), today)).toEqual([]);
    const far = goalMonthCells(g({ monthlyPlan: [{ month: '2026-12-01', amount: 1 }, { month: '9999-12-01', amount: 1 }] }), today);
    expect(far.length).toBeLessThanOrEqual(600);
  });

  it('savingsHeroModel exposes current, next and totals', () => {
    const m = savingsHeroModel([
      g({ targetAmount: 1000, amountSavedSoFar: 300, monthlyPlan: [{ month: '2026-12-01', amount: 100 }, { month: '2027-01-01', amount: 120 }] }),
      g({ id: 'b', currency: 'INR', targetAmount: 5000, amountSavedSoFar: 1000 }),
    ], today, (n, c) => (c === 'INR' ? n / 100 : n));
    expect(m.current.ym).toBe('2026-12');
    expect(m.next).toMatchObject({ ym: '2027-01', planned: 120 });
    expect(m.totalSaved).toBe(310);
    expect(m.totalTarget).toBe(1050);
    expect(m.hasPlan).toBe(true);
    expect(savingsHeroModel([g()], today).hasPlan).toBe(false);
  });

  it('setGoalPlannedYm / setGoalActualYm match by YYYY-MM and add with the ISO month start', () => {
    const base = g({ monthlyPlan: [{ month: '2026-12-01T00:00:00', amount: 10 }] });
    const upd = setGoalPlannedYm(base, '2026-12', 40);
    expect(upd.monthlyPlan).toEqual([{ month: '2026-12-01T00:00:00', amount: 40 }]);
    const added = setGoalPlannedYm(base, '2027-02', 5);
    expect(added.monthlyPlan).toHaveLength(2);
    expect(dayjs(added.monthlyPlan[1].month).format('YYYY-MM')).toBe('2027-02');
    const act = setGoalActualYm(base, '2026-12', 300);
    expect(act).toMatchObject({ amountSavedSoFar: 300, remainingAmount: 700, isAchieved: false });
    expect(base.monthlyPlan[0].amount).toBe(10);
  });

  it('applyQuickSave is additive, flags achieved goals, ignores zero entries and is immutable', () => {
    const goals = [
      g({ targetAmount: 100, actualPlan: [{ month: '2026-12-01T00:00:00', amount: 30 }] }),
      g({ id: 'b', targetAmount: 100 }),
    ];
    const snapshot = JSON.stringify(goals);
    const out = applyQuickSave(goals, '2026-12', [{ goalId: 'a', amount: 70 }, { goalId: 'b', amount: 0 }]);
    expect(out[0].actualPlan).toEqual([{ month: '2026-12-01T00:00:00', amount: 100 }]);
    expect(out[0]).toMatchObject({ amountSavedSoFar: 100, isAchieved: true, remainingAmount: 0 });
    expect(out[1]).toBe(goals[1]);
    expect(JSON.stringify(goals)).toBe(snapshot);
    const twice = applyQuickSave(out, '2026-12', [{ goalId: 'b', amount: 10 }, { goalId: 'b', amount: 5.1 }]);
    expect(twice[1].actualPlan[0].amount).toBe(15.1);
  });

  it('evenPlan sums exactly to remaining with the last month taking the remainder', () => {
    const plan = evenPlan(100, '2026-12', 3);
    expect(plan.map((p) => p.ym)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(plan.map((p) => p.amount)).toEqual([33.33, 33.33, 33.34]);
    expect(plan.reduce((s, p) => s + Math.round(p.amount * 100), 0)).toBe(10000);
    expect(evenPlan(0, '2026-12', 3)).toEqual([]);
    expect(evenPlan(100, '2026-12', 0)).toEqual([]);
    expect(evenPlan(10, '2026-12', 1)).toEqual([{ ym: '2026-12', amount: 10 }]);
  });

  it('compactAmount abbreviates large numbers', () => {
    expect(compactAmount(1200, 'en')).toBe('1.2K');
    expect(compactAmount(450, 'en')).toBe('450');
  });
});

describe('monthSavings ignores dropped goals', () => {
  it('leaves a dropped goal out of planned and actual totals', () => {
    const g = (id: string, droppedAt?: string): SavingsGoal => ({ id, title: id, targetAmount: 100, priority: 1, isAchieved: false, remainingAmount: 100, amountSavedSoFar: 0, currency: 'EUR', monthlyPlan: [{ month: '2031-05-01T00:00:00.000Z', amount: 40 }], actualPlan: [{ month: '2031-05-01T00:00:00.000Z', amount: 10 }], droppedAt });
    const r = monthSavings({ savingsGoals: [g('a'), g('b', '2031-01-01T00:00:00Z')], income: [], expenses: [], indiaExpenses: [], actualExpenses: [] }, 1, dayjs('2031-05-10'));
    expect(r).toMatchObject({ planned: 40, actual: 10 });
  });
});
