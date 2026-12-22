import Foundation

/// Locale-aware string ordering used where the web app calls `localeCompare`.
enum Collation {
    static func less(_ a: String, _ b: String) -> Bool {
        a.localizedCompare(b) == .orderedAscending
    }

    /// -1, 0 or 1 like `localeCompare`.
    static func compare(_ a: String, _ b: String) -> Int {
        switch a.localizedCompare(b) {
        case .orderedAscending: return -1
        case .orderedSame: return 0
        case .orderedDescending: return 1
        }
    }
}

/// One planned expense name for one month (region 1 and region 2 combined).
public struct MonthRow: Equatable, Identifiable, Sendable {
    public var name: String
    public var planned: Double
    /// nil = not entered yet.
    public var actual: Double?
    /// "MMMM YYYY"
    public var month: String
    public var inRegion1: Bool
    public var inRegion2: Bool

    public var id: String { name }

    public init(name: String, planned: Double, actual: Double?, month: String, inRegion1: Bool, inRegion2: Bool) {
        self.name = name
        self.planned = planned
        self.actual = actual
        self.month = month
        self.inRegion1 = inRegion1
        self.inRegion2 = inRegion2
    }
}

public enum RegionFilter: String, Sendable {
    case region1
    case region2
    case all
}

/// Totals of a set of rows (named `RowsSummary` to stay clear of `FinanceSummary`'s `MonthSummary`).
public struct RowsSummary: Equatable, Sendable {
    public var planned: Double
    /// Sum of the entered actuals (0 when none entered).
    public var actual: Double
    public var hasActuals: Bool
    /// actual - planned of the entered rows' totals; nil when nothing is entered.
    public var diff: Double?
    /// Actual total when any actual exists, else the planned total.
    public var effectiveSpent: Double
}

/// One month of the 12-month strip.
public struct MonthPoint: Equatable, Identifiable, Sendable {
    /// "MMMM YYYY"
    public var key: String
    /// "YYYY-MM"
    public var iso: String
    public var yearMonth: YearMonth
    public var planned: Double
    public var actual: Double?
    /// Actual total when any actual is entered, else the planned total.
    public var spent: Double
    /// actual - planned; nil when nothing is entered.
    public var diff: Double?
    public var hasActuals: Bool
    public var isFuture: Bool

    public var id: String { iso }
}

public enum MonthPlannedLabel: String, Sendable {
    case actual
    case plannedOnly
    case future
}

/// Port of client/src/utils/expensesView.ts. `today` is always a parameter.
public enum ExpenseMonths {
    // MARK: Planned amounts and rows

    /// Planned amount of a region-1 expense: the "default" period, else the value of the first period id in
    /// alphabetical order (the web app uses insertion order, which JSON dictionaries do not keep).
    public static func plannedAmount(_ expense: Expense) -> Double {
        if let value = expense.amounts["default"] { return value }
        if let key = expense.amounts.keys.sorted().first, let value = expense.amounts[key] { return value }
        return 0
    }

    /// Names in first-seen order (region 1, then region 2).
    static func orderedNames(_ expenses: [Expense], _ region2: [RegionExpense]) -> [String] {
        var seen = Set<String>()
        var names: [String] = []
        for expense in expenses where !seen.contains(expense.name) {
            seen.insert(expense.name)
            names.append(expense.name)
        }
        for expense in region2 where !seen.contains(expense.name) {
            seen.insert(expense.name)
            names.append(expense.name)
        }
        return names
    }

    /// Combined planned amount per expense name, in base currency (region 2 divided by `rate`; a rate <= 0
    /// contributes nothing).
    public static func buildPlannedMap(_ expenses: [Expense], _ region2: [RegionExpense], rate: Double) -> [String: Double] {
        var map: [String: Double] = [:]
        for expense in expenses {
            map[expense.name, default: 0] += plannedAmount(expense)
        }
        for expense in region2 {
            map[expense.name, default: 0] += rate > 0 ? expense.amount / rate : 0
        }
        return map
    }

    /// One row per planned expense name for `monthKey` ("MMMM YYYY").
    public static func buildMonthRows(
        expenses: [Expense],
        region2: [RegionExpense],
        actuals: [ActualExpense],
        monthKey: String,
        rate: Double
    ) -> [MonthRow] {
        let planned = buildPlannedMap(expenses, region2, rate: rate)
        return orderedNames(expenses, region2).map { name -> MonthRow in
            let actual: Double? = actuals.first(where: { $0.name == name && $0.month == monthKey })?.actual
            return MonthRow(
                name: name,
                planned: Rounding.round2(planned[name] ?? 0),
                actual: actual,
                month: monthKey,
                inRegion1: expenses.contains { $0.name == name },
                inRegion2: region2.contains { $0.name == name }
            )
        }
    }

    public static func filterRows(_ rows: [MonthRow], region: RegionFilter) -> [MonthRow] {
        switch region {
        case .region1: return rows.filter { $0.inRegion1 }
        case .region2: return rows.filter { $0.inRegion2 }
        case .all: return rows
        }
    }

    public static func summarize(_ rows: [MonthRow]) -> RowsSummary {
        let planned = rows.reduce(0) { $0 + $1.planned }
        let filled = rows.filter { $0.actual != nil }
        let actual = filled.reduce(0) { $0 + ($1.actual ?? 0) }
        let hasActuals = !filled.isEmpty
        return RowsSummary(
            planned: planned,
            actual: actual,
            hasActuals: hasActuals,
            diff: hasActuals ? actual - planned : nil,
            effectiveSpent: hasActuals ? actual : planned
        )
    }

    static func overBy(_ row: MonthRow) -> Double {
        if let actual = row.actual { return max(0, actual - row.planned) }
        return 0
    }

    /// Biggest overspend first; ties by larger plan, then name.
    public static func sortByOverspend(_ rows: [MonthRow]) -> [MonthRow] {
        rows.sorted { a, b in
            let oa = overBy(a)
            let ob = overBy(b)
            if oa != ob { return oa > ob }
            if a.planned != b.planned { return a.planned > b.planned }
            return Collation.less(a.name, b.name)
        }
    }

    /// Sets (or inserts) the actual for `name` in `monthKey`. Returns a new array.
    public static func upsertActual(
        _ actuals: [ActualExpense],
        name: String,
        monthKey: String,
        value: Double?,
        planned: Double
    ) -> [ActualExpense] {
        var updated = actuals
        if let index = updated.firstIndex(where: { $0.name == name && $0.month == monthKey }) {
            updated[index].actual = value
        } else {
            updated.append(ActualExpense(name: name, planned: Rounding.round2(planned), actual: value, month: monthKey))
        }
        return updated
    }

    /// Drops every stored actual (all months) of the named expense, matching the name exactly.
    public static func removeExpenseActuals(_ actuals: [ActualExpense], name: String) -> [ActualExpense] {
        actuals.filter { $0.name != name }
    }

    // MARK: Month navigation and the 12-month strip

    /// Months since year 0 (year * 12 + month - 1); differences are whole months.
    public static func monthIndex(_ month: YearMonth) -> Int {
        month.year * 12 + (month.month - 1)
    }

    /// `count` ascending months. Normally ends at today's month. A selected month before the start re-anchors
    /// the window so it is inside (ending at min(selected + count - 1, today's month)); a selected month after
    /// today (at most `maxAhead` months) ends the window at the selected month.
    public static func monthWindow(today: YearMonth, selected: YearMonth, count: Int = 12, maxAhead: Int = 12) -> [YearMonth] {
        let todayIdx = monthIndex(today)
        let selIdx = monthIndex(selected)
        var endIdx = todayIdx
        if selIdx > todayIdx {
            endIdx = min(selIdx, todayIdx + maxAhead)
        } else if selIdx < todayIdx - (count - 1) {
            endIdx = min(selIdx + count - 1, todayIdx)
        }
        let end = today.adding(months: endIdx - todayIdx)
        var months: [YearMonth] = []
        var i = 0
        while i < count {
            months.append(end.adding(months: i - (count - 1)))
            i += 1
        }
        return months
    }

    /// One point per month (all regions), from the same `buildMonthRows` + `summarize` the page lists use.
    public static func buildMonthSeries(
        expenses: [Expense],
        region2: [RegionExpense],
        actuals: [ActualExpense],
        months: [YearMonth],
        rate: Double,
        today: YearMonth
    ) -> [MonthPoint] {
        let todayIdx = monthIndex(today)
        return months.map { month -> MonthPoint in
            let key = month.longKey
            let rows = buildMonthRows(expenses: expenses, region2: region2, actuals: actuals, monthKey: key, rate: rate)
            let s = summarize(rows)
            return MonthPoint(
                key: key,
                iso: month.planKey,
                yearMonth: month,
                planned: s.planned,
                actual: s.hasActuals ? s.actual : nil,
                spent: s.effectiveSpent,
                diff: s.diff,
                hasActuals: s.hasActuals,
                isFuture: monthIndex(month) > todayIdx
            )
        }
    }

    /// Common scale of the strip: the largest of income and every month's spent and planned (never below 1).
    public static func stripScale(_ points: [MonthPoint], income: Double) -> Double {
        var scale = max(1, income)
        for point in points {
            scale = max(scale, point.spent, point.planned)
        }
        return scale
    }

    /// Spent and planned as 0...1 shares of `scale`.
    public static func barFractions(_ point: MonthPoint, scale: Double) -> (spent: Double, planned: Double) {
        func fraction(_ n: Double) -> Double {
            scale > 0 ? min(1, max(0, n / scale)) : 0
        }
        return (fraction(point.spent), fraction(point.planned))
    }

    /// `actual` when actuals exist, else `future` for months after today, else `plannedOnly`.
    public static func plannedLabel(_ point: MonthPoint) -> MonthPlannedLabel {
        if point.hasActuals { return .actual }
        return point.isFuture ? .future : .plannedOnly
    }
}
