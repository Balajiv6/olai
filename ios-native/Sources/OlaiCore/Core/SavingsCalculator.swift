import Foundation

/// Savings-goal maths. Derived fields follow docs/data-model.md section 4.5:
/// amountSavedSoFar = sum(actualPlan.amount); remainingAmount = targetAmount - amountSavedSoFar.
public enum SavingsCalculator {
    public static func savedSoFar(_ goal: SavingsGoal) -> Double {
        Rounding.round2(goal.actualPlan.reduce(0) { $0 + $1.amount })
    }

    /// 0...1, clamped.
    public static func progress(_ goal: SavingsGoal) -> Double {
        guard goal.targetAmount > 0 else { return 0 }
        return min(1, max(0, savedSoFar(goal) / goal.targetAmount))
    }

    /// Returns the goal with its persisted derived fields refreshed.
    public static func recomputed(_ goal: SavingsGoal) -> SavingsGoal {
        var updated = goal
        let saved = savedSoFar(goal)
        updated.amountSavedSoFar = saved
        updated.remainingAmount = max(0, Rounding.round2(goal.targetAmount - saved))
        updated.isAchieved = goal.targetAmount > 0 && saved >= goal.targetAmount
        return updated
    }

    /// Allocations are keyed by an ISO date; only the YYYY-MM part is compared.
    private static func matches(_ allocation: MonthlyAllocation, planMonth: String) -> Bool {
        YearMonth(planKey: allocation.month)?.planKey == planMonth
    }

    public static func plannedAmount(_ goal: SavingsGoal, planMonth: String) -> Double {
        goal.monthlyPlan.filter { matches($0, planMonth: planMonth) }.reduce(0) { $0 + $1.amount }
    }

    public static func actualAmount(_ goal: SavingsGoal, planMonth: String) -> Double {
        goal.actualPlan.filter { matches($0, planMonth: planMonth) }.reduce(0) { $0 + $1.amount }
    }

    public static func totalPlanned(_ goals: [SavingsGoal], planMonth: String) -> Double {
        Rounding.round2(goals.reduce(0) { $0 + plannedAmount($1, planMonth: planMonth) })
    }

    /// Sets (replaces) the planned amount for a plan month ("YYYY-MM"). Months are stored as "YYYY-MM-01".
    public static func settingPlan(_ goal: SavingsGoal, planMonth: String, amount: Double) -> SavingsGoal {
        var updated = goal
        updated.monthlyPlan = replacing(goal.monthlyPlan, planMonth: planMonth, amount: amount)
        return updated
    }

    /// Records the amount actually saved in a plan month (replaces any previous entry) and refreshes derived fields.
    public static func settingActual(_ goal: SavingsGoal, planMonth: String, amount: Double) -> SavingsGoal {
        var updated = goal
        updated.actualPlan = replacing(goal.actualPlan, planMonth: planMonth, amount: amount)
        return recomputed(updated)
    }

    /// Adds to the amount already saved in a plan month.
    public static func addingActual(_ goal: SavingsGoal, planMonth: String, amount: Double) -> SavingsGoal {
        settingActual(goal, planMonth: planMonth, amount: actualAmount(goal, planMonth: planMonth) + amount)
    }

    private static func replacing(_ allocations: [MonthlyAllocation], planMonth: String, amount: Double) -> [MonthlyAllocation] {
        var result = allocations.filter { !matches($0, planMonth: planMonth) }
        if amount != 0 {
            result.append(MonthlyAllocation(month: planMonth + "-01", amount: Rounding.round2(amount)))
        }
        return result.sorted { $0.month < $1.month }
    }
}
