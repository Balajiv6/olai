import { describe, it, expect } from 'vitest';
import type { AppData } from '../types';
import {
  SHARE_KIND, SHARE_VERSION, buildShareBundle, bundleCounts, isShareBundle, mergeShareBundle, parseShareBundle, shareableCounts, totalCount,
} from './shareBundle';

const NOW = new Date('2031-05-06T07:08:09.000Z');

const sender = (): AppData => ({
  todos: [
    { id: 't1', name: 'Buy gift', priority: 'high', status: 'yet to start', isAppointment: false, notificationIds: ['n1'] },
    { id: 't2', name: 'Old task', priority: 'low', status: 'done', isAppointment: false, archivedAt: '2030-01-01T00:00:00Z' },
    { id: 'a1', name: 'Dentist', priority: 'medium', status: 'yet to start', isAppointment: true, appointmentDate: '2031-06-01', appointmentTime: '10:00', notificationIds: ['n2'] },
  ],
  savingsGoals: [{ id: 'g1', title: 'Trip', targetAmount: 1000, priority: 1, isAchieved: true, remainingAmount: 0, amountSavedSoFar: 1000, currency: 'EUR', monthlyPlan: [{ month: '2031-06', amount: 100 }], actualPlan: [{ month: '2031-06', amount: 100 }] }],
  expensePeriods: [{ id: 'pa', name: 'First half' }, { id: 'pb', name: 'Second half' }],
  expenses: [{ name: 'Rent', amounts: { pa: 500, pb: 0 }, source: 'salary', groupId: 'grp-sender' }, { name: 'Gas', amounts: { pa: 20, pb: 20 }, source: 'both' }],
  notes: [{ id: 'nn1', title: 'Wi-Fi', content: 'ask mum', category: 'Home', createdAt: '2031-01-01', updatedAt: '2031-01-02', isPinned: true }],
  credentials: [{ id: 'c1', name: 'Bank', username: 'u', password: 'p' }],
} as unknown as AppData);

const receiver = (): AppData => ({
  todos: [{ id: 'mine', name: 'My task', priority: 'low', status: 'in progress', isAppointment: false }],
  savingsGoals: [{ id: 'mg', title: 'Car', targetAmount: 5000, priority: 3, isAchieved: false, remainingAmount: 4000, amountSavedSoFar: 1000, currency: 'EUR', monthlyPlan: [], actualPlan: [] }],
  expensePeriods: [{ id: 'p1', name: 'Period 1' }, { id: 'p2', name: 'Period 2' }],
  expenses: [{ name: 'rent', amounts: { p1: 700, p2: 0 }, source: 'salary' }],
  notes: [{ id: 'mn', title: 'Mine', content: '', category: 'Home', createdAt: '', updatedAt: '', isPinned: false }],
} as unknown as AppData);

const ids = () => { let n = 0; return () => `new-${++n}`; };

describe('building a share', () => {
  it('counts what can be shared per category', () => {
    expect(shareableCounts(sender())).toEqual({ calendar: 1, todos: 1, savings: 1, household: 2, notes: 1 });
    expect(shareableCounts(null)).toEqual({ calendar: 0, todos: 0, savings: 0, household: 0, notes: 0 });
  });

  it('includes only the chosen categories and never secrets or device alert ids', () => {
    const b = buildShareBundle(sender(), ['calendar', 'todos', 'notes'], '  Priya ', NOW);
    expect(b.kind).toBe(SHARE_KIND);
    expect(b.v).toBe(SHARE_VERSION);
    expect(b.from).toBe('Priya');
    expect(b.createdAt).toBe(NOW.toISOString());
    expect(Object.keys(b.items).sort()).toEqual(['calendar', 'notes', 'todos']);
    expect(b.items.todos?.map((t) => t.id)).toEqual(['t1']); // archived task left out
    expect(b.items.calendar?.[0].notificationIds).toBeUndefined();
    expect(JSON.stringify(b)).not.toContain('credentials');
    expect(JSON.stringify(b)).not.toContain('"p"');
  });

  it('household leaves out funding (it names the sender\'s own benefits)', () => {
    const d = sender();
    d.expenses = [{ name: 'rent', amounts: { p1: 700 }, source: 'foodCard', funding: [{ benefit: 'Food Card', percent: 100 }] }];
    const b = buildShareBundle(d, ['household'], 'Priya', NOW);
    expect(b.items.household?.expenses[0].funding).toBeUndefined();
    expect(b.items.household?.expenses[0].source).toBe('foodCard');
    expect(JSON.stringify(parseShareBundle(JSON.parse(JSON.stringify(b))))).not.toContain('funding');
  });

  it('household carries its periods so amounts can be mapped', () => {
    const b = buildShareBundle(sender(), ['household'], 'Priya', NOW);
    expect(b.items.household?.periods).toHaveLength(2);
    expect(b.items.household?.expenses).toHaveLength(2);
  });
});

describe('parsing a share', () => {
  it('round-trips through JSON and counts the items', () => {
    const b = buildShareBundle(sender(), ['calendar', 'todos', 'savings', 'household', 'notes'], 'Priya', NOW);
    const parsed = parseShareBundle(JSON.parse(JSON.stringify(b)))!;
    expect(parsed).not.toBeNull();
    expect(bundleCounts(parsed)).toEqual({ calendar: 1, todos: 1, savings: 1, household: 2, notes: 1 });
    expect(totalCount(bundleCounts(parsed))).toBe(6);
  });

  it('rejects other files, newer versions and drops malformed items', () => {
    expect(isShareBundle({ kind: SHARE_KIND })).toBe(true);
    expect(isShareBundle({ todos: [] })).toBe(false);
    expect(parseShareBundle({ todos: [] })).toBeNull();
    expect(parseShareBundle({ kind: SHARE_KIND, v: 99, items: {} })).toBeNull();
    expect(parseShareBundle({ kind: SHARE_KIND, v: 1, items: 'x' })).toBeNull();
    const p = parseShareBundle({ kind: SHARE_KIND, v: 1, from: 5, items: { notes: [{ title: 'ok' }, { nope: 1 }, 7], todos: 'bad', savings: [{ title: 'x', targetAmount: 'abc' }] } })!;
    expect(p.from).toBe('');
    expect(p.items.notes).toHaveLength(1);
    expect(p.items.todos).toEqual([]);
    expect(p.items.savings).toEqual([]);
  });

  it('a calendar entry stays an appointment and a to-do stays a task, whatever the file says', () => {
    const p = parseShareBundle({ kind: SHARE_KIND, v: 1, from: 'A', items: { calendar: [{ name: 'x', isAppointment: false }], todos: [{ name: 'y', isAppointment: true }] } })!;
    expect(p.items.calendar?.[0].isAppointment).toBe(true);
    expect(p.items.todos?.[0].isAppointment).toBe(false);
  });
});

describe('merging a share', () => {
  const full = () => buildShareBundle(sender(), ['calendar', 'todos', 'savings', 'household', 'notes'], 'Priya', NOW);

  it('adds everything as new items with fresh ids, tagged with the sender, and keeps existing items', () => {
    const mine = receiver();
    const snapshot = JSON.stringify(mine);
    const { patch, added } = mergeShareBundle(mine, full(), ids());
    expect(JSON.stringify(mine)).toBe(snapshot); // input untouched
    expect(added).toEqual({ calendar: 1, todos: 1, savings: 1, household: 2, notes: 1 });

    expect(patch.todos?.[0]).toEqual(mine.todos[0]);
    const newTodos = patch.todos!.slice(1);
    expect(newTodos.map((t) => t.id)).toEqual(['new-1', 'new-2']);
    expect(newTodos.every((t) => t.importedFrom === 'Priya')).toBe(true);
    expect(newTodos.some((t) => t.id === 'a1' || t.id === 't1')).toBe(false);
    expect(newTodos.find((t) => t.isAppointment)?.appointmentDate).toBe('2031-06-01');
    expect(newTodos.every((t) => t.notificationIds === undefined)).toBe(true);

    expect(patch.notes).toHaveLength(2);
    expect(patch.notes![0]).toEqual(mine.notes[0]);
    expect(patch.notes![1]).toMatchObject({ title: 'Wi-Fi', importedFrom: 'Priya', isPinned: false });
    expect(patch.notes![1].id).not.toBe('nn1');
  });

  it('savings goals arrive without the sender\'s progress and rank after the existing ones', () => {
    const { patch } = mergeShareBundle(receiver(), full(), ids());
    expect(patch.savingsGoals).toHaveLength(2);
    expect(patch.savingsGoals![0].id).toBe('mg');
    expect(patch.savingsGoals![1]).toMatchObject({ title: 'Trip', priority: 4, isAchieved: false, amountSavedSoFar: 0, remainingAmount: 1000, actualPlan: [], importedFrom: 'Priya' });
    expect(patch.savingsGoals![1].monthlyPlan).toHaveLength(1);
  });

  it('household expenses map to the receiver\'s periods and never replace a same-named expense', () => {
    const { patch } = mergeShareBundle(receiver(), full(), ids());
    expect(patch.expenses).toHaveLength(3);
    expect(patch.expenses![0]).toEqual(receiver().expenses[0]);
    expect(patch.expenses![1]).toMatchObject({ name: 'Rent (Priya)', amounts: { p1: 500, p2: 0 }, importedFrom: 'Priya' });
    expect(patch.expenses![1].groupId).toBeUndefined();
    expect(patch.expenses![2]).toMatchObject({ name: 'Gas', amounts: { p1: 20, p2: 20 } });
  });

  it('periods the receiver does not have are dropped, and a nameless sender adds no tag', () => {
    const b = buildShareBundle({ ...sender(), expensePeriods: [{ id: 'pa', name: 'A' }, { id: 'pb', name: 'B' }, { id: 'pc', name: 'C' }], expenses: [{ name: 'Gas', amounts: { pa: 1, pc: 3 }, source: 'both' }] } as AppData, ['household'], '', NOW);
    const { patch } = mergeShareBundle({ ...receiver(), expenses: [] }, b, ids());
    expect(patch.expenses![0]).toEqual({ name: 'Gas', amounts: { p1: 1 }, source: 'both' });
    const dup = mergeShareBundle({ ...receiver(), expenses: [{ name: 'Gas', amounts: {}, source: 'both' }] }, b, ids());
    expect(dup.patch.expenses![1].name).toBe('Gas (2)');
  });

  it('merging twice adds the items twice (always new) and an empty bundle changes nothing', () => {
    const gen = ids();
    const once = mergeShareBundle(receiver(), full(), gen);
    const twice = mergeShareBundle({ ...receiver(), ...once.patch } as AppData, full(), gen);
    expect(twice.patch.notes).toHaveLength(3);
    expect(new Set(twice.patch.todos!.map((t) => t.id)).size).toBe(twice.patch.todos!.length);
    const none = mergeShareBundle(receiver(), buildShareBundle(sender(), [], 'P', NOW), ids());
    expect(none.patch).toEqual({});
    expect(totalCount(none.added)).toBe(0);
  });

  it('uses real unique ids by default', () => {
    const { patch } = mergeShareBundle(receiver(), full());
    const all = [...patch.todos!, ...patch.notes!, ...patch.savingsGoals!].map((x) => x.id);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('calendar events in a share', () => {
  const withEvents = (): AppData => ({
    ...sender(),
    events: [
      { id: 'e1', title: 'Sofie birthday', kind: 'important', date: '2031-12-24', repeat: 'yearly', remindDays: [1, 7], importedFrom: 'Old' },
      { id: 'e2', title: 'Pay tax', kind: 'important', date: '2031-01-02', repeat: 'yearly', remindDays: [30], needsAction: true },
    ],
    todos: [...sender().todos, { id: 'lt', name: 'Pay tax', priority: 'medium', status: 'yet to start', isAppointment: false, eventId: 'e2', dueDate: '2032-01-02' }, { id: 'ot', name: 'Orphan', priority: 'medium', status: 'yet to start', isAppointment: false, eventId: 'gone' }],
  } as AppData);

  it('counts events with the calendar category, and builds them only when calendar is chosen', () => {
    expect(shareableCounts(withEvents()).calendar).toBe(3);
    const b = buildShareBundle(withEvents(), ['calendar'], 'Priya', NOW);
    expect(b.items.events).toHaveLength(2);
    expect(b.items.events![0].importedFrom).toBeUndefined();
    expect(bundleCounts(b).calendar).toBe(3);
    expect(buildShareBundle(withEvents(), ['todos'], 'Priya', NOW).items.events).toBeUndefined();
    expect(buildShareBundle(sender(), ['calendar'], 'Priya', NOW).items.events).toBeUndefined();
  });

  it('parsing drops malformed events and normalises unknown kind, repeat and reminders', () => {
    const p = parseShareBundle({ kind: SHARE_KIND, v: 1, from: 'A', items: { events: [
      { id: 'x', title: 'ok', date: '2031-01-01', kind: 'weird', repeat: 'daily', remindDays: [1, -2, 'a', 7.5, 400, 30] },
      { id: 'y', title: 'no date' }, { id: 'z', date: '2031-01-01' }, 'junk',
    ] } })!;
    expect(p.items.events).toEqual([{ id: 'x', title: 'ok', date: '2031-01-01', kind: 'important', repeat: 'none', remindDays: [1, 30] }]);
    expect(parseShareBundle({ kind: SHARE_KIND, v: 1, from: '', items: { events: [{ title: 't', date: '2031-01-01' }] } })!.items.events![0].remindDays).toEqual([]);
  });

  it('merging adds events as new items, keeps the to-do link to a shared event and drops a dangling one', () => {
    const b = parseShareBundle(JSON.parse(JSON.stringify(buildShareBundle(withEvents(), ['calendar', 'todos'], 'Priya', NOW))))!;
    const mine = { ...receiver(), events: [{ id: 'mine-e', title: 'Mine', kind: 'important', date: '2031-02-02', repeat: 'none', remindDays: [] }] } as AppData;
    const { patch, added } = mergeShareBundle(mine, b, ids());
    expect(added.calendar).toBe(3);
    expect(patch.events).toHaveLength(3);
    expect(patch.events![0].id).toBe('mine-e');
    expect(patch.events!.slice(1).map((e) => e.id)).toEqual(['new-1', 'new-2']);
    expect(patch.events!.slice(1).every((e) => e.importedFrom === 'Priya')).toBe(true);
    const linked = patch.todos!.find((t) => t.name === 'Pay tax')!;
    expect(linked.eventId).toBe('new-2');
    expect(patch.todos!.find((t) => t.name === 'Orphan')!.eventId).toBeUndefined();
  });

  it('a bundle without events leaves the receiver events alone', () => {
    const { patch } = mergeShareBundle(receiver(), buildShareBundle(sender(), ['notes'], 'P', NOW), ids());
    expect(patch.events).toBeUndefined();
  });
});

describe('sharing fitness and personal goals with the goals category', () => {
  const withGoals = (): AppData => ({
    ...sender(),
    todos: [{ id: 'tt', name: 'Pay tax', priority: 'medium', status: 'done', isAppointment: false, goalId: 'pg' }],
    goals: [{
      id: 'pg', title: 'Learn Dutch', area: 'personal', category: 'Growth', isAchieved: true, currentValue: 5, habitLog: ['2031-05-01'],
      droppedAt: '2031-01-01T00:00:00Z', reviews: [{ year: 2030, outcome: 'carried', reviewedAt: '2030-12-01T00:00:00Z' }],
      steps: [{ id: 's1', title: 'Pay tax', kind: 'task', todoId: 'tt', done: true }, { id: 's2', title: 'Basics', kind: 'step', ym: '2031-06', done: true }],
    }],
  } as unknown as AppData);

  it('counts them with the savings category and carries them in the bundle', () => {
    expect(shareableCounts(withGoals()).savings).toBe(2);
    const b = buildShareBundle(withGoals(), ['savings'], 'Priya', NOW);
    expect(b.items.goals).toHaveLength(1);
    expect(bundleCounts(parseShareBundle(JSON.parse(JSON.stringify(b)))!).savings).toBe(2);
    expect(buildShareBundle(sender(), ['savings'], 'Priya', NOW).items.goals).toBeUndefined();
    expect(buildShareBundle(withGoals(), ['todos'], 'Priya', NOW).items.goals).toBeUndefined();
  });

  it('drops malformed goals on parse', () => {
    const p = parseShareBundle({ kind: SHARE_KIND, v: 1, items: { goals: [{ title: 'ok', area: 'fitness' }, { title: 'no area' }, { area: 'personal' }, 3] } })!;
    expect(p.items.goals).toHaveLength(1);
  });

  it('merges as new goals without the sender\'s progress, relinking shared to-dos', () => {
    const b = parseShareBundle(JSON.parse(JSON.stringify(buildShareBundle(withGoals(), ['todos', 'savings'], 'Priya', NOW))))!;
    const { patch, added } = mergeShareBundle(receiver(), b, ids());
    expect(added.savings).toBe(2);
    const g = patch.goals![0];
    expect(g).toMatchObject({ title: 'Learn Dutch', category: 'Growth', isAchieved: false, importedFrom: 'Priya', reviews: [], habitLog: [] });
    expect(g.id).not.toBe('pg');
    expect(g.droppedAt).toBeUndefined();
    expect(g.currentValue).toBeUndefined();
    const sharedTodo = patch.todos!.find((t) => t.name === 'Pay tax')!;
    expect(sharedTodo.goalId).toBe(g.id);
    expect(g.steps).toEqual([
      { id: 's1', title: 'Pay tax', kind: 'task', todoId: sharedTodo.id, done: false },
      { id: 's2', title: 'Basics', kind: 'step', ym: '2031-06', done: false, todoId: undefined },
    ]);
  });

  it('keeps the receiver\'s own goals and drops links to goals that did not come along', () => {
    const mine = { ...receiver(), goals: [{ id: 'own', title: 'Own', area: 'fitness', isAchieved: false }] } as unknown as AppData;
    const b = parseShareBundle(JSON.parse(JSON.stringify(buildShareBundle(withGoals(), ['todos'], 'Priya', NOW))))!;
    const { patch } = mergeShareBundle(mine, b, ids());
    expect(patch.goals).toBeUndefined();
    expect(patch.todos!.find((t) => t.name === 'Pay tax')!.goalId).toBeUndefined();
    const full = parseShareBundle(JSON.parse(JSON.stringify(buildShareBundle(withGoals(), ['savings'], 'Priya', NOW))))!;
    expect(mergeShareBundle(mine, full, ids()).patch.goals!.map((g) => g.title)).toEqual(['Own', 'Learn Dutch']);
  });
});
