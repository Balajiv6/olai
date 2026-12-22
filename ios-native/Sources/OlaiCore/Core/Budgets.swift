import Foundation

public enum BudgetTone: String, Equatable, Sendable {
    case normal
    case warning
    case danger
}

public struct BudgetSummary: Identifiable, Equatable, Sendable {
    public var id: String
    public var category: String
    public var monthlyLimit: Double
    public var actualSpent: Double
    public var remainingAmount: Double
    public var percentSpent: Int
    public var tone: BudgetTone
    /// 0, 80 or 100.
    public var thresholdReached: Int

    public init(
        id: String,
        category: String,
        monthlyLimit: Double,
        actualSpent: Double,
        remainingAmount: Double,
        percentSpent: Int,
        tone: BudgetTone,
        thresholdReached: Int
    ) {
        self.id = id
        self.category = category
        self.monthlyLimit = monthlyLimit
        self.actualSpent = actualSpent
        self.remainingAmount = remainingAmount
        self.percentSpent = percentSpent
        self.tone = tone
        self.thresholdReached = thresholdReached
    }
}

public struct BudgetTotals: Equatable, Sendable {
    public var totalBudget: Double
    public var totalActual: Double
    public var remainingAmount: Double
    public var percentSpent: Int
    public var trackedCount: Int

    public init(totalBudget: Double, totalActual: Double, remainingAmount: Double, percentSpent: Int, trackedCount: Int) {
        self.totalBudget = totalBudget
        self.totalActual = totalActual
        self.remainingAmount = remainingAmount
        self.percentSpent = percentSpent
        self.trackedCount = trackedCount
    }
}

/// Port of client/src/utils/budgets.ts.
public enum Budgets {
    /// Percent spent at which a budget turns "warning".
    public static let warningThreshold = 80
    /// Percent spent at which a budget turns "danger".
    public static let dangerThreshold = 100

    private static func roundCents(_ value: Double) -> Double {
        Rounding.jsRound((value + Double.ulpOfOne) * 100) / 100
    }

    /// - Parameter month: the actual-expense month key, "MMMM YYYY" in English.
    public static func buildSummaries(
        budgetLimits: [BudgetLimit],
        actualExpenses: [ActualExpense],
        month: String
    ) -> [BudgetSummary] {
        var spendByCategory: [String: Double] = [:]
        for expense in actualExpenses where expense.month == month {
            guard let actual = expense.actual else { continue }
            spendByCategory[expense.name, default: 0] += actual
        }

        let summaries = budgetLimits.map { budget -> BudgetSummary in
            let actualSpent = roundCents(spendByCategory[budget.category] ?? 0)
            let remaining = roundCents(budget.monthlyLimit - actualSpent)
            let percentSpent = budget.monthlyLimit > 0
                ? Int(Rounding.jsRound(actualSpent / budget.monthlyLimit * 100))
                : 0

            var tone = BudgetTone.normal
            var threshold = 0
            if percentSpent >= dangerThreshold {
                tone = .danger
                threshold = dangerThreshold
            } else if percentSpent >= warningThreshold {
                tone = .warning
                threshold = warningThreshold
            }

            return BudgetSummary(
                id: budget.id,
                category: budget.category,
                monthlyLimit: budget.monthlyLimit,
                actualSpent: actualSpent,
                remainingAmount: remaining,
                percentSpent: percentSpent,
                tone: tone,
                thresholdReached: threshold
            )
        }

        return summaries.sorted { left, right in
            if left.percentSpent != right.percentSpent {
                return left.percentSpent > right.percentSpent
            }
            return left.category.localizedCompare(right.category) == .orderedAscending
        }
    }

    public static func totals(for summaries: [BudgetSummary]) -> BudgetTotals {
        let totalBudget = summaries.reduce(0) { $0 + $1.monthlyLimit }
        let totalActual = summaries.reduce(0) { $0 + $1.actualSpent }
        let remaining = roundCents(totalBudget - totalActual)
        let percent = totalBudget > 0 ? Int(Rounding.jsRound(totalActual / totalBudget * 100)) : 0
        return BudgetTotals(
            totalBudget: totalBudget,
            totalActual: totalActual,
            remainingAmount: remaining,
            percentSpent: percent,
            trackedCount: summaries.count
        )
    }

    /// Alerts for thresholds reached this month that have not been recorded yet.
    public static func newAlerts(
        summaries: [BudgetSummary],
        existingAlerts: [BudgetAlertRecord],
        month: String,
        now: Date = Date()
    ) -> [BudgetAlertRecord] {
        let timestamp = isoTimestamp(now)
        return summaries.compactMap { summary -> BudgetAlertRecord? in
            guard summary.thresholdReached != 0 else { return nil }
            let alreadyTriggered = existingAlerts.contains {
                $0.budgetId == summary.id && $0.month == month && $0.threshold == summary.thresholdReached
            }
            if alreadyTriggered { return nil }
            return BudgetAlertRecord(
                budgetId: summary.id,
                category: summary.category,
                month: month,
                threshold: summary.thresholdReached,
                triggeredAt: timestamp
            )
        }
    }

    /// ISO 8601 with milliseconds and a Z suffix, like JavaScript's `toISOString()`.
    static func isoTimestamp(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }
}
