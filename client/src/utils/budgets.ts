import type { ActualExpense, BudgetLimit } from '../types';

export interface BudgetSummary {
  id: string;
  category: string;
  monthlyLimit: number;
  actualSpent: number;
  remainingAmount: number;
  percentSpent: number;
  tone: 'normal' | 'warning' | 'danger';
  thresholdReached: 0 | 80 | 100;
}

export interface BudgetTotals {
  totalBudget: number;
  totalActual: number;
  remainingAmount: number;
  percentSpent: number;
  trackedCount: number;
}

export function buildBudgetSummaries(
  budgetLimits: BudgetLimit[],
  actualExpenses: ActualExpense[],
  month: string,
): BudgetSummary[] {
  const spendByCategory = actualExpenses.reduce<Record<string, number>>((acc, expense) => {
    if (expense.month !== month || expense.actual === null) {
      return acc;
    }

    acc[expense.name] = (acc[expense.name] || 0) + expense.actual;
    return acc;
  }, {});

  return budgetLimits
    .map((budget) => {
      const actualSpent = Math.round(((spendByCategory[budget.category] || 0) + Number.EPSILON) * 100) / 100;
      const remainingAmount = Math.round(((budget.monthlyLimit - actualSpent) + Number.EPSILON) * 100) / 100;
      const percentSpent = budget.monthlyLimit > 0
        ? Math.round((actualSpent / budget.monthlyLimit) * 100)
        : 0;

      let tone: BudgetSummary['tone'] = 'normal';
      let thresholdReached: BudgetSummary['thresholdReached'] = 0;

      if (percentSpent >= 100) {
        tone = 'danger';
        thresholdReached = 100;
      } else if (percentSpent >= 80) {
        tone = 'warning';
        thresholdReached = 80;
      }

      return {
        id: budget.id,
        category: budget.category,
        monthlyLimit: budget.monthlyLimit,
        actualSpent,
        remainingAmount,
        percentSpent,
        tone,
        thresholdReached,
      };
    })
    .sort((left, right) => right.percentSpent - left.percentSpent || left.category.localeCompare(right.category));
}

export function calculateBudgetTotals(summaries: BudgetSummary[]): BudgetTotals {
  const totalBudget = summaries.reduce((sum, item) => sum + item.monthlyLimit, 0);
  const totalActual = summaries.reduce((sum, item) => sum + item.actualSpent, 0);
  const remainingAmount = Math.round(((totalBudget - totalActual) + Number.EPSILON) * 100) / 100;
  const percentSpent = totalBudget > 0 ? Math.round((totalActual / totalBudget) * 100) : 0;

  return {
    totalBudget,
    totalActual,
    remainingAmount,
    percentSpent,
    trackedCount: summaries.length,
  };
}
