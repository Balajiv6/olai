import { describe, it, expect } from 'vitest';
import type { Goal, SavingsGoal, TodoItem } from '../types';
import {
  activeGoals, addStep, amountRuns, applyReview, applyReviews, applyTemplate, areaOf, buildTemplate, categoryNames, goalProgress, groupByCategory,
  groupByHorizon, groupStepsByMonth, habitStats, horizonOf, isReviewSeason, measuredFraction, measuredValueFor, migrateGoal, newGoal, planProgress,
  planSteps, reachesTarget, removeStep, reviewCandidates, reviewHistory, reviewYear, startYm, styleOf, suggestCheckpoints, targetYm, templatePreview,
  toggleHabitDay, toggleStep, updateStep, yearOfTotal,
} from './goals';

const TODAY = new Date(2031, 4, 15); // 15 May 2031
const ids = () => { let n = 0; return () => `id-${++n}`; };

const saving = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 's1', title: 'House', targetAmount: 1000, priority: 1, isAchieved: false, remainingAmount: 1000, amountSavedSoFar: 0, currency: 'EUR',
  monthlyPlan: [], actualPlan: [], ...over,
});
const personal = (over: Partial<Goal> = {}): Goal => ({ id: 'p1', title: 'Learn Dutch', area: 'personal', isAchieved: false, ...over });
const fitness = (over: Partial<Goal> = {}): Goal => ({ id: 'f1', title: 'Weight', area: 'fitness', isAchieved: false, style: 'measured', ...over });
const todo = (over: Partial<TodoItem> = {}): TodoItem => ({ id: 't1', name: 'x', priority: 'medium', status: 'yet to start', isAppointment: false, ...over });
const ctx = (todos: TodoItem[] = [], measured: number | null = null) => ({ todos, measured });

describe('migration of older goals', () => {
  const legacy = saving({ monthlyPlan: [{ month: '2031-06-01T00:00:00.000Z', amount: 100 }], importedFrom: 'Ann' });
  it('keeps every legacy field and only fills the new ones', () => {
    const m = migrateGoal(legacy, TODAY);
    expect(m).toMatchObject({ ...legacy, area: 'finance', style: 'measured', horizon: 'this-year', steps: [] });
    expect(legacy).not.toHaveProperty('area');
  });
  it('is idempotent', () => {
    const once = migrateGoal(legacy, TODAY);
    expect(migrateGoal(once, TODAY)).toEqual(once);
  });
  it('treats a plan that runs past this year as long term and keeps an explicit horizon', () => {
    expect(horizonOf(saving({ monthlyPlan: [{ month: '2033-02-01T00:00:00.000Z', amount: 50 }] }), TODAY)).toBe('long-term');
    expect(horizonOf(saving({ horizon: 'this-year', targetDate: '2040-01-01' }), TODAY)).toBe('this-year');
    expect(horizonOf(saving({ targetDate: '2031-12-31' }), TODAY)).toBe('this-year');
  });
  it('defaults the area and style per goal type', () => {
    expect(areaOf(saving())).toBe('finance');
    expect(areaOf(personal({ area: 'fitness' }))).toBe('fitness');
    expect(styleOf(saving())).toBe('measured');
    expect(styleOf(personal())).toBe('milestone');
  });
  it('reads start and target months from dates, plan or creation', () => {
    expect(targetYm(saving({ targetDate: '2033-04-10' }))).toBe('2033-04');
    expect(targetYm(saving({ monthlyPlan: [{ month: '2031-09-01T00:00:00.000Z', amount: 1 }, { month: '2031-07-01T00:00:00.000Z', amount: 1 }] }))).toBe('2031-09');
    expect(startYm(saving({ monthlyPlan: [{ month: '2031-09-01T00:00:00.000Z', amount: 1 }, { month: '2031-07-01T00:00:00.000Z', amount: 1 }] }))).toBe('2031-07');
    expect(startYm(personal({ createdAt: '2031-02-03T00:00:00.000Z' }))).toBe('2031-02');
    expect(targetYm(personal())).toBeUndefined();
  });
});

describe('grouping', () => {
  it('splits by horizon and hides dropped goals', () => {
    const goals = [personal({ id: 'a' }), personal({ id: 'b', horizon: 'long-term' }), personal({ id: 'c', droppedAt: '2031-01-01T00:00:00Z' })];
    const g = groupByHorizon(goals, TODAY);
    expect(g.thisYear.map((x) => x.id)).toEqual(['a']);
    expect(g.longTerm.map((x) => x.id)).toEqual(['b']);
    expect(activeGoals(goals)).toHaveLength(2);
  });
  it('groups personal goals by their own category in order of first use', () => {
    const goals = [personal({ id: '1', category: 'Growth' }), personal({ id: '2' }), personal({ id: '3', category: ' Growth ' }), personal({ id: '4', category: 'Family' })];
    expect(groupByCategory(goals).map((g) => [g.category, g.goals.map((x) => x.id)])).toEqual([['Growth', ['1', '3']], ['', ['2']], ['Family', ['4']]]);
    expect(categoryNames(goals)).toEqual(['Growth', 'Family']);
  });
});

describe('plan steps', () => {
  it('shows saved-up amounts as amount steps derived from the monthly plan', () => {
    const g = saving({ monthlyPlan: [{ month: '2031-05-01T00:00:00.000Z', amount: 250 }, { month: '2031-06-01T00:00:00.000Z', amount: 350 }], actualPlan: [{ month: '2031-05-01T00:00:00.000Z', amount: 250 }] });
    const steps = planSteps(g, ctx());
    expect(steps.map((s) => [s.id, s.kind, s.amount, s.done, s.derived])).toEqual([['amt-2031-05', 'amount', 250, true, true], ['amt-2031-06', 'amount', 350, false, true]]);
  });
  it('orders by when with no-date steps last', () => {
    const g = personal({ steps: [{ id: 'a', title: 'no date', kind: 'step' }, { id: 'b', title: 'feb', kind: 'step', ym: '2031-02' }, { id: 'c', title: 'jan 5', kind: 'step', date: '2031-01-05' }, { id: 'd', title: 'jan', kind: 'step', ym: '2031-01' }] });
    expect(planSteps(g, ctx()).map((s) => s.id)).toEqual(['d', 'c', 'b', 'a']);
  });
  it('a task step is done when its linked to-do is done', () => {
    const g = personal({ steps: [{ id: 's', title: 'Buy shoes', kind: 'task', todoId: 't1' }] });
    expect(planSteps(g, ctx([todo({ status: 'in progress' })]))[0].done).toBe(false);
    expect(planSteps(g, ctx([todo({ status: 'done' })]))[0].done).toBe(true);
  });
  it('a target step is done when the measured value reaches it (up or down) or when ticked', () => {
    const up = fitness({ steps: [{ id: 's', title: '5 km', kind: 'target', value: 5 }] });
    expect(planSteps(up, ctx([], 4.9))[0].done).toBe(false);
    expect(planSteps(up, ctx([], 5.2))[0].done).toBe(true);
    const down = fitness({ startValue: 90, targetValue: 76, steps: [{ id: 's', title: '85', kind: 'target', value: 85 }] });
    expect(reachesTarget(down, 84, 85)).toBe(true);
    expect(planSteps(down, ctx([], 88))[0].done).toBe(false);
    expect(planSteps(fitness({ steps: [{ id: 's', title: 'x', kind: 'target', value: 9, done: true }] }), ctx())[0].done).toBe(true);
  });
  it('progress is done steps over all steps, undated ones included, and names the next open step', () => {
    const g = personal({ steps: [{ id: 'a', title: 'A', kind: 'step', ym: '2031-01', done: true }, { id: 'b', title: 'B', kind: 'step', ym: '2031-02' }, { id: 'c', title: 'C', kind: 'step' }] });
    const p = planProgress(g, ctx());
    expect(p).toMatchObject({ done: 1, total: 3 });
    expect(p.fraction).toBeCloseTo(1 / 3);
    expect(p.next?.id).toBe('b');
    expect(planProgress(personal(), ctx())).toMatchObject({ done: 0, total: 0, fraction: 0 });
  });
  it('groups steps by month with no date last', () => {
    const steps = planSteps(personal({ steps: [{ id: 'a', title: 'A', kind: 'step' }, { id: 'b', title: 'B', kind: 'step', date: '2031-03-09' }, { id: 'c', title: 'C', kind: 'step', ym: '2031-03' }] }), ctx());
    expect(groupStepsByMonth(steps).map((g) => [g.ym, g.steps.length])).toEqual([['2031-03', 2], [null, 1]]);
  });
});

describe('editing the plan', () => {
  it('adds a plain step with a month or a date', () => {
    const r = addStep(personal(), [], { title: ' Find partner ', kind: 'step', ym: '2031-06' }, ids());
    expect(r.goal.steps).toEqual([{ id: 'id-1', title: 'Find partner', kind: 'step', ym: '2031-06' }]);
    const d = addStep(personal(), [], { title: 'Race', kind: 'step', date: '2031-09-18', ym: '2031-09' }, ids());
    expect(d.goal.steps?.[0]).toMatchObject({ date: '2031-09-18' });
    expect(d.goal.steps?.[0].ym).toBeUndefined();
  });
  it('a task step creates a linked to-do due at the end of the month', () => {
    const r = addStep(personal(), [], { title: 'Pay tax', kind: 'task', ym: '2031-02' }, ids());
    expect(r.todos).toHaveLength(1);
    expect(r.todos[0]).toMatchObject({ id: 'id-2', name: 'Pay tax', goalId: 'p1', dueDate: '2031-02-28', status: 'yet to start', isAppointment: false });
    expect(r.goal.steps?.[0].todoId).toBe('id-2');
  });
  it('a target step keeps its value', () => {
    expect(addStep(fitness(), [], { title: 'Run 3 km', kind: 'target', ym: '2031-06', value: 3 }, ids()).goal.steps?.[0]).toMatchObject({ kind: 'target', value: 3 });
  });
  it('an amount step is the savings monthly plan, nothing stored twice', () => {
    const r = addStep(saving(), [], { title: '', kind: 'amount', ym: '2031-06', amount: 250 }, ids());
    expect(r.goal.monthlyPlan).toHaveLength(1);
    expect(r.goal.monthlyPlan[0].amount).toBe(250);
    expect(r.goal.steps ?? []).toEqual([]);
    expect(planSteps(r.goal, ctx()).map((s) => s.amount)).toEqual([250]);
  });
  it('ignores an amount step on a non-money goal or without an amount', () => {
    const p = personal();
    expect(addStep(p, [], { title: 'x', kind: 'amount', ym: '2031-06', amount: 5 }).goal).toBe(p);
    const s = saving();
    expect(addStep(s, [], { title: '', kind: 'amount', ym: '2031-06', amount: 0 }).goal).toBe(s);
  });
  it('ticking a task step ticks its to-do and back', () => {
    const base = addStep(personal(), [], { title: 'Pay tax', kind: 'task', ym: '2031-02' }, ids());
    const done = toggleStep(base.goal, base.todos, 'id-1', TODAY);
    expect(done.todos[0]).toMatchObject({ status: 'done', completedAt: TODAY.toISOString() });
    expect(done.goal.steps?.[0].done).toBe(true);
    const undone = toggleStep(done.goal, done.todos, 'id-1', TODAY);
    expect(undone.todos[0].status).toBe('yet to start');
    expect(undone.todos[0].completedAt).toBeUndefined();
    expect(undone.goal.steps?.[0].done).toBe(false);
  });
  it('ticking a plain step and an unknown or derived step', () => {
    const g = personal({ steps: [{ id: 'a', title: 'A', kind: 'step' }] });
    expect(toggleStep(g, [], 'a', TODAY).goal.steps?.[0].done).toBe(true);
    expect(toggleStep(g, [], 'amt-2031-01', TODAY).goal).toBe(g);
  });
  it('a to-do finished elsewhere ticks the step by itself', () => {
    const base = addStep(personal(), [], { title: 'Pay tax', kind: 'task', ym: '2031-02' }, ids());
    expect(planProgress(base.goal, ctx(base.todos.map((t) => ({ ...t, status: 'done' })))).done).toBe(1);
  });
  it('edits title, when and value, and keeps the linked to-do in sync', () => {
    const base = addStep(personal(), [], { title: 'Pay tax', kind: 'task', ym: '2031-02' }, ids());
    const r = updateStep(base.goal, base.todos, 'id-1', { title: 'Pay house tax', date: '2031-03-02' });
    expect(r.goal.steps?.[0]).toMatchObject({ title: 'Pay house tax', date: '2031-03-02' });
    expect(r.goal.steps?.[0].ym).toBeUndefined();
    expect(r.todos[0]).toMatchObject({ name: 'Pay house tax', dueDate: '2031-03-02' });
    const t = updateStep(fitness({ steps: [{ id: 'x', title: 'a', kind: 'target', value: 3 }] }), [], 'x', { value: 4 });
    expect(t.goal.steps?.[0].value).toBe(4);
    expect(updateStep(personal(), [], 'missing', { title: 'x' }).goal.steps).toBeUndefined();
  });
  it('edits an amount step through the monthly plan and clears it at zero', () => {
    const g = saving({ monthlyPlan: [{ month: '2031-06-01T00:00:00.000Z', amount: 100 }], actualPlan: [{ month: '2031-06-01T00:00:00.000Z', amount: 40 }] });
    expect(updateStep(g, [], 'amt-2031-06', { amount: 150 }).goal.monthlyPlan[0].amount).toBe(150);
    const cleared = updateStep(g, [], 'amt-2031-06', { amount: 0 }).goal;
    expect(cleared.monthlyPlan).toEqual([]);
    expect(cleared.actualPlan).toHaveLength(1); // what was saved is never touched
  });
  it('removes steps but keeps the to-do list untouched', () => {
    const g = personal({ steps: [{ id: 'a', title: 'A', kind: 'step' }, { id: 'b', title: 'B', kind: 'step' }] });
    expect(removeStep(g, 'a').steps?.map((s) => s.id)).toEqual(['b']);
    expect(removeStep(saving({ monthlyPlan: [{ month: '2031-06-01T00:00:00.000Z', amount: 1 }] }), 'amt-2031-06').monthlyPlan).toEqual([]);
    expect(removeStep(personal(), 'amt-2031-06').steps).toBeUndefined();
  });
});

describe('monthly amount rule rows', () => {
  it('merges consecutive equal months and splits on a gap or a change', () => {
    const m = (ym: string, amount: number) => ({ month: `${ym}-01T00:00:00.000Z`, amount });
    const g = saving({ monthlyPlan: [m('2031-06', 250), m('2031-07', 250), m('2031-08', 250), m('2031-09', 300), m('2031-11', 300), m('2031-12', 0)] });
    expect(amountRuns(g)).toEqual([
      { fromYm: '2031-06', toYm: '2031-08', amount: 250, count: 3 },
      { fromYm: '2031-09', toYm: '2031-09', amount: 300, count: 1 },
      { fromYm: '2031-11', toYm: '2031-11', amount: 300, count: 1 },
    ]);
    expect(amountRuns(personal())).toEqual([]);
  });
});

describe('templates', () => {
  it('even split of money spreads cents so the total is exact', () => {
    const steps = buildTemplate({ template: 'even', stepKind: 'amount', fromYm: '2031-01', toYm: '2031-03', total: 100 });
    expect(steps.map((s) => s.amount)).toEqual([33.33, 33.33, 33.34]);
    expect(templatePreview(steps)).toMatchObject({ count: 3, total: 100, first: 33.33, last: 33.34 });
  });
  it('ramp up goes linearly from first to last month', () => {
    const steps = buildTemplate({ template: 'ramp', stepKind: 'amount', fromYm: '2031-01', toYm: '2031-12', first: 150, last: 350 });
    expect(steps).toHaveLength(12);
    expect(steps[0].amount).toBe(150);
    expect(steps[11].amount).toBe(350);
    expect(templatePreview(steps).mid).toBe(steps[5].amount);
    expect(buildTemplate({ template: 'ramp', stepKind: 'amount', fromYm: '2031-01', toYm: '2031-01', first: 90, last: 200 }).map((s) => s.amount)).toEqual([90]);
  });
  it('target templates build values that reach the final value', () => {
    const even = buildTemplate({ template: 'even', stepKind: 'target', fromYm: '2031-01', toYm: '2031-04', total: 8 });
    expect(even.map((s) => s.value)).toEqual([2, 4, 6, 8]);
  });
  it('habit repeats the same step each month and needs no numbers', () => {
    const steps = buildTemplate({ template: 'habit', stepKind: 'step', fromYm: '2031-01', toYm: '2031-03', title: 'Practise' });
    expect(steps).toEqual([{ ym: '2031-01', title: 'Practise' }, { ym: '2031-02', title: 'Practise' }, { ym: '2031-03', title: 'Practise' }]);
    expect(templatePreview(steps)).toEqual({ count: 3, total: 0 });
  });
  it('returns nothing for a reversed range or no total', () => {
    expect(buildTemplate({ template: 'even', stepKind: 'amount', fromYm: '2031-05', toYm: '2031-01', total: 10 })).toEqual([]);
    expect(buildTemplate({ template: 'even', stepKind: 'amount', fromYm: '2031-01', toYm: '2031-02', total: 0 })).toEqual([]);
  });
  it('applying amounts keeps months that already have a plan', () => {
    const g = saving({ monthlyPlan: [{ month: '2031-02-01T00:00:00.000Z', amount: 999 }] });
    const steps = buildTemplate({ template: 'even', stepKind: 'amount', fromYm: '2031-01', toYm: '2031-03', total: 300 });
    const r = applyTemplate(g, [], steps, 'amount');
    expect(r.goal.monthlyPlan.map((m) => m.amount).sort((a, b) => a - b)).toEqual([100, 100, 999]);
  });
  it('applying step templates adds once and creates to-dos for tasks', () => {
    const steps = buildTemplate({ template: 'habit', stepKind: 'task', fromYm: '2031-01', toYm: '2031-02', title: 'Review' });
    const once = applyTemplate(personal(), [], steps, 'task', ids());
    expect(once.goal.steps).toHaveLength(2);
    expect(once.todos).toHaveLength(2);
    const twice = applyTemplate(once.goal, once.todos, steps, 'task', ids());
    expect(twice.goal.steps).toHaveLength(2);
  });
  it('ignores amount templates on a non-money goal', () => {
    const p = personal();
    expect(applyTemplate(p, [], [{ ym: '2031-01', title: '', amount: 5 }], 'amount').goal).toBe(p);
  });
});

describe('progress per style', () => {
  it('measured finance goal is saved over target, capped at 100%', () => {
    expect(goalProgress(saving({ amountSavedSoFar: 250 }), TODAY, ctx())).toMatchObject({ style: 'measured', fraction: 0.25, current: 250, target: 1000 });
    expect(goalProgress(saving({ amountSavedSoFar: 5000 }), TODAY, ctx()).fraction).toBe(1);
  });
  it('measured goal moves from the start value toward the target, up or down', () => {
    const down = fitness({ startValue: 90, targetValue: 80, currentValue: 85 });
    expect(goalProgress(down, TODAY, ctx()).fraction).toBeCloseTo(0.5);
    expect(goalProgress(down, TODAY, ctx([], 78)).fraction).toBe(1);
    expect(goalProgress(down, TODAY, ctx([], 95)).fraction).toBe(0);
    expect(measuredFraction(undefined, 5, 10)).toBe(0.5);
    expect(measuredFraction(0, null, 10)).toBe(0);
    expect(measuredFraction(0, 5, undefined)).toBe(0);
  });
  it('reads the latest weight for a weight goal and the entered value otherwise', () => {
    const entries = [{ date: '2031-01-01', weight: 90 }, { date: '2031-03-01', weight: 84 }, { date: '2031-02-01' }];
    expect(measuredValueFor(fitness({ metric: 'weight', currentValue: 99 }), entries)).toBe(84);
    expect(measuredValueFor(fitness({ metric: 'weight', currentValue: 99 }), [])).toBe(99);
    expect(measuredValueFor(fitness({ metric: 'run', currentValue: 7 }), entries)).toBe(7);
    expect(measuredValueFor(fitness({ metric: 'run' }), entries)).toBeNull();
  });
  it('milestone goal counts done steps, else its linked to-dos', () => {
    const withSteps = personal({ steps: [{ id: 'a', title: 'A', kind: 'step', done: true }, { id: 'b', title: 'B', kind: 'step' }] });
    expect(goalProgress(withSteps, TODAY, ctx()).fraction).toBe(0.5);
    const linked = [todo({ id: 'a', goalId: 'p1', status: 'done' }), todo({ id: 'b', goalId: 'p1' }), todo({ id: 'c', goalId: 'other', status: 'done' })];
    expect(goalProgress(personal(), TODAY, ctx(linked))).toMatchObject({ fraction: 0.5, todos: { done: 1, total: 2 } });
    expect(goalProgress(personal(), TODAY, ctx())).toMatchObject({ fraction: 0 });
  });
  it('an achieved goal always shows 100%', () => {
    expect(goalProgress(personal({ isAchieved: true }), TODAY, ctx()).fraction).toBe(1);
  });
  it('habit goal is this week\'s sessions over the weekly target', () => {
    // 15 May 2031 is a Thursday; the ISO week starts Monday 12 May.
    const g = personal({ style: 'habit', habitPerWeek: 4, habitLog: ['2031-05-11', '2031-05-12', '2031-05-14', '2031-05-15'] });
    expect(goalProgress(g, TODAY, ctx()).fraction).toBe(0.75);
    expect(habitStats(g, TODAY)).toMatchObject({ weekCount: 3, perWeek: 4, loggedToday: true, streak: 2 });
  });
  it('habit streak survives a not-yet-logged today and breaks on a gap', () => {
    const g = personal({ style: 'habit', habitLog: ['2031-05-12', '2031-05-13', '2031-05-14'] });
    expect(habitStats(g, TODAY)).toMatchObject({ loggedToday: false, streak: 3, perWeek: 3 });
    expect(habitStats(personal({ style: 'habit', habitLog: ['2031-05-10'] }), TODAY).streak).toBe(0);
  });
  it('toggles a habit day on and off, sorted', () => {
    const on = toggleHabitDay(personal(), '2031-05-15');
    expect(on.habitLog).toEqual(['2031-05-15']);
    expect(toggleHabitDay(toggleHabitDay(on, '2031-05-01'), '2031-05-15').habitLog).toEqual(['2031-05-01']);
  });
});

describe('long-term goals', () => {
  it('suggests one checkpoint per full year, linear toward the target', () => {
    expect(suggestCheckpoints('2031-01', '2034-01', 3000)).toEqual([{ ym: '2032-01', value: 1000 }, { ym: '2033-01', value: 2000 }]);
    expect(suggestCheckpoints('2031-01', '2031-11', 100)).toEqual([]);
  });
  it('says which year of how many', () => {
    const g = saving({ startDate: '2031-01-10', targetDate: '2033-12-31', horizon: 'long-term' });
    expect(yearOfTotal(g, TODAY)).toEqual({ year: 1, of: 3 });
    expect(yearOfTotal(g, new Date(2032, 6, 1))).toEqual({ year: 2, of: 3 });
    expect(yearOfTotal(g, new Date(2040, 0, 1))).toEqual({ year: 3, of: 3 });
    expect(yearOfTotal(personal(), TODAY)).toEqual({ year: 1, of: 1 });
  });
});

describe('year-end review', () => {
  const NOV = new Date(2031, 10, 20);
  const JAN = new Date(2032, 0, 10);
  it('is offered from November to January and reviews the year just ending or just ended', () => {
    expect(isReviewSeason(new Date(2031, 9, 31))).toBe(false);
    expect(isReviewSeason(NOV)).toBe(true);
    expect(isReviewSeason(new Date(2031, 11, 31))).toBe(true);
    expect(isReviewSeason(JAN)).toBe(true);
    expect(isReviewSeason(new Date(2032, 1, 1))).toBe(false);
    expect(reviewYear(NOV)).toBe(2031);
    expect(reviewYear(JAN)).toBe(2031);
  });
  it('lists open goals due this year that were not reviewed yet', () => {
    const goals = [
      personal({ id: 'a' }),
      personal({ id: 'b', isAchieved: true }),
      personal({ id: 'c', droppedAt: '2031-02-01T00:00:00Z' }),
      personal({ id: 'd', horizon: 'long-term', targetDate: '2034-01-01' }),
      personal({ id: 'e', horizon: 'long-term', targetDate: '2031-12-01' }),
      personal({ id: 'f', reviews: [{ year: 2031, outcome: 'carried', reviewedAt: '2031-11-01T00:00:00Z' }] }),
    ];
    expect(reviewCandidates(goals, NOV).map((g) => g.id)).toEqual(['a', 'e']);
    expect(reviewCandidates(goals, JAN).map((g) => g.id)).toEqual(['a', 'e']);
  });
  it('achieved marks the goal done and records the decision', () => {
    const g = applyReview(personal(), 'achieved', NOV);
    expect(g.isAchieved).toBe(true);
    expect(g.reviews).toEqual([{ year: 2031, outcome: 'achieved', reviewedAt: NOV.toISOString() }]);
  });
  it('carry over keeps the goal open and moves a passed target date a year on', () => {
    const g = applyReview(personal({ horizon: 'long-term', targetDate: '2031-12-31' }), 'carried', NOV);
    expect(g.isAchieved).toBe(false);
    expect(g.targetDate).toBe('2032-12-31');
    expect(applyReview(personal({ targetDate: '2035-06-01' }), 'carried', NOV).targetDate).toBe('2035-06-01');
    expect(applyReview(personal(), 'carried', NOV).targetDate).toBeUndefined();
  });
  it('drop hides the goal but keeps it for the history, and a reviewed goal is not offered again', () => {
    const g = applyReview(personal(), 'dropped', NOV);
    expect(g.droppedAt).toBe(NOV.toISOString());
    expect(activeGoals([g])).toEqual([]);
    expect(reviewCandidates([applyReview(personal(), 'carried', NOV)], NOV)).toEqual([]);
  });
  it('applies many decisions at once and builds the history newest first', () => {
    const goals = [personal({ id: 'a', title: 'B goal' }), personal({ id: 'b', title: 'A goal', reviews: [{ year: 2030, outcome: 'achieved', reviewedAt: '2030-12-01T00:00:00Z' }] }), personal({ id: 'c' })];
    const next = applyReviews(goals, { a: 'achieved', b: 'dropped' }, NOV);
    expect(next[2]).toBe(goals[2]);
    expect(reviewHistory(next).map((h) => [h.goalId, h.year, h.outcome])).toEqual([['b', 2031, 'dropped'], ['a', 2031, 'achieved'], ['b', 2030, 'achieved']]);
  });
});

describe('new goals', () => {
  it('builds a goal with an id, a trimmed title and an empty plan', () => {
    const g = newGoal({ title: '  Run 10K ', area: 'fitness', today: TODAY, metric: 'run' }, () => 'g-1');
    expect(g).toMatchObject({ id: 'g-1', title: 'Run 10K', area: 'fitness', isAchieved: false, steps: [], metric: 'run', createdAt: TODAY.toISOString() });
  });
});
