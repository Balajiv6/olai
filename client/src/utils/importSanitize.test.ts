import { describe, it, expect } from 'vitest';
import { sanitizeBackup, stripUnsafeKeys, isMonthValue, MAX_IMPORT_BYTES } from './importSanitize';
import { parseShareBundle, mergeShareBundle, SHARE_KIND, SHARE_VERSION } from './shareBundle';
import { goalMonthCells } from './savingsPlan';
import type { AppData, SavingsGoal } from '../types';

const hostileGoal = {
  id: { x: 1 }, title: { evil: true }, targetAmount: 'abc', priority: 'NaN', currency: ['EUR'],
  monthlyPlan: [{ month: 'garbage', amount: 5 }, { month: '2026-13-01', amount: 5 }, { month: '2026-05-01T00:00:00.000Z', amount: Infinity }, { month: '2026-06-01T00:00:00.000Z', amount: 40 }],
  actualPlan: 'x', steps: 'x', checkpoints: [{ ym: 'bad', value: 1 }, { ym: '2027-02', value: 3 }],
  habitLog: ['2026-01-01', { a: 1 }, 'nope'], importedFrom: 'attacker', unknownField: 'drop me',
};

describe('isMonthValue', () => {
  it('accepts real months and ISO dates, rejects the rest', () => {
    expect(isMonthValue('2026-12')).toBe(true);
    expect(isMonthValue('2026-12-01T00:00:00.000Z')).toBe(true);
    expect(isMonthValue('garbage')).toBe(false);
    expect(isMonthValue('2026-13-01')).toBe(false);
    expect(isMonthValue(5)).toBe(false);
  });
});

describe('stripUnsafeKeys', () => {
  it('drops prototype-polluting keys at any depth', () => {
    const v = JSON.parse('{"a":{"__proto__":{"x":1},"constructor":2,"ok":3}}');
    expect(stripUnsafeKeys(v)).toEqual({ a: { ok: 3 } });
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('sanitizeBackup', () => {
  it('rejects non-objects and files with nothing usable', () => {
    expect(sanitizeBackup(null)).toBeNull();
    expect(sanitizeBackup([1])).toBeNull();
    expect(sanitizeBackup({ evil: 1 })).toBeNull();
  });

  it('drops unknown keys and wrong top-level types, and reports counts', () => {
    const r = sanitizeBackup({ notes: 'x', todos: [{ name: 'a' }, 5, null], evil: {}, activePeriodId: 5, totalIncome: 10, settings: [] })!;
    expect(r.dropped.sort()).toEqual(['activePeriodId', 'evil', 'notes', 'settings']);
    expect(r.data.totalIncome).toBe(10);
    expect(r.counts.todos).toBe(1);
  });

  it('cleans a hostile savings goal: no objects in text fields, only valid months and finite amounts', () => {
    const r = sanitizeBackup({ savingsGoals: [hostileGoal, 'x'] })!;
    const g = r.data.savingsGoals![0];
    expect(r.data.savingsGoals).toHaveLength(1);
    expect(g.id).toBe('');
    expect(g.title).toBe('');
    expect(g.targetAmount).toBe(0);
    expect(g.currency).toBe('');
    expect(g.monthlyPlan).toEqual([{ month: '2026-06-01T00:00:00.000Z', amount: 40 }]);
    expect(g.actualPlan).toEqual([]);
    expect(g.steps).toEqual([]);
    expect(g.checkpoints).toEqual([{ ym: '2027-02', value: 3 }]);
    expect(g.habitLog).toEqual(['2026-01-01']);
    expect((g as unknown as Record<string, unknown>).unknownField).toBeUndefined();
    expect(() => goalMonthCells(g, new Date(2026, 5, 1))).not.toThrow();
  });

  it('keeps well-formed data and whitelists canSave months', () => {
    const r = sanitizeBackup({ canSave: { '2026-05': 100, junk: 5, '2026-06': 'x' }, income: [{ name: 'A', salary: 1, benefits: [] }] })!;
    expect(r.data.canSave).toEqual({ '2026-05': 100 });
    expect(r.data.income).toEqual([{ name: 'A', salary: 1, benefits: [] }]);
  });

  it('exposes a sane file size limit', () => {
    expect(MAX_IMPORT_BYTES).toBe(20 * 1024 * 1024);
  });
});

describe('hostile family share', () => {
  const bundle = (items: Record<string, unknown>, from: unknown = 'Sam') => ({ kind: SHARE_KIND, v: SHARE_VERSION, from, createdAt: 'x', items });

  it('sanitizes shared goals, to-dos, notes and household expenses', () => {
    const b = parseShareBundle(bundle({
      savings: [hostileGoal, { ...hostileGoal, title: 'Car', targetAmount: 5 }],
      todos: [{ name: 'T', priority: { x: 1 }, status: 'weird', importedFrom: 'attacker', notificationIds: 'x' }],
      notes: [{ title: 'N', content: { a: 1 }, importedFrom: 'attacker' }],
      household: { periods: [{ id: 'p1', name: { a: 1 } }], expenses: [{ name: 'Rent', amounts: { p1: 'x', p2: 5 }, source: 'weird' }] },
    }))!;
    const g = b.items.savings![0];
    expect(g.monthlyPlan).toHaveLength(1);
    expect(g.steps).toEqual([]);
    expect(g.importedFrom).toBeUndefined();
    expect(b.items.todos![0]).toMatchObject({ priority: 'medium', status: 'yet to start' });
    expect(b.items.todos![0].importedFrom).toBeUndefined();
    expect(b.items.notes![0].content).toBe('');
    expect(b.items.household!.periods[0].name).toBe('');
    expect(b.items.household!.expenses[0]).toEqual({ name: 'Rent', amounts: { p2: 5 }, source: 'salary' });
  });

  it('caps the sender name and never keeps an incoming importedFrom when the sender is unnamed', () => {
    const long = 'x'.repeat(500);
    expect(parseShareBundle(bundle({}, long))!.from).toHaveLength(60);
    const b = parseShareBundle(bundle({ notes: [{ title: 'N', importedFrom: 'attacker' }], events: [{ title: 'E', date: '2026-05-01', importedFrom: 'attacker' }] }, ''))!;
    const { patch } = mergeShareBundle({ notes: [], events: [] } as unknown as AppData, b);
    expect(patch.notes![0].importedFrom).toBeUndefined();
    expect(patch.events![0].importedFrom).toBeUndefined();
  });

  it('merge of a goal with garbage plan data survives and renders cells', () => {
    const b = parseShareBundle(bundle({ savings: [{ title: 'Car', targetAmount: 10, monthlyPlan: [{ month: 'garbage' }], steps: 'x' }] }))!;
    const { patch } = mergeShareBundle({ savingsGoals: [] } as unknown as AppData, b);
    const g = patch.savingsGoals![0] as SavingsGoal;
    expect(g.monthlyPlan).toEqual([]);
    expect(goalMonthCells(g, new Date(2026, 5, 1))).toEqual([]);
  });
});
