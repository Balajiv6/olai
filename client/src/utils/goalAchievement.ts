import dayjs from 'dayjs';

export interface GoalPlanEntry { month: string; amount: number }
export interface GoalPlanInput {
  targetAmount: number;
  amountSavedSoFar: number;
  monthlyPlan?: GoalPlanEntry[];
  actualPlan?: GoalPlanEntry[];
}
export interface GoalProjection {
  /** Month (as stored in the plan) in which the target is reached, or null. */
  achievementMonth: string | null;
  achievementAmount: number;
  /** Total still expected from the plan (planned minus what is already recorded as actual). */
  plannedRemaining: number;
  /** How much the plan falls short of the target (0 when it covers it). */
  shortfall: number;
  hasPlan: boolean;
}

const ym = (iso: string) => dayjs(iso).format('YYYY-MM');

/**
 * Projects when a goal reaches its target.
 * `amountSavedSoFar` already contains recorded actuals, so for a month with an actual the plan only
 * contributes what is still missing (planned - actual), never zero and never double counted.
 */
export function projectGoal(goal: GoalPlanInput): GoalProjection {
  const plan = [...(goal.monthlyPlan || [])].sort((a, b) => a.month.localeCompare(b.month));
  const actualByMonth = new Map<string, number>();
  (goal.actualPlan || []).forEach((a) => actualByMonth.set(ym(a.month), (actualByMonth.get(ym(a.month)) || 0) + a.amount));

  let cumulative = goal.amountSavedSoFar;
  let plannedRemaining = 0;
  let achievementMonth: string | null = null;
  let achievementAmount = 0;

  for (const entry of plan) {
    const remainder = Math.max(0, entry.amount - (actualByMonth.get(ym(entry.month)) || 0));
    plannedRemaining += remainder;
    cumulative += remainder;
    if (achievementMonth === null && cumulative >= goal.targetAmount) {
      achievementMonth = entry.month;
      achievementAmount = cumulative;
    }
  }

  return {
    achievementMonth,
    achievementAmount,
    plannedRemaining,
    shortfall: Math.max(0, goal.targetAmount - goal.amountSavedSoFar - plannedRemaining),
    hasPlan: plan.length > 0,
  };
}
