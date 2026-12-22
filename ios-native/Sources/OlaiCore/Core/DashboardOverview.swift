import Foundation

/// Sorting that keeps the original order of equal elements (JavaScript's `Array.sort` is stable).
enum StableSort {
    static func sorted<T>(_ items: [T], by areInOrder: (T, T) -> Bool) -> [T] {
        let indexed = Array(items.enumerated())
        let result = indexed.sorted { left, right in
            if areInOrder(left.element, right.element) { return true }
            if areInOrder(right.element, left.element) { return false }
            return left.offset < right.offset
        }
        return result.map { $0.element }
    }
}

public struct NextEmi: Equatable, Sendable {
    public var entry: EMIEntry
    public var dueDate: LocalDate
    /// Whole calendar days from today; negative when overdue.
    public var daysUntil: Int
}

public struct OverBudgetCategory: Equatable, Sendable {
    public var category: String
    public var percent: Int
}

public struct OverBudgetGroup: Equatable, Sendable {
    public var groupId: String
    public var name: String
    public var percent: Double
}

public enum OverBudgetChipKind: String, Sendable {
    case group
    case category
}

public struct OverBudgetChip: Equatable, Identifiable, Sendable {
    /// "group:<id>" or "category:<name>".
    public var key: String
    public var label: String
    public var percent: Double
    public var kind: OverBudgetChipKind

    public var id: String { key }
}

public enum BudgetStatus: String, Sendable {
    /// No category has a limit above zero.
    case none
    case under
    case over
}

public enum AttentionKind: String, Sendable {
    case emiOverdue
    case todoOverdue
    case emiSoon
}

public enum AttentionTone: String, Sendable {
    case bad
    case warn
}

/// Where an attention row leads.
public enum AttentionTarget: String, Sendable {
    case loans
    case plannerAppointments
}

public struct AttentionItem: Equatable, Identifiable, Sendable {
    public var kind: AttentionKind
    public var tone: AttentionTone
    public var target: AttentionTarget
    /// "days" or "count" (what the localised sentence interpolates).
    public var params: [String: Int]

    public var id: String { kind.rawValue }
}

public struct StepsProgress: Equatable, Sendable {
    public var fraction: Double
    public var reached: Bool
}

/// Port of client/src/utils/dashboardOverview.ts. `today` is always a parameter (no clock reads).
public enum DashboardOverview {
    public static let budgetNearPercent = 90
    /// An EMI due within this many days shows up in the Today strip.
    public static let emiSoonDays = 7

    // MARK: Loans

    /// First unpaid schedule entry. The month comes from the entry key ("Mon YYYY"); the day of month is taken
    /// from `loanStartDate` (clamped to the month length), or the 1st when it is missing or invalid.
    public static func nextEmi(_ schedule: [EMIEntry], today: LocalDate, loanStartDate: String?) -> NextEmi? {
        guard let entry = schedule.first(where: { !$0.paid }) else { return nil }
        guard let month = YearMonth(shortKey: entry.month) else { return nil }
        var wantedDay = 1
        if let start = loanStartDate, let parsed = LocalDate(isoString: start) {
            wantedDay = parsed.day
        }
        let length = LocalDate.daysInMonth(year: month.year, month: month.month)
        let due = LocalDate(year: month.year, month: month.month, day: min(wantedDay, length))
        return NextEmi(entry: entry, dueDate: due, daysUntil: today.days(until: due))
    }

    // MARK: Savings goals

    private static func lastPlanMonth(_ goal: SavingsGoal) -> String? {
        var best: String? = nil
        for allocation in goal.monthlyPlan {
            guard let key = YearMonth(planKey: allocation.month)?.planKey else { continue }
            if let current = best {
                if key > current { best = key }
            } else {
                best = key
            }
        }
        return best
    }

    /// Open goals, soonest-finishing first (last plan month; no plan last; ties by priority).
    static func openGoalsNearestFirst(_ goals: [SavingsGoal]) -> [SavingsGoal] {
        let open = goals.filter { !$0.isAchieved }
        return StableSort.sorted(open) { a, b in
            let la = lastPlanMonth(a)
            let lb = lastPlanMonth(b)
            if la != lb {
                guard let left = la else { return false }
                guard let right = lb else { return true }
                return left < right
            }
            return a.priority < b.priority
        }
    }

    /// Goals shown as vessels on the dashboard: behind-plan goals first (by priority), then the remaining open
    /// goals nearest first.
    public static func pickGoalsForTile(_ goals: [SavingsGoal], attention: [SavingsGoal], max maxCount: Int = 4) -> [SavingsGoal] {
        let attn = StableSort.sorted(attention.filter { !$0.isAchieved }) { $0.priority < $1.priority }
        let ids = Set(attn.map { $0.id })
        let rest = openGoalsNearestFirst(goals).filter { !ids.contains($0.id) }
        let all = attn + rest
        return Array(all.prefix(Swift.max(0, maxCount)))
    }

    /// Planned before the current month is more than actually saved before it (the current month is still in
    /// progress).
    public static func isGoalOffTrack(_ goal: SavingsGoal, today: LocalDate) -> Bool {
        if goal.monthlyPlan.isEmpty { return false }
        let current = today.yearMonth.planKey
        func sumBefore(_ rows: [MonthlyAllocation]) -> Double {
            var total = 0.0
            for row in rows {
                if let key = YearMonth(planKey: row.month)?.planKey, key < current {
                    total += row.amount
                }
            }
            return total
        }
        return sumBefore(goal.monthlyPlan) > sumBefore(goal.actualPlan)
    }

    /// Open goals that are behind their plan, by priority.
    public static func goalsNeedingAttention(_ goals: [SavingsGoal], today: LocalDate) -> [SavingsGoal] {
        let behind = goals.filter { !$0.isAchieved && isGoalOffTrack($0, today: today) }
        return StableSort.sorted(behind) { $0.priority < $1.priority }
    }

    // MARK: To-dos

    private static func isOpen(_ todo: TodoItem) -> Bool {
        todo.status != TodoStatus.done.rawValue
    }

    private static func appointmentDay(_ todo: TodoItem) -> LocalDate? {
        guard let raw = todo.appointmentDate else { return nil }
        return LocalDate(isoString: raw)
    }

    /// Open appointments strictly before today, oldest first.
    public static func overdueTodos(_ todos: [TodoItem], today: LocalDate) -> [TodoItem] {
        let overdue = todos.filter { todo in
            guard isOpen(todo), todo.isAppointment, let day = appointmentDay(todo) else { return false }
            return day < today
        }
        return StableSort.sorted(overdue) { a, b in
            let da = appointmentDay(a) ?? LocalDate(epochDay: 0)
            let db = appointmentDay(b) ?? LocalDate(epochDay: 0)
            return da < db
        }
    }

    /// To-dos "in action": in progress, or an appointment today. Appointments first (by time), then priority.
    /// Overdue items are excluded (they live in the attention tile).
    public static func todosInAction(_ todos: [TodoItem], today: LocalDate) -> [TodoItem] {
        let overdueIds = Set(overdueTodos(todos, today: today).map { $0.id })
        func isToday(_ todo: TodoItem) -> Bool {
            guard todo.isAppointment, let day = appointmentDay(todo) else { return false }
            return day == today
        }
        let active = todos.filter { todo in
            isOpen(todo) && !overdueIds.contains(todo.id) && (todo.statusValue == .inProgress || isToday(todo))
        }
        return StableSort.sorted(active) { a, b in
            let ta = isToday(a)
            let tb = isToday(b)
            if ta != tb { return ta }
            if ta && tb {
                let timeA = a.appointmentTime ?? ""
                let timeB = b.appointmentTime ?? ""
                if timeA != timeB { return timeA < timeB }
            }
            return a.priorityValue.rank < b.priorityValue.rank
        }
    }

    // MARK: Budget

    public static func overBudgetCategories(_ summaries: [BudgetSummary]) -> [OverBudgetCategory] {
        let over = summaries
            .filter { $0.monthlyLimit > 0 && $0.percentSpent > 100 }
            .map { OverBudgetCategory(category: $0.category, percent: $0.percentSpent) }
        return StableSort.sorted(over) { $0.percent > $1.percent }
    }

    /// Groups whose summed limits are exceeded (percent = summed spent / summed limit, only categories with a
    /// limit > 0 count), worst first. Categories with no entry in `nameToGroup` (not organised yet) are left out
    /// and stay plain categories; an unknown group id means `other`. `nameOf` lets the caller translate the name.
    public static func overBudgetGroups(
        _ summaries: [BudgetSummary],
        nameToGroup: [String: String],
        groups: [ExpenseGroup],
        nameOf: (ExpenseGroup) -> String = { $0.name }
    ) -> [OverBudgetGroup] {
        var order: [String] = []
        var limits: [String: Double] = [:]
        var spents: [String: Double] = [:]
        for summary in summaries where summary.monthlyLimit > 0 {
            guard let mapped = nameToGroup[summary.category], !mapped.isEmpty else { continue }
            let id = groups.contains(where: { $0.id == mapped }) ? mapped : ExpenseGroups.otherGroupId
            if limits[id] == nil { order.append(id) }
            limits[id, default: 0] += summary.monthlyLimit
            spents[id, default: 0] += summary.actualSpent
        }
        var out: [OverBudgetGroup] = []
        for id in order {
            let limit = limits[id] ?? 0
            let spent = spents[id] ?? 0
            let percent = spent / limit * 100
            if percent > 100 {
                let group = groups.first(where: { $0.id == id })
                out.append(OverBudgetGroup(groupId: id, name: group.map { nameOf($0) } ?? id, percent: percent))
            }
        }
        return out.sorted { a, b in
            if a.percent != b.percent { return a.percent > b.percent }
            return Collation.less(a.name, b.name)
        }
    }

    /// Chips for the Budget tile when over budget. Over-budget groups come first, then the over-budget
    /// categories that are not inside a listed group (never a category twice).
    public static func overBudgetChips(
        _ summaries: [BudgetSummary],
        nameToGroup: [String: String],
        groups: [ExpenseGroup],
        nameOf: (ExpenseGroup) -> String = { $0.name }
    ) -> [OverBudgetChip] {
        let groupsOver = overBudgetGroups(summaries, nameToGroup: nameToGroup, groups: groups, nameOf: nameOf)
        let listed = Set(groupsOver.map { $0.groupId })
        func inListed(_ category: String) -> Bool {
            guard let mapped = nameToGroup[category], !mapped.isEmpty else { return false }
            let id = groups.contains(where: { $0.id == mapped }) ? mapped : ExpenseGroups.otherGroupId
            return listed.contains(id)
        }
        var chips: [OverBudgetChip] = groupsOver.map {
            OverBudgetChip(key: "group:" + $0.groupId, label: $0.name, percent: $0.percent, kind: .group)
        }
        for category in overBudgetCategories(summaries) where !inListed(category.category) {
            chips.append(OverBudgetChip(
                key: "category:" + category.category,
                label: category.category,
                percent: Double(category.percent),
                kind: .category
            ))
        }
        return chips
    }

    /// Up to `max` categories nearest their limit (percent only); limit > 0, highest percent first, ties
    /// alphabetical.
    public static func closestToLimit(_ summaries: [BudgetSummary], max maxCount: Int = 3) -> [OverBudgetCategory] {
        let all = summaries
            .filter { $0.monthlyLimit > 0 }
            .map { OverBudgetCategory(category: $0.category, percent: $0.percentSpent) }
        let sorted = all.sorted { a, b in
            if a.percent != b.percent { return a.percent > b.percent }
            return Collation.less(a.category, b.category)
        }
        return Array(sorted.prefix(Swift.max(0, maxCount)))
    }

    /// `none` when no category has a limit > 0.
    public static func budgetStatus(_ summaries: [BudgetSummary]) -> BudgetStatus {
        if !summaries.contains(where: { $0.monthlyLimit > 0 }) { return .none }
        return overBudgetCategories(summaries).isEmpty ? .under : .over
    }

    // MARK: Steps and attention

    public static func stepsProgress(steps: Double, goal: Double) -> StepsProgress {
        if !(goal > 0) { return StepsProgress(fraction: 0, reached: false) }
        return StepsProgress(fraction: min(1, max(0, steps / goal)), reached: steps >= goal)
    }

    /// Conditional attention rows in priority order (budget and goals promote their own tiles instead).
    public static func buildAttention(emiDaysUntil: Int?, overdueCount: Int) -> [AttentionItem] {
        var out: [AttentionItem] = []
        if let days = emiDaysUntil, days < 0 {
            out.append(AttentionItem(kind: .emiOverdue, tone: .bad, target: .loans, params: ["days": -days]))
        }
        if overdueCount > 0 {
            out.append(AttentionItem(kind: .todoOverdue, tone: .bad, target: .plannerAppointments, params: ["count": overdueCount]))
        }
        if let days = emiDaysUntil, days >= 0, days <= emiSoonDays {
            out.append(AttentionItem(kind: .emiSoon, tone: days == 0 ? .bad : .warn, target: .loans, params: ["days": days]))
        }
        return out
    }
}
