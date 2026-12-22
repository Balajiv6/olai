import { describe, it, expect } from 'vitest';
import { clamp01, fillFraction, buildGanttRows, monthsBetween, ganttAxis, loanProgress } from './visuals';

describe('visuals utils', () => {
  it('clamps and handles NaN', () => {
    expect(clamp01(2)).toBe(1);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(NaN)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
  });
  it('fillFraction guards a zero target', () => {
    expect(fillFraction(50, 200)).toBe(0.25);
    expect(fillFraction(500, 200)).toBe(1);
    expect(fillFraction(10, 0)).toBe(0);
  });
  it('buildGanttRows skips goals without a plan and orders months', () => {
    const rows = buildGanttRows([
      { id: '1', title: 'A', targetAmount: 100, amountSavedSoFar: 50, monthlyPlan: [{ month: '2027-03-15T00:00:00.000Z', amount: 1 }, { month: '2027-01-15T00:00:00.000Z', amount: 1 }] },
      { id: '2', title: 'B', targetAmount: 100, amountSavedSoFar: 0 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ start: '2027-01', end: '2027-03', progress: 0.5 });
  });
  it('monthsBetween is inclusive', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
  it('ganttAxis widens to the minimum, includes today and caps the length', () => {
    const a = ganttAxis([{ id: '1', label: 'x', start: '2027-01', end: '2027-02', progress: 0 }], '2026-12', 6, 18);
    expect(a.months[0]).toBe('2026-12');
    expect(a.todayIndex).toBe(0);
    const empty = ganttAxis([], '2026-12', 6);
    expect(empty.months).toHaveLength(6);
    const long = ganttAxis([{ id: '1', label: 'x', start: '2026-12', end: '2032-12', progress: 0 }], '2026-12', 6, 18);
    expect(long.months).toHaveLength(18);
  });
  it('loanProgress reads repaid principal up to the given month', () => {
    const sched = [
      { month: 'Jan 2026', principalAmount: 1000, emiAmount: 100, principalPaidSoFar: 90 },
      { month: 'Feb 2026', principalAmount: 910, emiAmount: 100, principalPaidSoFar: 180 },
      { month: 'Mar 2026', principalAmount: 820, emiAmount: 100, principalPaidSoFar: 270 },
    ];
    const r = loanProgress(sched, new Date(2026, 1, 15));
    expect(r).toEqual({ paid: 180, remaining: 820, emi: 100, endLabel: 'Mar 2026' });
    expect(loanProgress(sched, new Date(2025, 5, 1))?.paid).toBe(0);
    expect(loanProgress(sched, new Date(2030, 0, 1))?.paid).toBe(270);
    expect(loanProgress([])).toBeNull();
  });
});
