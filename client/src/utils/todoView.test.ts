import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import type { TodoItem } from '../types';
import {
  nextDays, appointmentsOnDay, BOARD_COLUMNS, columnOf, statusForColumn, stepColumn, nextForRing,
  moveTodo, toggleBlocked, isArchived, activeTodos, archivedOf, archiveItems, restoreItems, removeItems, withStatus, autoArchiveIds, archiveGroups, NO_FILTERS, activeFilterCount, boardColumns, sortForColumn, dueState, type TaskStatus,
} from './todoView';

const todo = (over: Partial<TodoItem>): TodoItem => ({ id: 'x', name: 'n', priority: 'low', status: 'yet to start', isAppointment: false, ...over });

describe('todoView', () => {
  it('builds consecutive day strings and filters appointments on a day', () => {
    expect(nextDays(3, dayjs('2026-12-30'))).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    const appts = [todo({ id: 'a', appointmentDate: '2026-05-01' }), todo({ id: 'b', appointmentDate: '2026-05-02' }), todo({ id: 'c' })];
    expect(appointmentsOnDay(appts, '2026-05-02').map((x) => x.id)).toEqual(['b']);
  });
});

describe('planner board helpers', () => {
  const today = new Date('2026-12-20T10:00:00');
  const STATUSES: TaskStatus[] = ['yet to start', 'in progress', 'blocked', 'done'];

  it('maps every stored status to exactly one lane', () => {
    expect(STATUSES.map(columnOf)).toEqual(['planned', 'progress', 'progress', 'done']);
    expect([...BOARD_COLUMNS]).toEqual(['planned', 'progress', 'done']);
  });

  it('chooses the stored status for a lane and keeps blocked inside the progress lane', () => {
    expect(statusForColumn('planned', 'blocked')).toBe('yet to start');
    expect(statusForColumn('progress')).toBe('in progress');
    expect(statusForColumn('progress', 'blocked')).toBe('blocked');
    expect(statusForColumn('progress', 'done')).toBe('in progress');
    expect(statusForColumn('done', 'blocked')).toBe('done');
  });

  it('steps one lane and stops at the ends, while the ring wraps', () => {
    expect(stepColumn('planned', 1)).toBe('progress');
    expect(stepColumn('planned', -1)).toBeNull();
    expect(stepColumn('done', 1)).toBeNull();
    expect(stepColumn('done', -1)).toBe('progress');
    expect(['planned', 'progress', 'done'].map((c) => nextForRing(c as 'planned'))).toEqual(['progress', 'done', 'planned']);
  });

  it('moves a todo immutably and round trips', () => {
    const list = [todo({ id: 'a' }), todo({ id: 'b', status: 'blocked' })];
    const moved = moveTodo(list, 'a', 'done');
    expect(moved[0].status).toBe('done');
    expect(list[0].status).toBe('yet to start');
    expect(moveTodo(moved, 'a', 'planned')[0].status).toBe('yet to start');
  });

  it('returns the same array when nothing changes or the id is unknown', () => {
    const list = [todo({ id: 'a', status: 'blocked' })];
    expect(moveTodo(list, 'a', 'progress')).toBe(list);
    expect(moveTodo(list, 'zzz', 'done')).toBe(list);
  });

  it('a blocked card moved out and back is no longer blocked, undo restores the stored status', () => {
    const list = [todo({ id: 'a', status: 'blocked' })];
    const there = moveTodo(list, 'a', 'done');
    expect(there[0].status).toBe('done');
    expect(moveTodo(there, 'a', 'progress')[0].status).toBe('in progress');
  });

  it('toggles blocked from planned and in progress, unblocks to in progress, ignores done', () => {
    expect(toggleBlocked([todo({ id: 'a' })], 'a')[0].status).toBe('blocked');
    expect(toggleBlocked([todo({ id: 'a', status: 'in progress' })], 'a')[0].status).toBe('blocked');
    expect(toggleBlocked([todo({ id: 'a', status: 'blocked' })], 'a')[0].status).toBe('in progress');
    const done = [todo({ id: 'a', status: 'done' })];
    expect(toggleBlocked(done, 'a')).toBe(done);
    expect(toggleBlocked(done, 'missing')).toBe(done);
  });

  it('sorts tasks: blocked first, then priority, due date, name', () => {
    const sorted = sortForColumn([
      todo({ id: 'low', priority: 'low', name: 'a' }),
      todo({ id: 'highLate', priority: 'high', dueDate: '2026-12-30', name: 'b' }),
      todo({ id: 'highSoon', priority: 'high', dueDate: '2026-12-21', name: 'c' }),
      todo({ id: 'highNone', priority: 'high', name: 'a' }),
      todo({ id: 'blk', priority: 'low', status: 'blocked', name: 'z' }),
    ], 'task');
    expect(sorted.map((x) => x.id)).toEqual(['blk', 'highSoon', 'highLate', 'highNone', 'low']);
  });

  it('sorts appointments by date then time with undated last and blocked first', () => {
    const sorted = sortForColumn([
      todo({ id: 'none', isAppointment: true }),
      todo({ id: 'late', isAppointment: true, appointmentDate: '2026-12-22', appointmentTime: '08:00' }),
      todo({ id: 'earlyPm', isAppointment: true, appointmentDate: '2026-12-21', appointmentTime: '15:00' }),
      todo({ id: 'earlyAm', isAppointment: true, appointmentDate: '2026-12-21', appointmentTime: '09:00' }),
      todo({ id: 'earlyNoTime', isAppointment: true, appointmentDate: '2026-12-21' }),
      todo({ id: 'blk', isAppointment: true, status: 'blocked', appointmentDate: '2027-01-01' }),
    ], 'appointment');
    expect(sorted.map((x) => x.id)).toEqual(['blk', 'earlyAm', 'earlyPm', 'earlyNoTime', 'late', 'none']);
  });

  const mixed = [
    todo({ id: 't1', priority: 'high', category: 'Home' }),
    todo({ id: 't2', status: 'blocked', category: 'Work' }),
    todo({ id: 't3', status: 'in progress' }),
    todo({ id: 't4', status: 'done', priority: 'high' }),
    todo({ id: 'a1', isAppointment: true, appointmentDate: '2026-12-21T09:00:00', appointmentTime: '09:00' }),
    todo({ id: 'a2', isAppointment: true, status: 'done', appointmentDate: '2026-12-22' }),
  ];

  it('splits one kind into lanes', () => {
    const c = boardColumns(mixed, 'task', NO_FILTERS, today);
    expect(c.planned.map((x) => x.id)).toEqual(['t1']);
    expect(c.progress.map((x) => x.id)).toEqual(['t2', 't3']);
    expect(c.done.map((x) => x.id)).toEqual(['t4']);
    expect(boardColumns(mixed, 'appointment', NO_FILTERS, today).done.map((x) => x.id)).toEqual(['a2']);
  });

  it('filters by priority, category, blocked only and day', () => {
    expect(boardColumns(mixed, 'task', { ...NO_FILTERS, priority: 'high' }, today).planned.map((x) => x.id)).toEqual(['t1']);
    expect(boardColumns(mixed, 'task', { ...NO_FILTERS, priority: 'high' }, today).progress).toEqual([]);
    expect(boardColumns(mixed, 'task', { ...NO_FILTERS, category: 'Work' }, today).progress.map((x) => x.id)).toEqual(['t2']);
    expect(boardColumns(mixed, 'task', { ...NO_FILTERS, category: 'General' }, today).progress.map((x) => x.id)).toEqual(['t3']);
    expect(boardColumns(mixed, 'task', { ...NO_FILTERS, blockedOnly: true }, today).progress.map((x) => x.id)).toEqual(['t2']);
    const day = boardColumns(mixed, 'appointment', { ...NO_FILTERS, day: '2026-12-21' }, today);
    expect([...day.planned, ...day.progress, ...day.done].map((x) => x.id)).toEqual(['a1']);
  });

  it('counts active filters', () => {
    expect(activeFilterCount(NO_FILTERS)).toBe(0);
    expect(activeFilterCount({ priority: 'low', category: 'x', blockedOnly: true, day: '2026-12-21' })).toBe(4);
  });

  it('classifies the due state around midnight', () => {
    const late = new Date('2026-12-20T23:59:00');
    const early = new Date('2026-12-21T00:01:00');
    const t = todo({ dueDate: '2026-12-21' });
    expect(dueState(t, late)).toBe('tomorrow');
    expect(dueState(t, early)).toBe('today');
    expect(dueState(todo({ dueDate: '2026-12-20' }), early)).toBe('overdue');
    expect(dueState(todo({ dueDate: '2026-12-26' }), today)).toBe('week');
    expect(dueState(todo({ dueDate: '2027-02-01' }), today)).toBe('later');
  });

  it('has no due state for undated or done items and reads appointmentDate for appointments', () => {
    expect(dueState(todo({}), today)).toBe('none');
    expect(dueState(todo({ dueDate: '2026-12-01', status: 'done' }), today)).toBe('none');
    expect(dueState(todo({ isAppointment: true, appointmentDate: '2026-12-19T09:00:00', dueDate: '2030-01-01' }), today)).toBe('overdue');
    expect(dueState(todo({ isAppointment: true }), today)).toBe('none');
  });
});

describe('archive helpers (design spec 20.A.2)', () => {
  const NOW = new Date('2026-12-20T10:00:00.000Z');
  const done = (over: Partial<TodoItem>) => todo({ status: 'done', ...over });

  it('isArchived needs both archivedAt and a done status', () => {
    expect(isArchived(done({ archivedAt: '2026-12-01T00:00:00Z' }))).toBe(true);
    expect(isArchived(done({}))).toBe(false);
    expect(isArchived(todo({ archivedAt: '2026-12-01T00:00:00Z' }))).toBe(false); // a stray flag never hides an open task
  });

  it('activeTodos drops archived items only', () => {
    const list = [todo({ id: 'a' }), done({ id: 'b' }), done({ id: 'c', archivedAt: '2026-12-01T00:00:00Z' }), todo({ id: 'd', archivedAt: '2026-12-01T00:00:00Z' })];
    expect(activeTodos(list).map((x) => x.id)).toEqual(['a', 'b', 'd']);
  });

  it('archivedOf returns one kind, newest archive first', () => {
    const list = [
      done({ id: 'old', archivedAt: '2026-10-01T00:00:00Z' }),
      done({ id: 'new', archivedAt: '2026-12-01T00:00:00Z' }),
      done({ id: 'appt', isAppointment: true, archivedAt: '2026-11-01T00:00:00Z' }),
      done({ id: 'plain' }),
    ];
    expect(archivedOf(list, 'task').map((x) => x.id)).toEqual(['new', 'old']);
    expect(archivedOf(list, 'appointment').map((x) => x.id)).toEqual(['appt']);
  });

  it('archiveItems stamps done items only and returns the same array when nothing changes', () => {
    const list = [done({ id: 'a' }), todo({ id: 'b' }), done({ id: 'c', archivedAt: '2026-01-01T00:00:00Z' })];
    const next = archiveItems(list, ['a', 'b', 'c', 'zzz'], NOW);
    expect(next).not.toBe(list);
    expect(next[0].archivedAt).toBe(NOW.toISOString());
    expect(next[1].archivedAt).toBeUndefined(); // not done: cannot be archived
    expect(next[2].archivedAt).toBe('2026-01-01T00:00:00Z'); // keeps its original stamp
    expect(list[0].archivedAt).toBeUndefined(); // immutable
    expect(archiveItems(list, ['b'], NOW)).toBe(list);
    expect(archiveItems(list, [], NOW)).toBe(list);
  });

  it('restoreItems clears archivedAt, keeps the status and is a no-op for unarchived ids', () => {
    const list = [done({ id: 'a', archivedAt: '2026-01-01T00:00:00Z', completedAt: '2025-12-31T00:00:00Z' }), done({ id: 'b' })];
    const next = restoreItems(list, ['a', 'b'], NOW);
    expect(next[0]).not.toHaveProperty('archivedAt');
    expect(next[0].status).toBe('done');
    expect(next[0].completedAt).toBe(NOW.toISOString()); // fresh grace period
    expect(restoreItems(list, ['b'], NOW)).toBe(list);
  });

  it('restore then sweep returns no ids', () => {
    const day = 86_400_000;
    const old = new Date(NOW.getTime() - 90 * day).toISOString();
    const list = [done({ id: 'a', completedAt: old, archivedAt: old })];
    expect(restoreItems(list, ['a'], NOW)).toHaveLength(1);
    expect(autoArchiveIds(restoreItems(list, ['a'], NOW), NOW, 30)).toEqual([]);
  });

  it('removeItems deletes by id and keeps the array when nothing matches', () => {
    const list = [todo({ id: 'a' }), todo({ id: 'b' })];
    expect(removeItems(list, ['a']).map((x) => x.id)).toEqual(['b']);
    expect(removeItems(list, ['nope'])).toBe(list);
  });

  it('withStatus round trip: entering done stamps completedAt, leaving clears both stamps', () => {
    const open = todo({ id: 'a' });
    const finished = withStatus(open, 'done', NOW);
    expect(finished.status).toBe('done');
    expect(finished.completedAt).toBe(NOW.toISOString());
    const again = withStatus({ ...finished, archivedAt: '2026-12-21T00:00:00Z' }, 'done', new Date('2027-01-01T00:00:00Z'));
    expect(again.completedAt).toBe(NOW.toISOString()); // an existing stamp is kept
    const reopened = withStatus({ ...finished, archivedAt: '2026-12-21T00:00:00Z' }, 'in progress', NOW);
    expect(reopened.status).toBe('in progress');
    expect(reopened).not.toHaveProperty('completedAt');
    expect(reopened).not.toHaveProperty('archivedAt');
  });

  it('moveTodo stamps completedAt when given `now` and clears it on the way out', () => {
    const list = [todo({ id: 'a' })];
    const doneList = moveTodo(list, 'a', 'done', NOW);
    expect(doneList[0].completedAt).toBe(NOW.toISOString());
    const back = moveTodo(doneList, 'a', 'planned', NOW);
    expect(back[0].status).toBe('yet to start');
    expect(back[0]).not.toHaveProperty('completedAt');
    expect(moveTodo(list, 'a', 'done')[0]).not.toHaveProperty('completedAt'); // without `now` the old behaviour
  });

  it('autoArchiveIds sweeps old completed items and never legacy ones without completedAt', () => {
    const day = 86_400_000;
    const stamp = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * day).toISOString();
    const list = [
      done({ id: 'old', completedAt: stamp(40) }),
      done({ id: 'edge', completedAt: stamp(30) }),
      done({ id: 'fresh', completedAt: stamp(5) }),
      done({ id: 'legacy' }),
      done({ id: 'already', completedAt: stamp(90), archivedAt: stamp(1) }),
      todo({ id: 'open', completedAt: stamp(90) }),
    ];
    expect(autoArchiveIds(list, NOW, 30)).toEqual(['old', 'edge']);
    expect(autoArchiveIds(list, NOW, 0)).toEqual([]);
    expect(autoArchiveIds(list, NOW, -3)).toEqual([]);
  });

  it('archiveGroups groups by archive month, newest first, with locale month names', () => {
    const items = [
      done({ id: 'a', archivedAt: '2026-12-05T12:00:00' }),
      done({ id: 'b', archivedAt: '2026-11-20T12:00:00' }),
      done({ id: 'c', archivedAt: '2026-12-18T12:00:00' }),
    ];
    const en = archiveGroups(items, 'en');
    expect(en.map((g) => g.key)).toEqual(['2026-12', '2026-11']);
    expect(en[0].items.map((x) => x.id)).toEqual(['a', 'c']);
    expect(en[0].label).toBe(new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(2026, 11, 1)));
    const fr = archiveGroups(items, 'fr');
    expect(fr[0].label).toBe(new Intl.DateTimeFormat('fr', { month: 'long', year: 'numeric' }).format(new Date(2026, 11, 1)));
    expect(fr[0].label).not.toBe(en[0].label);
  });

  it('boardColumns leaves archived items out of every lane', () => {
    const list = [done({ id: 'a' }), done({ id: 'b', archivedAt: '2026-12-01T00:00:00Z' }), todo({ id: 'c' })];
    const cols = boardColumns(list, 'task', NO_FILTERS, NOW);
    expect(cols.done.map((x) => x.id)).toEqual(['a']);
    expect(cols.planned.map((x) => x.id)).toEqual(['c']);
  });
});
