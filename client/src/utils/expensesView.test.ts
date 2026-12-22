import { describe, it, expect } from 'vitest';
import type { ActualExpense, Expense, RegionExpense } from '../types';
import {
  getExpenseAmount, buildPlannedMap, removeExpenseActuals, buildMonthRows, filterRows, summarize,
  sortByOverspend, upsertActual,
  monthKeyOf, isoMonthOf, monthIndexOf, shiftMonth, monthWindow, buildMonthSeries, stripScale, barFractions, monthPlannedLabel,
} from './expensesView';

const r1: Expense[] = [
  { name: 'Rent', amounts: { default: 1000 }, source: 'salary' },
  { name: 'Food', amounts: { p1: 200 }, source: 'salary' },
  { name: 'Gym', amounts: {}, source: 'salary' },
];
const r2: RegionExpense[] = [{ name: 'Food', amount: 900, source: 'salary' }, { name: 'Temple', amount: 90, source: 'salary' }];
const actuals: ActualExpense[] = [
  { name: 'Rent', planned: 1000, actual: 1100, month: 'December 2026' },
  { name: 'Food', planned: 210, actual: 150, month: 'December 2026' },
  { name: 'Rent', planned: 1000, actual: 5, month: 'November 2026' },
];

describe('expensesView', () => {
  it('getExpenseAmount prefers default, then first period, then 0', () => {
    expect(getExpenseAmount(r1[0])).toBe(1000);
    expect(getExpenseAmount(r1[1])).toBe(200);
    expect(getExpenseAmount(r1[2])).toBe(0);
    expect(getExpenseAmount({ name: 'x', source: 'salary' } as unknown as Expense)).toBe(0);
  });

  it('buildPlannedMap ignores region 2 amounts when the rate is not positive (no Infinity/NaN)', () => {
    expect(buildPlannedMap(r1, r2, 0).Temple).toBe(0);
    expect(buildPlannedMap(r1, r2, -3).Temple).toBe(0);
  });

  it('removeExpenseActuals drops every month of one name only', () => {
    const acts = [
      { name: 'Rent', planned: 1, actual: 1, month: 'January 2030' },
      { name: 'Rent', planned: 1, actual: 2, month: 'February 2030' },
      { name: 'Food', planned: 1, actual: 3, month: 'January 2030' },
    ] as ActualExpense[];
    expect(removeExpenseActuals(acts, 'Rent').map((a) => a.name)).toEqual(['Food']);
  });

  it('buildPlannedMap converts region 2 using the rate and merges same names', () => {
    expect(buildPlannedMap(r1, r2, 90)).toEqual({ Rent: 1000, Food: 210, Gym: 0, Temple: 1 });
  });

  it('buildMonthRows uses the month key convention and flags regions', () => {
    const rows = buildMonthRows(r1, r2, actuals, 'December 2026', 90);
    const food = rows.find((r) => r.name === 'Food')!;
    expect(food).toMatchObject({ planned: 210, actual: 150, inRegion1: true, inRegion2: true });
    expect(rows.find((r) => r.name === 'Temple')).toMatchObject({ actual: null, inRegion1: false, inRegion2: true });
    expect(rows.find((r) => r.name === 'Rent')!.actual).toBe(1100);
  });

  it('filterRows filters by region', () => {
    const rows = buildMonthRows(r1, r2, actuals, 'December 2026', 90);
    expect(filterRows(rows, 'all')).toHaveLength(4);
    expect(filterRows(rows, 'region1').map((r) => r.name)).toEqual(['Rent', 'Food', 'Gym']);
    expect(filterRows(rows, 'region2').map((r) => r.name)).toEqual(['Food', 'Temple']);
  });

  it('summarize totals planned/actual and falls back to planned when nothing entered', () => {
    const rows = buildMonthRows(r1, r2, actuals, 'December 2026', 90);
    const s = summarize(rows);
    expect(s).toMatchObject({ planned: 1211, actual: 1250, hasActuals: true, diff: 39, effectiveSpent: 1250 });
    const none = summarize(buildMonthRows(r1, r2, [], 'December 2026', 90));
    expect(none).toMatchObject({ actual: 0, hasActuals: false, diff: null, effectiveSpent: 1211 });
  });

  it('sorts by overspend, biggest first', () => {
    const rows = buildMonthRows(r1, r2, actuals, 'December 2026', 90);
    expect(sortByOverspend(rows)[0].name).toBe('Rent');
    expect(sortByOverspend(rows).map((r) => r.name)).toEqual(['Rent', 'Food', 'Temple', 'Gym']);
  });

  it('upsertActual updates in place or appends without mutating', () => {
    const upd = upsertActual(actuals, 'Rent', 'December 2026', 7, 1000);
    expect(upd[0].actual).toBe(7);
    expect(actuals[0].actual).toBe(1100);
    const added = upsertActual(actuals, 'Gym', 'December 2026', 30, 12.345);
    expect(added).toHaveLength(4);
    expect(added[3]).toEqual({ name: 'Gym', planned: 12.35, actual: 30, month: 'December 2026' });
  });
});

describe('month navigation helpers', () => {
  const d = (y: number, m: number, day = 1) => new Date(y, m - 1, day);
  const isos = (ds: Date[]) => ds.map(isoMonthOf);

  it('monthKeyOf is the English "MMMM YYYY" actual-month key and isoMonthOf is the plan key', () => {
    expect(monthKeyOf(d(2026, 12, 20))).toBe('December 2026');
    expect(monthKeyOf(d(2027, 1, 3))).toBe('January 2027');
    expect(isoMonthOf(d(2026, 3, 9))).toBe('2026-03');
    expect(monthIndexOf(d(2027, 1)) - monthIndexOf(d(2026, 12))).toBe(1);
  });

  it('shiftMonth rolls over years in both directions and never skips a month at the 31st', () => {
    expect(isoMonthOf(shiftMonth(d(2026, 12, 31), 1))).toBe('2027-01');
    expect(isoMonthOf(shiftMonth(d(2027, 1, 31), -1))).toBe('2026-12');
    expect(isoMonthOf(shiftMonth(d(2026, 1, 31), 1))).toBe('2026-02');
    expect(isoMonthOf(shiftMonth(d(2026, 3, 31), -1))).toBe('2026-02');
    expect(shiftMonth(d(2026, 5, 17), 0).getDate()).toBe(1);
    expect(isoMonthOf(shiftMonth(d(2026, 6, 15), 14))).toBe('2027-08');
  });

  it('monthWindow ends at today\'s month when the selection is inside it', () => {
    const w = monthWindow(d(2026, 12, 20), d(2026, 12, 20));
    expect(w).toHaveLength(12);
    expect(isos(w)[0]).toBe('2026-01');
    expect(isos(w)[11]).toBe('2026-12');
    expect(isos(monthWindow(d(2026, 12, 20), d(2026, 5)))[11]).toBe('2026-12');
  });

  it('monthWindow rolls across the year boundary', () => {
    const w = isos(monthWindow(d(2027, 2, 10), d(2027, 2, 10)));
    expect(w[0]).toBe('2026-03');
    expect(w[11]).toBe('2027-02');
  });

  it('monthWindow re-anchors for a selection before the window', () => {
    const w = isos(monthWindow(d(2026, 12, 20), d(2025, 6)));
    expect(w).toContain('2025-06');
    expect(w[0]).toBe('2025-06');
    expect(w[11]).toBe('2026-05');
    const farBack = isos(monthWindow(d(2026, 12, 20), d(2026, 1)));
    expect(farBack[0]).toBe('2026-01');
  });

  it('monthWindow ends at a future selection (capped at maxAhead)', () => {
    expect(isos(monthWindow(d(2026, 12, 20), d(2027, 3)))[11]).toBe('2027-03');
    expect(isos(monthWindow(d(2026, 12, 20), d(2027, 12)))[11]).toBe('2027-12');
    expect(isos(monthWindow(d(2026, 12, 20), d(2030, 1)))[11]).toBe('2027-12');
  });

  it('monthWindow keeps the selection inside for any month within range', () => {
    const today = d(2026, 12, 20);
    for (let delta = -30; delta <= 12; delta += 1) {
      const sel = shiftMonth(today, delta);
      expect(isos(monthWindow(today, sel))).toContain(isoMonthOf(sel));
    }
  });

  describe('buildMonthSeries', () => {
    const today = d(2026, 12, 20);
    const months = [d(2026, 11), d(2026, 12), d(2027, 1)];
    const series = buildMonthSeries(r1, r2, actuals, months, 90, today);

    it('uses actuals when entered and the plan otherwise (diff is null, spent equals planned)', () => {
      const [nov, dec, jan] = series;
      expect(dec).toMatchObject({ key: 'December 2026', iso: '2026-12', hasActuals: true, actual: 1250, spent: 1250, planned: 1211 });
      expect(dec.diff).toBeCloseTo(39);
      expect(nov).toMatchObject({ key: 'November 2026', hasActuals: true, actual: 5, spent: 5 });
      expect(jan).toMatchObject({ hasActuals: false, actual: null, diff: null, spent: 1211, planned: 1211 });
    });

    it('flags future months relative to today only', () => {
      expect(series.map((p) => p.isFuture)).toEqual([false, false, true]);
    });

    it('does not divide by a non-positive rate', () => {
      const s = buildMonthSeries(r1, r2, [], [d(2026, 12)], 0, today);
      expect(Number.isFinite(s[0].planned)).toBe(true);
      expect(s[0].planned).toBe(1200);
    });
  });

  describe('stripScale and barFractions', () => {
    const today = d(2026, 12, 20);
    const pts = buildMonthSeries(r1, r2, actuals, [d(2026, 11), d(2026, 12)], 90, today);

    it('scale is the max of income, spent and planned, and never 0', () => {
      expect(stripScale(pts, 5000)).toBe(5000);
      expect(stripScale(pts, 0)).toBe(1250);
      expect(stripScale([], 0)).toBe(1);
      expect(stripScale(buildMonthSeries([], [], [], [d(2026, 12)], 90, today), 0)).toBe(1);
    });

    it('barFractions are clamped to 0..1', () => {
      expect(barFractions(pts[1], 2500)).toEqual({ spent: 0.5, planned: 1211 / 2500 });
      expect(barFractions(pts[1], 100)).toEqual({ spent: 1, planned: 1 });
      expect(barFractions(pts[1], 0)).toEqual({ spent: 0, planned: 0 });
    });
  });

  it('monthPlannedLabel distinguishes actual, planned only and future', () => {
    const base = { key: '', iso: '', date: d(2026, 1), planned: 1, actual: null, spent: 1, diff: null };
    expect(monthPlannedLabel({ ...base, hasActuals: true, isFuture: false })).toBe('actual');
    expect(monthPlannedLabel({ ...base, hasActuals: false, isFuture: false })).toBe('plannedOnly');
    expect(monthPlannedLabel({ ...base, hasActuals: false, isFuture: true })).toBe('future');
  });
});
