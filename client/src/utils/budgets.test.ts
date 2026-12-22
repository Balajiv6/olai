import { describe, expect, it } from 'vitest';
import { buildBudgetSummaries, calculateBudgetTotals } from './budgets';

describe('budgets utils', () => {
  it('builds per-category summaries from actual monthly spending', () => {
    const result = buildBudgetSummaries(
      [
        { id: '1', category: 'Rent', monthlyLimit: 1200 },
        { id: '2', category: 'Groceries', monthlyLimit: 400 },
      ],
      [
        { name: 'Rent', planned: 1200, actual: 1150, month: 'April 2026' },
        { name: 'Groceries', planned: 300, actual: 320, month: 'April 2026' },
        { name: 'Groceries', planned: 100, actual: 20, month: 'April 2026' },
        { name: 'Rent', planned: 1200, actual: 1100, month: 'March 2026' },
      ],
      'April 2026',
    );

    expect(result).toEqual([
      expect.objectContaining({ category: 'Rent', actualSpent: 1150, percentSpent: 96, thresholdReached: 80, tone: 'warning' }),
      expect.objectContaining({ category: 'Groceries', actualSpent: 340, percentSpent: 85, thresholdReached: 80, tone: 'warning' }),
    ]);
  });

  it('calculates aggregate totals for dashboard summary cards', () => {
    const totals = calculateBudgetTotals([
      { id: '1', category: 'Rent', monthlyLimit: 1200, actualSpent: 900, remainingAmount: 300, percentSpent: 75, tone: 'normal', thresholdReached: 0 },
      { id: '2', category: 'Groceries', monthlyLimit: 400, actualSpent: 420, remainingAmount: -20, percentSpent: 105, tone: 'danger', thresholdReached: 100 },
    ]);

    expect(totals).toEqual({
      totalBudget: 1600,
      totalActual: 1320,
      remainingAmount: 280,
      percentSpent: 83,
      trackedCount: 2,
    });
  });
});