import { describe, it, expect } from 'vitest';
import type { Expense, ExpenseGroup, RegionExpense } from '../types';
import {
  DEFAULT_GROUPS, OTHER_GROUP_ID, applyGroupAssignments, buildNameToGroup, clearGroupAssignments, countByGroup, dueDayResolver, groupDisplayName,
  groupExpenses, groupStatus, insertGroup, isPastDue, itemStatus, migrateGroups, moveGroup, rehomeGroup, resolveDueDay, resolveGroups,
  suggestGroup, type StatusCtx,
} from './expenseGroups';
import { buildMonthRows, type MonthRow } from './expensesView';

const row = (name: string, planned: number, actual: number | null, month = 'December 2031'): MonthRow =>
  ({ name, planned, actual, month, inRegion1: true, inRegion2: false });
const exp = (name: string, amount: number, groupId?: string): Expense => ({ name, amounts: { default: amount }, source: 'salary', ...(groupId ? { groupId } : {}) });
const reg2 = (name: string, amount: number, groupId?: string): RegionExpense => ({ name, amount, source: 'salary', ...(groupId ? { groupId } : {}) });

// arbitrary fixed "today": 15 December 2031
const TODAY = new Date(2031, 11, 15);
const ctxFor = (monthDate: Date, today: Date = TODAY, due = 10): StatusCtx => ({ today, monthDate, dueDay: () => due });
const DEC = new Date(2031, 11, 1);

describe('resolveGroups / defaults', () => {
  it('falls back to the defaults, sorted, with other', () => {
    const g = resolveGroups(undefined);
    expect(g.map((x) => x.id)).toEqual(['monthly', 'card', 'emi', 'support', 'other']);
    expect(resolveGroups({ expenseGroups: [] }).map((x) => x.id)).toEqual(g.map((x) => x.id));
  });
  it('returns copies, never the shared default objects', () => {
    const g = resolveGroups({});
    g[0].name = 'changed';
    expect(DEFAULT_GROUPS[0].name).toBe('Monthly expenses');
  });
  it('sorts stored groups by order and appends other when missing', () => {
    const stored: ExpenseGroup[] = [
      { id: 'b', name: 'B', color: 'ok', icon: 'home', order: 5 },
      { id: 'a', name: 'A', color: 'ok', icon: 'home', order: 1 },
    ];
    const g = resolveGroups({ expenseGroups: stored });
    expect(g.map((x) => x.id)).toEqual(['a', 'b', OTHER_GROUP_ID]);
    expect(g[2].order).toBe(6);
  });
  it('shows the i18n name until renamed, then the stored name', () => {
    const t = (k: string) => `T(${k})`;
    expect(groupDisplayName(DEFAULT_GROUPS[0], t)).toBe('T(expensesPage.groups.monthly)');
    expect(groupDisplayName({ ...DEFAULT_GROUPS[0], name: 'Home', nameKey: undefined }, t)).toBe('Home');
  });
});

describe('due day', () => {
  it('uses the group value, then the settings value, then 10 (clamped 1-28)', () => {
    const groups: ExpenseGroup[] = [
      { id: 'a', name: 'A', color: 'a', icon: 'home', order: 0, dueDay: 25 },
      { id: 'b', name: 'B', color: 'a', icon: 'home', order: 1 },
      { id: 'c', name: 'C', color: 'a', icon: 'home', order: 2, dueDay: 99 },
    ];
    const due = dueDayResolver(groups, 5);
    expect(due('a')).toBe(25);
    expect(due('b')).toBe(5);
    expect(due('c')).toBe(28);
    expect(due('unknown')).toBe(5);
    expect(dueDayResolver(groups)('b')).toBe(10);
    expect(dueDayResolver(groups, Number.NaN)('b')).toBe(10);
    expect(resolveDueDay({})).toBe(10);
    expect(resolveDueDay({ expenseDueDay: 0 })).toBe(1);
    expect(resolveDueDay({ expenseDueDay: 15 })).toBe(15);
  });
});

describe('suggestGroup', () => {
  const g = DEFAULT_GROUPS;
  it('maps one name per group in English', () => {
    expect(suggestGroup('Credit card', g)).toBe('card');
    expect(suggestGroup('Home loan EMI', g)).toBe('emi');
    expect(suggestGroup('Support parents', g)).toBe('support');
    expect(suggestGroup('Groceries', g)).toBe('monthly');
    expect(suggestGroup('Rent', g)).toBe('monthly');
    expect(suggestGroup('Gas and electricity', g)).toBe('monthly');
    expect(suggestGroup('Home insurance', g)).toBe('monthly');
    expect(suggestGroup('Netflix', g)).toBe(OTHER_GROUP_ID);
  });
  it('maps French and Dutch names and ignores accents and case', () => {
    expect(suggestGroup('Carte Visa', g)).toBe('card');
    expect(suggestGroup('PRÊT immobilier', g)).toBe('emi');
    expect(suggestGroup('Soutien famille', g)).toBe('support');
    expect(suggestGroup('Loyer', g)).toBe('monthly');
    expect(suggestGroup('Assurance auto', g)).toBe('monthly');
    expect(suggestGroup('Kredietkaart', g)).toBe('card');
    expect(suggestGroup('Hypotheek', g)).toBe('emi');
    expect(suggestGroup('Ouders', g)).toBe('support');
    expect(suggestGroup('Huur', g)).toBe('monthly');
    expect(suggestGroup('Boodschappen', g)).toBe('monthly');
  });
  it('matches at the start of a word only, so "parents" is support, not rent, and "premium" is not an EMI', () => {
    expect(suggestGroup('Parents', g)).toBe('support');
    expect(suggestGroup('Premium TV', g)).toBe(OTHER_GROUP_ID);
    expect(suggestGroup('Current account fees', g)).toBe(OTHER_GROUP_ID);
  });
  it('falls back to other when the suggested group was deleted', () => {
    expect(suggestGroup('Groceries', g.filter((x) => x.id !== 'monthly'))).toBe(OTHER_GROUP_ID);
    expect(suggestGroup('', g)).toBe(OTHER_GROUP_ID);
  });
});

describe('buildNameToGroup / migrateGroups', () => {
  const groups = DEFAULT_GROUPS;
  it('lets an explicit group id win, region 1 first, and maps unknown ids to other', () => {
    const map = buildNameToGroup(
      [exp('Rent', 1, 'monthly'), exp('Old', 1, 'gone'), exp('Plain', 1)],
      [reg2('Rent', 5, 'card'), reg2('Sent', 5, 'support'), reg2('Plain', 5, 'emi')],
      groups,
    );
    expect(map).toEqual({ Rent: 'monthly', Old: OTHER_GROUP_ID, Sent: 'support', Plain: 'emi' });
  });
  it('lists names without a group id once, with a suggestion and confidence', () => {
    const r = migrateGroups([exp('Groceries', 1), exp('Rent', 1, 'monthly'), exp('Netflix', 1)], [reg2('Groceries', 5), reg2('Rent', 5), reg2('Parents', 5)], groups);
    expect(r).toEqual([
      { name: 'Groceries', suggested: 'monthly', confident: true },
      { name: 'Netflix', suggested: OTHER_GROUP_ID, confident: false },
      { name: 'Parents', suggested: 'support', confident: true },
    ]);
  });
  it('treats a name as grouped when either region has the id', () => {
    expect(migrateGroups([exp('A', 1)], [reg2('A', 1, 'card')], groups)).toEqual([]);
  });
  it('is not confident when the keyword group was deleted', () => {
    const r = migrateGroups([exp('Groceries', 1)], [], groups.filter((g) => g.id !== 'monthly'));
    expect(r).toEqual([{ name: 'Groceries', suggested: OTHER_GROUP_ID, confident: false }]);
  });
});

describe('applyGroupAssignments / clearGroupAssignments / rehomeGroup', () => {
  it('writes group ids on both regions without mutating the inputs', () => {
    const e = [exp('A', 1), exp('B', 1)];
    const r = [reg2('A', 5)];
    const frozenE = JSON.stringify(e);
    const out = applyGroupAssignments(e, r, { A: 'card' });
    expect(out.expenses[0].groupId).toBe('card');
    expect(out.region2[0].groupId).toBe('card');
    expect(out.expenses[1]).toBe(e[1]);
    expect(out.expenses).not.toBe(e);
    expect(JSON.stringify(e)).toBe(frozenE);
    expect(e[0].groupId).toBeUndefined();
  });
  it('clears assignments for the given names only', () => {
    const e = [exp('A', 1, 'card'), exp('B', 1, 'emi')];
    const out = clearGroupAssignments(e, [reg2('A', 5, 'card')], ['A']);
    expect('groupId' in out.expenses[0]).toBe(false);
    expect(out.expenses[1].groupId).toBe('emi');
    expect(out.region2[0].groupId).toBeUndefined();
    expect(e[0].groupId).toBe('card');
  });
  it('re-homes a deleted group to other and counts names per group', () => {
    const e = [exp('A', 1, 'card'), exp('B', 1, 'card'), exp('C', 1, 'emi'), exp('D', 1)];
    const r = [reg2('A', 5, 'card'), reg2('E', 5, 'support')];
    const out = rehomeGroup(e, r, 'card');
    expect(out.expenses.map((x) => x.groupId)).toEqual([OTHER_GROUP_ID, OTHER_GROUP_ID, 'emi', undefined]);
    expect(out.region2[0].groupId).toBe(OTHER_GROUP_ID);
    expect(out.region2[1].groupId).toBe('support');
    const counts = countByGroup(e, r, DEFAULT_GROUPS);
    expect(counts).toMatchObject({ card: 2, emi: 1, support: 1, monthly: 0, other: 1 });
  });
});

describe('insertGroup / moveGroup', () => {
  it('inserts before other and renumbers', () => {
    const out = insertGroup(DEFAULT_GROUPS, { id: 'tax', name: 'Taxes', color: 'bad', icon: 'bank', order: 99 });
    expect(out.map((g) => g.id)).toEqual(['monthly', 'card', 'emi', 'support', 'tax', 'other']);
    expect(out.map((g) => g.order)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('appends when there is no other', () => {
    const out = insertGroup([{ id: 'a', name: 'A', color: 'a', icon: 'home', order: 0 }], { id: 'b', name: 'B', color: 'a', icon: 'home', order: 5 });
    expect(out.map((g) => g.id)).toEqual(['a', 'b']);
  });
  it('moves up and down and ignores out-of-range moves', () => {
    expect(moveGroup(DEFAULT_GROUPS, 'card', -1).map((g) => g.id)).toEqual(['card', 'monthly', 'emi', 'support', 'other']);
    expect(moveGroup(DEFAULT_GROUPS, 'card', 1).map((g) => g.id)).toEqual(['monthly', 'emi', 'card', 'support', 'other']);
    expect(moveGroup(DEFAULT_GROUPS, 'monthly', -1).map((g) => g.id)).toEqual(['monthly', 'card', 'emi', 'support', 'other']);
    expect(moveGroup(DEFAULT_GROUPS, 'other', 1).map((g) => g.id)).toEqual(['monthly', 'card', 'emi', 'support', 'other']);
    expect(moveGroup(DEFAULT_GROUPS, 'nope', 1).map((g) => g.order)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('isPastDue / itemStatus', () => {
  it('past months are always past due, future months never', () => {
    expect(isPastDue(ctxFor(new Date(2031, 10, 1)), 'x')).toBe(true);
    expect(isPastDue(ctxFor(new Date(2030, 11, 1)), 'x')).toBe(true);
    expect(isPastDue(ctxFor(new Date(2032, 0, 1)), 'x')).toBe(false);
  });
  it('current month: overdue only strictly after the due day', () => {
    const at = (day: number) => ctxFor(DEC, new Date(2031, 11, day));
    expect(isPastDue(at(9), 'x')).toBe(false);
    expect(isPastDue(at(10), 'x')).toBe(false);
    expect(isPastDue(at(11), 'x')).toBe(true);
  });
  it('year boundary: January selected in December is future, December selected in January is past', () => {
    expect(isPastDue(ctxFor(new Date(2032, 0, 1), new Date(2031, 11, 31)), 'x')).toBe(false);
    expect(isPastDue(ctxFor(new Date(2031, 11, 1), new Date(2032, 0, 1)), 'x')).toBe(true);
  });
  it('matrix of the four states', () => {
    const cur = ctxFor(DEC); // 15th, due 10 => past due
    const early = ctxFor(DEC, new Date(2031, 11, 5));
    const past = ctxFor(new Date(2031, 10, 1));
    const future = ctxFor(new Date(2032, 0, 1));
    expect(itemStatus(row('a', 100, 120), 'g', cur)).toBe('over');
    expect(itemStatus(row('a', 100, 100), 'g', cur)).toBe('onTrack');
    expect(itemStatus(row('a', 100, 40), 'g', cur)).toBe('onTrack');
    expect(itemStatus(row('a', 100, null), 'g', cur)).toBe('overdue');
    expect(itemStatus(row('a', 100, null), 'g', early)).toBe('notEntered');
    expect(itemStatus(row('a', 100, null), 'g', past)).toBe('overdue');
    expect(itemStatus(row('a', 100, null), 'g', future)).toBe('notEntered');
    expect(itemStatus(row('a', 100, 150), 'g', past)).toBe('over');
    expect(itemStatus(row('a', 100, 150), 'g', future)).toBe('over');
  });
  it('planned 0: not entered is never overdue, any actual above 0 is over, 0 is on track', () => {
    const past = ctxFor(new Date(2031, 10, 1));
    expect(itemStatus(row('a', 0, null), 'g', past)).toBe('notEntered');
    expect(itemStatus(row('a', 0, 5), 'g', past)).toBe('over');
    expect(itemStatus(row('a', 0, 0), 'g', past)).toBe('onTrack');
  });
  it('asks the due day of the item group', () => {
    const ctx: StatusCtx = { today: new Date(2031, 11, 15), monthDate: DEC, dueDay: (id) => (id === 'late' ? 20 : 10) };
    expect(itemStatus(row('a', 100, null), 'late', ctx)).toBe('notEntered');
    expect(itemStatus(row('a', 100, null), 'early', ctx)).toBe('overdue');
  });
});

describe('groupStatus', () => {
  it('worst child wins in the order overdue, over, notEntered, onTrack', () => {
    expect(groupStatus(['onTrack', 'notEntered', 'over', 'overdue']).state).toBe('overdue');
    expect(groupStatus(['onTrack', 'notEntered', 'over']).state).toBe('over');
    expect(groupStatus(['onTrack', 'notEntered']).state).toBe('notEntered');
    expect(groupStatus(['onTrack', 'onTrack']).state).toBe('onTrack');
    expect(groupStatus([]).state).toBe('onTrack');
  });
  it('counts attention as overdue plus over', () => {
    const s = groupStatus(['overdue', 'over', 'over', 'notEntered', 'onTrack']);
    expect(s).toEqual({ state: 'overdue', attention: 3, total: 5, over: 2, overdue: 1, notEntered: 1 });
  });
});

describe('groupExpenses', () => {
  const groups = DEFAULT_GROUPS;
  const ctx = ctxFor(DEC);
  const rows = [
    row('Groceries', 400, 380), row('Rent', 1000, null), row('Visa', 300, 420), row('Loan', 700, 700), row('Mystery', 50, null),
  ];
  const map = { Groceries: 'monthly', Rent: 'monthly', Visa: 'card', Loan: 'emi' };

  it('buckets rows, puts unmapped names in other and drops empty groups', () => {
    const out = groupExpenses(rows, map, groups, ctx);
    expect(out.map((g) => g.group.id).sort()).toEqual(['card', 'emi', 'monthly', 'other']);
    expect(out.find((g) => g.group.id === 'support')).toBeUndefined();
    expect(out.find((g) => g.group.id === 'other')?.rows.map((r) => r.name)).toEqual(['Mystery']);
  });
  it('sorts groups worst first and rows worst first inside', () => {
    const out = groupExpenses(rows, map, groups, ctx);
    // monthly has an overdue row (rank 4), other has an overdue row, card is over, emi on track
    expect(out.map((g) => g.group.id)).toEqual(['monthly', 'other', 'card', 'emi']);
    expect(out[0].rows.map((r) => r.name)).toEqual(['Rent', 'Groceries']);
    expect(out[0].status).toMatchObject({ state: 'overdue', attention: 1, total: 2 });
    expect(out[0].statuses).toEqual({ Rent: 'overdue', Groceries: 'onTrack' });
  });
  it('totals planned, actual and difference like summarize', () => {
    const out = groupExpenses(rows, map, groups, ctx);
    const monthly = out.find((g) => g.group.id === 'monthly');
    expect(monthly).toMatchObject({ planned: 1400, actual: 380, hasActuals: true, diff: 380 - 1400 });
    const other = out.find((g) => g.group.id === 'other');
    expect(other).toMatchObject({ planned: 50, actual: 0, hasActuals: false, diff: null });
  });
  it('breaks ties by attention, overspend, planned, then group order', () => {
    const a = [row('x', 100, 150), row('y', 100, 150), row('z', 100, 130)];
    const m = { x: 'card', y: 'card', z: 'emi' };
    expect(groupExpenses(a, m, groups, ctx).map((g) => g.group.id)).toEqual(['card', 'emi']); // 2 attention beats 1
    const b = [row('x', 100, 120), row('z', 100, 190)];
    expect(groupExpenses(b, { x: 'card', z: 'emi' }, groups, ctx).map((g) => g.group.id)).toEqual(['emi', 'card']); // 90 over beats 20 over
    const c = [row('x', 100, 100), row('z', 300, 300)];
    expect(groupExpenses(c, { x: 'card', z: 'emi' }, groups, ctx).map((g) => g.group.id)).toEqual(['emi', 'card']); // bigger plan first
    const d = [row('x', 100, 100), row('z', 100, 100)];
    expect(groupExpenses(d, { x: 'emi', z: 'card' }, groups, ctx).map((g) => g.group.id)).toEqual(['card', 'emi']); // group order
  });
  it('sorts rows by state, overspend, planned then name', () => {
    const r = [row('b', 100, 100), row('a', 100, 100), row('big', 500, 500), row('over', 10, 50), row('late', 10, null)];
    const out = groupExpenses(r, {}, groups, ctx)[0];
    expect(out.rows.map((x) => x.name)).toEqual(['late', 'over', 'big', 'a', 'b']);
  });
  it('ignores a mapping to a group that no longer exists and survives a groups list without other', () => {
    const out = groupExpenses([row('x', 10, 10)], { x: 'gone' }, groups.filter((g) => g.id !== OTHER_GROUP_ID), ctx);
    expect(out).toHaveLength(1);
    expect(out[0].group.id).toBe(OTHER_GROUP_ID);
  });
  it('returns nothing for no rows', () => {
    expect(groupExpenses([], map, groups, ctx)).toEqual([]);
  });
  it('past months make every planned, empty row overdue; future months make none overdue', () => {
    const past = groupExpenses([row('Rent', 1000, null)], map, groups, ctxFor(new Date(2031, 10, 1)));
    expect(past[0].status.state).toBe('overdue');
    const future = groupExpenses([row('Rent', 1000, null)], map, groups, ctxFor(new Date(2032, 2, 1)));
    expect(future[0].status.state).toBe('notEntered');
    expect(future[0].status.attention).toBe(0);
  });
  it('works on real month rows including a region 2 amount converted by the rate, and a zero rate contributes nothing', () => {
    const e = [exp('Sent', 0, 'support'), exp('Rent', 1000, 'monthly')];
    const r2 = [reg2('Sent', 8000, 'support')];
    const names = buildNameToGroup(e, r2, groups);
    const withRate = buildMonthRows(e, r2, [{ name: 'Sent', planned: 100, actual: 130, month: 'December 2031' }], 'December 2031', 80);
    const g = groupExpenses(withRate, names, groups, ctx);
    const support = g.find((x) => x.group.id === 'support');
    expect(support?.planned).toBe(100);
    expect(support?.status.state).toBe('over');
    const noRate = buildMonthRows(e, r2, [], 'December 2031', 0);
    expect(groupExpenses(noRate, names, groups, ctx).find((x) => x.group.id === 'support')?.planned).toBe(0);
    // planned 0 and nothing entered is never overdue
    expect(groupExpenses(noRate, names, groups, ctx).find((x) => x.group.id === 'support')?.status.state).toBe('notEntered');
  });
});
