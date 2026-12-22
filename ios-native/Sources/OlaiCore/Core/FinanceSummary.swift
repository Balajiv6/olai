import Foundation

public struct MonthSummary: Equatable, Sendable {
    public var income: Double
    /// Sum of `planned` for the month.
    public var plannedSpend: Double
    /// Sum of entered `actual` amounts for the month.
    public var actualSpend: Double
    /// Spend used for the dashboard ring: each line counts `actual`, or `planned` until an
    /// actual is entered.
    public var effectiveSpend: Double
    public var hasActuals: Bool
    public var saved: Double
    /// effectiveSpend / income, rounded to a whole percent (0 when there is no income).
    public var spentPercent: Int
    /// saved / income, rounded to a whole percent (negative when overspending).
    public var savedPercent: Int
}

public enum FinanceSummary {
    /// Income = salary + sum(benefits); legacy foodCard only when there are no benefits.
    public static func totalIncome(_ incomes: [Income]) -> Double {
        incomes.reduce(0) { $0 + $1.monthlyTotal }
    }

    /// - Parameter month: actual-expense month key, "MMMM YYYY" in English.
    public static func plannedSpend(_ expenses: [ActualExpense], month: String) -> Double {
        Rounding.round2(expenses.filter { $0.month == month }.reduce(0) { $0 + $1.planned })
    }

    public static func actualSpend(_ expenses: [ActualExpense], month: String) -> Double {
        Rounding.round2(expenses.filter { $0.month == month }.reduce(0) { $0 + ($1.actual ?? 0) })
    }

    public static func monthSummary(incomes: [Income], expenses: [ActualExpense], month: String) -> MonthSummary {
        let income = totalIncome(incomes)
        let monthExpenses = expenses.filter { $0.month == month }
        let planned = Rounding.round2(monthExpenses.reduce(0) { $0 + $1.planned })
        let actual = Rounding.round2(monthExpenses.reduce(0) { $0 + ($1.actual ?? 0) })
        let effective = Rounding.round2(monthExpenses.reduce(0) { $0 + ($1.actual ?? $1.planned) })
        let saved = Rounding.round2(income - effective)

        let spentPercent = income > 0 ? Int(Rounding.jsRound(effective / income * 100)) : 0
        let savedPercent = income > 0 ? Int(Rounding.jsRound(saved / income * 100)) : 0

        return MonthSummary(
            income: income,
            plannedSpend: planned,
            actualSpend: actual,
            effectiveSpend: effective,
            hasActuals: monthExpenses.contains { $0.actual != nil },
            saved: saved,
            spentPercent: spentPercent,
            savedPercent: savedPercent
        )
    }
}
