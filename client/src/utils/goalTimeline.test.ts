import { describe, it, expect } from 'vitest';
import type { Goal, SavingsGoal } from '../types';
import { goalTimelineBars, layoutTimeline } from './goalTimeline';

const TODAY = new Date(2031, 4, 15);
const ctx = { todos: [] };
const personal = (over: Partial<Goal> = {}): Goal => ({ id: 'p', title: 'P', area: 'personal', isAchieved: false, ...over });
const saving = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 's', title: 'House', targetAmount: 1000, priority: 1, isAchieved: false, remainingAmount: 1000, amountSavedSoFar: 250, currency: 'EUR', monthlyPlan: [], actualPlan: [], ...over,
});

describe('timeline bars', () => {
  it('runs from the start date to the target date with progress, area and horizon', () => {
    const [b] = goalTimelineBars([personal({ startDate: '2031-02-01', targetDate: '2033-06-30', horizon: 'long-term', steps: [{ id: 'a', title: 'A', kind: 'step', ym: '2031-02', done: true }, { id: 'b', title: 'B', kind: 'step', ym: '2031-08' }] })], TODAY, ctx);
    expect(b).toMatchObject({ id: 'p', startYm: '2031-02', endYm: '2033-06', dated: true, longTerm: true, area: 'personal', progress: 0.5 });
  });
  it('finance bars use the planned months and saved fraction', () => {
    const [b] = goalTimelineBars([saving({ monthlyPlan: [{ month: '2031-09-01T00:00:00.000Z', amount: 1 }, { month: '2031-06-01T00:00:00.000Z', amount: 1 }] })], TODAY, ctx);
    expect(b).toMatchObject({ startYm: '2031-06', endYm: '2031-09', area: 'finance', progress: 0.25 });
    expect(b.markers.map((m) => [m.ym, m.kind])).toEqual([['2031-06', 'step'], ['2031-09', 'step']]);
  });
  it('markers: checkpoints, dated steps, target steps with done state, sorted', () => {
    const [b] = goalTimelineBars([personal({
      startDate: '2031-01-01', targetDate: '2033-01-01', checkpoints: [{ ym: '2032-01', value: 5 }],
      steps: [{ id: 'a', title: 'T', kind: 'target', date: '2031-03-09', value: 1, done: true }, { id: 'b', title: 'undated', kind: 'step' }],
    })], TODAY, ctx);
    expect(b.markers.map((m) => [m.ym, m.kind, m.done])).toEqual([['2031-03', 'target', true], ['2032-01', 'checkpoint', false]]);
  });
  it('a goal with no dates is a one-month bar at the current month, and dropped goals are left out', () => {
    const bars = goalTimelineBars([personal(), personal({ id: 'x', droppedAt: '2031-01-01T00:00:00Z' })], TODAY, ctx);
    expect(bars).toHaveLength(1);
    expect(bars[0]).toMatchObject({ startYm: '2031-05', endYm: '2031-05', dated: false });
  });
  it('swaps a reversed range', () => {
    const [b] = goalTimelineBars([personal({ startDate: '2031-09-01', targetDate: '2031-03-01' })], TODAY, ctx);
    expect([b.startYm, b.endYm]).toEqual(['2031-03', '2031-09']);
  });
});

describe('timeline layout', () => {
  it('shows the whole current year and focuses on its January when nothing else is there', () => {
    const l = layoutTimeline([], TODAY);
    expect(l.months[0]).toBe('2031-01');
    expect(l.months[l.months.length - 1]).toBe('2031-12');
    expect(l.months).toHaveLength(12);
    expect(l.todayIndex).toBe(4);
    expect(l.focusIndex).toBe(0);
    expect(l.years).toEqual([{ index: 0, year: 2031 }]);
  });
  it('extends to the right for long-term goals and to the left for earlier ones', () => {
    const bars = goalTimelineBars([personal({ id: 'a', startDate: '2030-10-01', targetDate: '2033-04-01' })], TODAY, ctx);
    const l = layoutTimeline(bars, TODAY);
    expect(l.months[0]).toBe('2030-01');
    expect(l.months[l.months.length - 1]).toBe('2033-12');
    expect(l.years.map((y) => y.year)).toEqual([2030, 2031, 2032, 2033]);
    expect(l.focusIndex).toBe(12);
    expect(l.todayIndex).toBe(16);
    expect(l.rows[0]).toMatchObject({ from: 9, to: 39 });
  });
  it('places markers in columns and drops those outside the axis', () => {
    const bars = goalTimelineBars([personal({ startDate: '2031-01-01', targetDate: '2031-12-01', steps: [{ id: 'a', title: 'A', kind: 'step', ym: '2031-03' }, { id: 'b', title: 'B', kind: 'step', ym: '2040-03' }] })], TODAY, ctx);
    const l = layoutTimeline(bars, TODAY);
    expect(l.rows[0].markerCols.map((m) => m.col)).toEqual([2]);
  });
  it('caps a huge axis at 120 months', () => {
    const bars = goalTimelineBars([personal({ startDate: '2031-01-01', targetDate: '2090-01-01' })], TODAY, ctx);
    const l = layoutTimeline(bars, TODAY);
    expect(l.months).toHaveLength(120);
    expect(l.rows[0].to).toBe(119);
  });
});
