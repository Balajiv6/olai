import { describe, it, expect } from 'vitest';
import type { ActualExpense, Expense } from '../types';
import { buildMonthRows, coveredState, monthKeyOf, setCovered, setGroupCovered, summarize, syncCovered, upsertActual, buildPlannedMap } from './expensesView';

const exp = (name: string, amount: number): Expense => ({ name, amounts: { default: amount }, source: 'salary' });
const DEC = 'December 2026';
const JAN = 'January 2027';

describe('setCovered', () => {
  it('ticking stores actual = plan and the flag; the row derives actual from the plan', () => {
    const next = setCovered([], 'Rent', DEC, true, 1000);
    expect(next).toEqual([{ name: 'Rent', planned: 1000, actual: 1000, month: DEC, coveredAsPlanned: true }]);
    const rows = buildMonthRows([exp('Rent', 1000)], [], next, DEC, 1);
    expect(rows[0]).toMatchObject({ actual: 1000, covered: true });
  });

  it('a later plan edit flows through the derived actual even before syncing', () => {
    const covered = setCovered([], 'Rent', DEC, true, 1000);
    const rows = buildMonthRows([exp('Rent', 1100)], [], covered, DEC, 1);
    expect(rows[0]).toMatchObject({ planned: 1100, actual: 1100, covered: true });
  });

  it('only the ticked month is covered (month rollover)', () => {
    const covered = setCovered([], 'Rent', DEC, true, 1000);
    const jan = buildMonthRows([exp('Rent', 1000)], [], covered, JAN, 1);
    expect(jan[0]).toMatchObject({ actual: null });
    expect(jan[0].covered).toBeUndefined();
    expect(monthKeyOf(new Date(2027, 0, 1))).toBe(JAN);
  });

  it('unticking returns the row to not entered', () => {
    const covered = setCovered([], 'Rent', DEC, true, 1000);
    const off = setCovered(covered, 'Rent', DEC, false, 1000);
    expect(off).toEqual([{ name: 'Rent', planned: 1000, actual: null, month: DEC }]);
    expect(buildMonthRows([exp('Rent', 1000)], [], off, DEC, 1)[0].actual).toBeNull();
  });

  it('unticking a manual (non-covered) entry leaves it alone', () => {
    const manual = upsertActual([], 'Rent', DEC, 950, 1000);
    expect(setCovered(manual, 'Rent', DEC, false, 1000)).toBe(manual);
  });

  it('a manual actual over a covered entry clears the flag (deviation)', () => {
    const covered = setCovered([], 'Rent', DEC, true, 1000);
    const dev = upsertActual(covered, 'Rent', DEC, 1200, 1000);
    expect(dev[0].coveredAsPlanned).toBeUndefined();
    expect(buildMonthRows([exp('Rent', 1000)], [], dev, DEC, 1)[0]).toMatchObject({ actual: 1200 });
  });

  it('ticking over an existing manual entry replaces it with the plan', () => {
    const manual = upsertActual([], 'Rent', DEC, 950, 1000);
    expect(setCovered(manual, 'Rent', DEC, true, 1000)[0]).toMatchObject({ actual: 1000, coveredAsPlanned: true });
  });
});

describe('syncCovered', () => {
  const actuals: ActualExpense[] = [
    { name: 'Rent', planned: 1000, actual: 1000, month: DEC, coveredAsPlanned: true },
    { name: 'Rent', planned: 1000, actual: 1000, month: JAN, coveredAsPlanned: true },
    { name: 'Food', planned: 300, actual: 280, month: DEC },
  ];
  it('moves covered entries in every month to the new plan and leaves manual ones', () => {
    const next = syncCovered(actuals, buildPlannedMap([exp('Rent', 1100), exp('Food', 400)], [], 1));
    expect(next[0]).toMatchObject({ planned: 1100, actual: 1100 });
    expect(next[1]).toMatchObject({ planned: 1100, actual: 1100 });
    expect(next[2]).toBe(actuals[2]);
  });
  it('keeps identity when nothing changed and zeroes a covered entry whose expense is gone', () => {
    const same = syncCovered(actuals, { Rent: 1000, Food: 300 });
    expect(same[0]).toBe(actuals[0]);
    expect(syncCovered(actuals, {})[0]).toMatchObject({ actual: 0 });
  });
});

describe('group tick', () => {
  const expenses = [exp('Rent', 1000), exp('Water', 40), exp('Gas', 60)];
  const rowsOf = (a: ActualExpense[]) => buildMonthRows(expenses, [], a, DEC, 1);

  it('covers all rows not entered, keeps a deviating actual, and reports indeterminate', () => {
    const start = upsertActual([], 'Gas', DEC, 80, 60);
    const next = setGroupCovered(start, rowsOf(start), DEC, true);
    const rows = rowsOf(next);
    expect(rows.map((r) => [r.name, r.actual, !!r.covered])).toEqual([['Rent', 1000, true], ['Water', 40, true], ['Gas', 80, false]]);
    expect(coveredState(rows)).toBe('some');
  });

  it('is all-ticked when every row is covered and unticking restores them all', () => {
    const on = setGroupCovered([], rowsOf([]), DEC, true);
    expect(coveredState(rowsOf(on))).toBe('all');
    expect(summarize(rowsOf(on))).toMatchObject({ actual: 1100, diff: 0 });
    const off = setGroupCovered(on, rowsOf(on), DEC, false);
    expect(coveredState(rowsOf(off))).toBe('none');
    expect(summarize(rowsOf(off)).hasActuals).toBe(false);
  });

  it('an entry equal to the plan becomes covered; none for an empty group', () => {
    const eq = upsertActual([], 'Rent', DEC, 1000, 1000);
    const next = setGroupCovered(eq, rowsOf(eq), DEC, true);
    expect(rowsOf(next)[0].covered).toBe(true);
    expect(coveredState([])).toBe('none');
  });
});
