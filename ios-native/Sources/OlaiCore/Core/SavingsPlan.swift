import Foundation

// Port of client/src/utils/savingsPlan.ts and goalAchievement.ts (month-jars plan).
//
// Plan months are compared as "YYYY-MM". A stored allocation month is an ISO date or timestamp; only its
// first seven characters count (see `YearMonth(planKey:)`). New entries are written as "YYYY-MM-01".

public struct GoalProjection: Equatable, Sendable {
    /// Month (as stored in the plan) in which the target is reached, or nil.
    public var achievementMonth: String?
    public var achievementAmount: Double
    /// Total still expected from the plan (planned minus what is already recorded as actual).
    public var plannedRemaining: Double
    /// How much the plan falls short of the target (0 when it covers it).
    public var shortfall: Double
    public var hasPlan: Bool
}

public enum GoalOutlook: Equatable, Sendable {
    case achieved
    case by(month: String, amount: Double)
    case noPlan
    case short(shortfall: Double)
}

/// One month of a goal: what was planned and what was actually saved. `month` is the stored string.
public struct GoalMonthRow: Equatable, Sendable {
    public var month: String
    public var planned: Double
    public var actual: Double
}

public enum MonthStatus: String, Sendable {
    case done
    case partial
    case pending
}

public enum PlanRelation: String, Sendable {
    case past
    case current
    case future
}

public enum PlanStatusKind: String, Sendable {
    case none
    case planned
    case onPlan
    case ahead
    case behind
    case toGo
    case completed
}

/// `diff` = actual - planned rounded to cents; negative = behind.
public struct PlanStatus: Equatable, Sendable {
    public var kind: PlanStatusKind
    public var diff: Double
}

/// One jar of the month calendar.
public struct MonthCell: Equatable, Identifiable, Sendable {
    /// "YYYY-MM"
    public var ym: String
    /// Stored-format month start ("YYYY-MM-01"), used when writing.
    public var iso: String
    public var relation: PlanRelation
    public var planned: Double
    public var actual: Double
    public var diff: Double
    /// 0...1 fill of the jar (actual / planned).
    public var fill: Double
    public var overflow: Bool
    public var goalCount: Int
    public var status: PlanStatus
    public var showYear: Bool

    public var id: String { ym }
}

public struct GoalMonthLine: Equatable, Identifiable, Sendable {
    public var goalId: String
    public var title: String
    public var currency: String
    public var priority: Int
    public var planned: Double
    public var actual: Double
    public var remaining: Double
    public var status: PlanStatus
    public var achieved: Bool

    public var id: String { goalId }
}

public struct SavingsHeroModel: Equatable, Sendable {
    public var current: MonthCell
    public var next: MonthCell
    public var totalSaved: Double
    public var totalTarget: Double
    public var hasPlan: Bool
}

public struct MonthSavings: Equatable, Sendable {
    public var planned: Double
    public var actual: Double
    /// Capacity after the month's expenses: actual spend when any is entered, planned spend otherwise.
    public var leftForSavings: Double
    public var achievable: Bool
    public var difference: Double
    public var planAchieved: Bool
}

public struct EvenPlanEntry: Equatable, Sendable {
    /// "YYYY-MM"
    public var ym: String
    public var amount: Double
}

public struct QuickSaveEntry: Equatable, Sendable {
    public var goalId: String
    public var amount: Double

    public init(goalId: String, amount: Double) {
        self.goalId = goalId
        self.amount = amount
    }
}

extension CurrencyConverter {
    /// Amount of a goal in the base currency. A goal in the secondary currency is divided by the rate; any other
    /// currency (or a rate <= 0 / NaN) returns the amount unchanged. Rate = base-to-secondary (secondary = base x rate).
    public static func toBaseAmount(
        _ amount: Double,
        from currency: String,
        rate: Double,
        baseCurrencyCode: String,
        secondaryCurrencyCode: String
    ) -> Double {
        if currency == baseCurrencyCode || currency != secondaryCurrencyCode { return amount }
        if !(rate > 0) { return amount }
        return amount / rate
    }

    /// Same as the static version, using this converter's codes and rate.
    public func toBase(_ amount: Double, currency: String) -> Double {
        CurrencyConverter.toBaseAmount(
            amount,
            from: currency,
            rate: rate,
            baseCurrencyCode: baseCode,
            secondaryCurrencyCode: secondaryCode ?? ""
        )
    }
}

public enum SavingsPlan {
    private static func cents(_ n: Double) -> Double {
        Rounding.jsRound((n + Double.ulpOfOne) * 100) / 100
    }

    /// "YYYY-MM" of a stored month string, or nil when it is not a date.
    static func ym(_ stored: String) -> String? {
        YearMonth(planKey: stored)?.planKey
    }

    // MARK: Projection (goalAchievement.ts)

    /// Projects when a goal reaches its target. `amountSavedSoFar` already contains recorded actuals, so for a
    /// month with an actual the plan only contributes what is still missing (planned - actual).
    public static func projectGoal(_ goal: SavingsGoal) -> GoalProjection {
        let plan = goal.monthlyPlan.sorted { $0.month < $1.month }
        var actualByMonth: [String: Double] = [:]
        for actual in goal.actualPlan {
            if let key = ym(actual.month) {
                actualByMonth[key, default: 0] += actual.amount
            }
        }

        var cumulative = goal.amountSavedSoFar
        var plannedRemaining = 0.0
        var achievementMonth: String? = nil
        var achievementAmount = 0.0

        for entry in plan {
            let recorded = ym(entry.month).flatMap { actualByMonth[$0] } ?? 0
            let remainder = max(0, entry.amount - recorded)
            plannedRemaining += remainder
            cumulative += remainder
            if achievementMonth == nil && cumulative >= goal.targetAmount {
                achievementMonth = entry.month
                achievementAmount = cumulative
            }
        }

        return GoalProjection(
            achievementMonth: achievementMonth,
            achievementAmount: achievementAmount,
            plannedRemaining: plannedRemaining,
            shortfall: max(0, goal.targetAmount - goal.amountSavedSoFar - plannedRemaining),
            hasPlan: !plan.isEmpty
        )
    }

    /// Where a goal stands: already achieved, reaches the target in a month, has no plan, or the plan falls short.
    public static func goalOutlook(_ goal: SavingsGoal) -> GoalOutlook {
        if goal.isAchieved { return .achieved }
        let p = projectGoal(goal)
        if let month = p.achievementMonth { return .by(month: month, amount: p.achievementAmount) }
        if !p.hasPlan { return .noPlan }
        return .short(shortfall: p.shortfall)
    }

    // MARK: Goal month helpers

    /// Union of every planned/actual month of a goal (exact stored strings), oldest first.
    public static func goalMonthRows(_ goal: SavingsGoal) -> [GoalMonthRow] {
        var months = Set<String>()
        for entry in goal.monthlyPlan { months.insert(entry.month) }
        for entry in goal.actualPlan { months.insert(entry.month) }
        return months.sorted().map { month -> GoalMonthRow in
            GoalMonthRow(
                month: month,
                planned: goal.monthlyPlan.first(where: { $0.month == month })?.amount ?? 0,
                actual: goal.actualPlan.first(where: { $0.month == month })?.amount ?? 0
            )
        }
    }

    public static func monthStatus(planned: Double, actual: Double) -> MonthStatus {
        if actual >= planned && planned > 0 { return .done }
        if actual > 0 { return .partial }
        return .pending
    }

    /// Sets the planned amount of the exact stored `month`, appending the month when it is absent.
    public static func setGoalPlanned(_ goal: SavingsGoal, month: String, amount: Double) -> SavingsGoal {
        var updated = goal
        var found = false
        for index in updated.monthlyPlan.indices where updated.monthlyPlan[index].month == month {
            updated.monthlyPlan[index].amount = amount
            found = true
        }
        if !found {
            updated.monthlyPlan.append(MonthlyAllocation(month: month, amount: amount))
        }
        return updated
    }

    /// Records an actual amount; the saved total, remaining and achieved flag follow from all actuals.
    public static func setGoalActual(_ goal: SavingsGoal, month: String, amount: Double) -> SavingsGoal {
        var updated = goal
        var found = false
        for index in updated.actualPlan.indices where updated.actualPlan[index].month == month {
            updated.actualPlan[index].amount = amount
            found = true
        }
        if !found {
            updated.actualPlan.append(MonthlyAllocation(month: month, amount: amount))
        }
        let total = updated.actualPlan.reduce(0) { $0 + $1.amount }
        updated.amountSavedSoFar = total
        updated.remainingAmount = max(0, goal.targetAmount - total)
        updated.isAchieved = total >= goal.targetAmount
        return updated
    }

    public static func renameGoalMonth(_ goal: SavingsGoal, from oldMonth: String, to newMonth: String) -> SavingsGoal {
        var updated = goal
        for index in updated.monthlyPlan.indices where updated.monthlyPlan[index].month == oldMonth {
            updated.monthlyPlan[index].month = newMonth
        }
        for index in updated.actualPlan.indices where updated.actualPlan[index].month == oldMonth {
            updated.actualPlan[index].month = newMonth
        }
        return updated
    }

    /// Adds (or overwrites, matching on YYYY-MM) a planned amount for a month.
    public static func addGoalPlanMonth(_ goal: SavingsGoal, monthIso: String, amount: Double) -> SavingsGoal {
        var updated = goal
        let wanted = ym(monthIso)
        if let wanted = wanted {
            var found = false
            for index in updated.monthlyPlan.indices where ym(updated.monthlyPlan[index].month) == wanted {
                updated.monthlyPlan[index].amount = amount
                found = true
            }
            if found { return updated }
        }
        updated.monthlyPlan.append(MonthlyAllocation(month: monthIso, amount: amount))
        return updated
    }

    public static func removeGoalMonth(_ goal: SavingsGoal, month: String) -> SavingsGoal {
        var updated = goal
        updated.monthlyPlan = goal.monthlyPlan.filter { $0.month != month }
        updated.actualPlan = goal.actualPlan.filter { $0.month != month }
        return updated
    }

    // MARK: Capacity

    private static func activePeriod(_ data: AppData) -> String {
        if !data.activePeriodId.isEmpty { return data.activePeriodId }
        if let last = data.expensePeriods.last, !last.id.isEmpty { return last.id }
        return "period2"
    }

    /// Income minus planned expenses (region 2 converted to the base currency by `rate`). Never negative.
    public static func monthlySavingsCapacity(_ data: AppData, rate: Double) -> Double {
        let period = activePeriod(data)
        let region1 = data.expenses.reduce(0) { $0 + ($1.amounts[period] ?? 0) }
        let region2 = rate > 0 ? data.indiaExpenses.reduce(0) { $0 + $1.amount } / rate : 0
        return max(0, FinanceSummary.totalIncome(data.income) - (region1 + region2))
    }

    /// Planned vs actual savings of one month against what the month's expenses leave over.
    public static func monthSavings(_ data: AppData, rate: Double, month: YearMonth) -> MonthSavings {
        let key = month.planKey
        func sumFor(_ pick: (SavingsGoal) -> [MonthlyAllocation]) -> Double {
            var total = 0.0
            for goal in data.savingsGoals {
                if let row = pick(goal).first(where: { ym($0.month) == key }) {
                    total += row.amount
                }
            }
            return total
        }
        let planned = sumFor { $0.monthlyPlan }
        let actual = sumFor { $0.actualPlan }

        let period = activePeriod(data)
        let monthKey = month.longKey
        var order: [String] = []
        var plannedByName: [String: Double] = [:]
        for e in data.expenses {
            if plannedByName[e.name] == nil { order.append(e.name) }
            plannedByName[e.name, default: 0] += e.amounts[period] ?? 0
        }
        for e in data.indiaExpenses {
            if plannedByName[e.name] == nil { order.append(e.name) }
            plannedByName[e.name, default: 0] += rate > 0 ? e.amount / rate : 0
        }

        var plannedSum = 0.0
        var actualSum = 0.0
        var anyActual = false
        for name in order {
            plannedSum += Rounding.round2(plannedByName[name] ?? 0)
            if let value = data.actualExpenses.first(where: { $0.name == name && $0.month == monthKey })?.actual {
                actualSum += value
                anyActual = true
            }
        }
        let effectiveSpent = anyActual ? actualSum : plannedSum
        let left = max(0, FinanceSummary.totalIncome(data.income) - effectiveSpent)

        return MonthSavings(
            planned: planned,
            actual: actual,
            leftForSavings: left,
            achievable: planned <= left,
            difference: planned - actual,
            planAchieved: actual >= planned && planned > 0
        )
    }

    // MARK: Month-first plan (design spec 16.9)

    public static func relation(ofYm key: String, today: LocalDate) -> PlanRelation {
        let current = today.yearMonth.planKey
        if key < current { return .past }
        return key == current ? .current : .future
    }

    /// "YYYY-MM" arithmetic (n may be negative).
    public static func addMonths(_ key: String, _ n: Int) -> String {
        guard let parsed = YearMonth(planKey: key) else { return key }
        return parsed.adding(months: n).planKey
    }

    private static func monthIso(_ key: String) -> String {
        key + "-01"
    }

    public static func planStatus(planned: Double, actual: Double, relation: PlanRelation, goalAchieved: Bool = false) -> PlanStatus {
        let diff = cents(actual - planned)
        if planned <= 0 && actual <= 0 { return PlanStatus(kind: .none, diff: 0) }
        if goalAchieved && diff < 0 { return PlanStatus(kind: .completed, diff: diff) }
        if relation == .future && actual <= 0 { return PlanStatus(kind: .planned, diff: diff) }
        if diff > 0 { return PlanStatus(kind: .ahead, diff: diff) }
        if diff == 0 { return PlanStatus(kind: .onPlan, diff: diff) }
        if relation == .future { return PlanStatus(kind: .planned, diff: diff) }
        return PlanStatus(kind: relation == .current ? .toGo : .behind, diff: diff)
    }

    private static func entry(_ rows: [MonthlyAllocation], _ key: String) -> Double {
        var total = 0.0
        for row in rows where ym(row.month) == key {
            total += row.amount
        }
        return total
    }

    private static func hasEntry(_ rows: [MonthlyAllocation], _ key: String) -> Bool {
        rows.contains { ym($0.month) == key && $0.amount > 0 }
    }

    private static func makeCell(
        _ key: String,
        today: LocalDate,
        planned: Double,
        actual: Double,
        goalCount: Int,
        first: Bool,
        goalAchieved: Bool = false
    ) -> MonthCell {
        let rel = relation(ofYm: key, today: today)
        let p = cents(planned)
        let a = cents(actual)
        return MonthCell(
            ym: key,
            iso: monthIso(key),
            relation: rel,
            planned: p,
            actual: a,
            diff: cents(a - p),
            fill: p > 0 ? min(1, a / p) : 0,
            overflow: a > p,
            goalCount: goalCount,
            status: planStatus(planned: p, actual: a, relation: rel, goalAchieved: goalAchieved),
            showYear: first || key.hasSuffix("-01")
        )
    }

    /// The month calendar: default 3 months before, 12 after (16 cells), `shift` in months. Achieved goals'
    /// FUTURE planned months are excluded from the totals. `toBase` converts a goal amount to the base currency.
    public static func buildMonthPlanGrid(
        _ goals: [SavingsGoal],
        today: LocalDate,
        before: Int = 3,
        after: Int = 12,
        shift: Int = 0,
        toBase: (Double, String) -> Double = { amount, _ in amount }
    ) -> [MonthCell] {
        let current = today.yearMonth.planKey
        let start = addMonths(current, shift - before)
        var cells: [MonthCell] = []
        var i = 0
        while i < before + after + 1 {
            let key = addMonths(start, i)
            let future = key > current
            var planned = 0.0
            var actual = 0.0
            var count = 0
            for goal in goals {
                let skipPlan = future && goal.isAchieved
                let pl = skipPlan ? 0 : entry(goal.monthlyPlan, key)
                let ac = entry(goal.actualPlan, key)
                planned += toBase(pl, goal.currency)
                actual += toBase(ac, goal.currency)
                if (!skipPlan && hasEntry(goal.monthlyPlan, key)) || hasEntry(goal.actualPlan, key) {
                    count += 1
                }
            }
            cells.append(makeCell(key, today: today, planned: planned, actual: actual, goalCount: count, first: i == 0))
            i += 1
        }
        return cells
    }

    /// One row per goal for one month, sorted by priority; amounts in the goal's own currency.
    public static func monthGoalLines(_ goals: [SavingsGoal], ym key: String, today: LocalDate) -> [GoalMonthLine] {
        let rel = relation(ofYm: key, today: today)
        let sorted = StableSort.sorted(goals) { $0.priority < $1.priority }
        return sorted.map { goal -> GoalMonthLine in
            let planned = cents(entry(goal.monthlyPlan, key))
            let actual = cents(entry(goal.actualPlan, key))
            return GoalMonthLine(
                goalId: goal.id,
                title: goal.title,
                currency: goal.currency,
                priority: goal.priority,
                planned: planned,
                actual: actual,
                remaining: cents(max(0, planned - actual)),
                status: planStatus(planned: planned, actual: actual, relation: rel, goalAchieved: goal.isAchieved),
                achieved: goal.isAchieved
            )
        }
    }

    /// Cells for one goal: from min(first entry, current - 3) to max(last planned, start + 5). Empty when the
    /// goal has no entries.
    public static func goalMonthCells(_ goal: SavingsGoal, today: LocalDate) -> [MonthCell] {
        var all: [String] = []
        for row in goal.monthlyPlan + goal.actualPlan {
            if let key = ym(row.month) { all.append(key) }
        }
        all.sort()
        guard let first = all.first else { return [] }
        let current = today.yearMonth.planKey
        let startCandidate = addMonths(current, -3)
        let start = first < startCandidate ? first : startCandidate
        let planned = goal.monthlyPlan.compactMap { ym($0.month) }.sorted()
        let lastPlanned = planned.last ?? start
        let minEnd = addMonths(start, 5)
        let end = lastPlanned > minEnd ? lastPlanned : minEnd

        var cells: [MonthCell] = []
        var key = start
        var i = 0
        while key <= end && i < 2400 {
            let p = entry(goal.monthlyPlan, key)
            let a = entry(goal.actualPlan, key)
            let hasAny = hasEntry(goal.monthlyPlan, key) || hasEntry(goal.actualPlan, key)
            cells.append(makeCell(key, today: today, planned: p, actual: a, goalCount: hasAny ? 1 : 0, first: i == 0, goalAchieved: goal.isAchieved))
            key = addMonths(key, 1)
            i += 1
        }
        return cells
    }

    public static func savingsHeroModel(
        _ goals: [SavingsGoal],
        today: LocalDate,
        toBase: (Double, String) -> Double = { amount, _ in amount }
    ) -> SavingsHeroModel {
        let cells = buildMonthPlanGrid(goals, today: today, before: 0, after: 1, shift: 0, toBase: toBase)
        let saved = goals.reduce(0) { $0 + toBase($1.amountSavedSoFar, $1.currency) }
        let target = goals.reduce(0) { $0 + toBase($1.targetAmount, $1.currency) }
        return SavingsHeroModel(
            current: cells[0],
            next: cells[1],
            totalSaved: cents(saved),
            totalTarget: cents(target),
            hasPlan: goals.contains { !$0.monthlyPlan.isEmpty }
        )
    }

    private static func storedMonth(_ rows: [MonthlyAllocation], _ key: String) -> String? {
        rows.first(where: { ym($0.month) == key })?.month
    }

    /// Like `setGoalPlanned` but matches the stored month by YYYY-MM; adds the entry when absent. Month SET.
    public static func setGoalPlannedYm(_ goal: SavingsGoal, ym key: String, amount: Double) -> SavingsGoal {
        setGoalPlanned(goal, month: storedMonth(goal.monthlyPlan, key) ?? monthIso(key), amount: amount)
    }

    /// Like `setGoalActual` but matches the stored month by YYYY-MM; adds the entry when absent. Month SET.
    public static func setGoalActualYm(_ goal: SavingsGoal, ym key: String, amount: Double) -> SavingsGoal {
        setGoalActual(goal, month: storedMonth(goal.actualPlan, key) ?? monthIso(key), amount: amount)
    }

    /// Additive quick entry: new actual = existing actual of that month + amount. Immutable. Goals without a
    /// positive entry are returned untouched.
    public static func applyQuickSave(_ goals: [SavingsGoal], ym key: String, entries: [QuickSaveEntry]) -> [SavingsGoal] {
        goals.map { goal -> SavingsGoal in
            let amount = entries.filter { $0.goalId == goal.id }.reduce(0) { $0 + $1.amount }
            if !(amount > 0) { return goal }
            return setGoalActualYm(goal, ym: key, amount: cents(entry(goal.actualPlan, key) + amount))
        }
    }

    /// Split `remaining` over `months` from `startYm`, cents rounded; the last month takes the remainder.
    public static func evenPlan(remaining: Double, startYm: String, months: Int) -> [EvenPlanEntry] {
        if months <= 0 || !(remaining > 0) { return [] }
        let total = Int(Rounding.jsRound(remaining * 100))
        let each = total / months
        var out: [EvenPlanEntry] = []
        var i = 0
        while i < months {
            let share = i == months - 1 ? total - each * (months - 1) : each
            out.append(EvenPlanEntry(ym: addMonths(startYm, i), amount: Double(share) / 100))
            i += 1
        }
        return out
    }
}
