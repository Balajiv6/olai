import Foundation
import OlaiCore

/// What the Organise sheet changed, kept so the change can be undone.
struct OrganiseUndo: Equatable {
    var expenses: [Expense]
    var region2: [RegionExpense]
    var migrated: Bool?
}

/// Everything the edit-expense sheet saves in one go.
struct ExpenseDraft: Equatable {
    /// nil when adding a new expense.
    var originalName: String?
    var name: String
    /// Planned amount in the base currency (region 1).
    var planned: Double
    /// Planned amount in the secondary currency (region 2), nil/0 = none.
    var plannedRegion2: Double?
    /// Actual of the selected month, nil = not entered.
    var actual: Double?
    var groupId: String
}

/// Expense rows, groups, status and the Organise flow. All maths is in OlaiCore; this file only wires
/// `AppData` to it.
extension AppStore {
    // MARK: Rows and totals

    /// Period key new planned amounts are written under: the active period when it exists, else "default".
    var plannedPeriodKey: String {
        let active = data.activePeriodId
        if !active.isEmpty, data.expensePeriods.contains(where: { $0.id == active }) {
            return active
        }
        return "default"
    }

    func monthRows(for month: YearMonth) -> [MonthRow] {
        ExpenseMonths.buildMonthRows(
            expenses: data.expenses,
            region2: data.indiaExpenses,
            actuals: data.actualExpenses,
            monthKey: month.longKey,
            rate: converter.rate
        )
    }

    /// All rows (every region) of the selected month.
    var selectedMonthRows: [MonthRow] { monthRows(for: selectedMonth) }

    var totalIncome: Double { FinanceSummary.totalIncome(data.income) }

    /// Totals of the selected month from the same rows the list shows.
    var selectedRowsSummary: RowsSummary { ExpenseMonths.summarize(selectedMonthRows) }

    /// Window of months for the strip (12 ending at the current month, re-anchored to include the selection).
    var stripMonths: [YearMonth] {
        ExpenseMonths.monthWindow(today: currentMonth, selected: selectedMonth)
    }

    var monthSeries: [MonthPoint] {
        ExpenseMonths.buildMonthSeries(
            expenses: data.expenses,
            region2: data.indiaExpenses,
            actuals: data.actualExpenses,
            months: stripMonths,
            rate: converter.rate,
            today: currentMonth
        )
    }

    /// The last month the navigator may reach: the current month plus 12.
    var latestSelectableMonth: YearMonth { currentMonth.adding(months: 12) }

    func selectMonth(_ month: YearMonth) {
        let latest = latestSelectableMonth
        selectedMonth = month > latest ? latest : month
    }

    /// Same as `moveMonth(by:)` but never beyond the current month + 12.
    func stepMonth(by delta: Int) {
        selectMonth(selectedMonth.adding(months: delta))
    }

    // MARK: Groups

    var expenseGroups: [ExpenseGroup] { ExpenseGroups.resolve(data.settings) }

    func groupName(_ group: ExpenseGroup) -> String {
        ExpenseGroups.displayName(group, localize: { L10n.tr($0) })
    }

    var nameToGroup: [String: String] {
        ExpenseGroups.buildNameToGroup(data.expenses, data.indiaExpenses, groups: expenseGroups)
    }

    var statusContext: StatusContext {
        let groups = expenseGroups
        let resolver = ExpenseGroups.dueDayResolver(groups, defaultDay: ExpenseGroups.resolveDueDay(data.settings))
        return StatusContext(today: today, month: selectedMonth, dueDay: resolver)
    }

    /// Grouped rows of the selected month for a region filter (the filter is applied before grouping).
    func groupRows(region: RegionFilter) -> [GroupRow] {
        let rows = ExpenseMonths.filterRows(selectedMonthRows, region: region)
        return ExpenseGroups.groupExpenses(rows, nameToGroup: nameToGroup, groups: expenseGroups, ctx: statusContext)
    }

    // MARK: Organise (one-time sheet)

    /// Names without a group, with a suggested group each.
    var groupSuggestions: [GroupSuggestion] {
        ExpenseGroups.migrate(data.expenses, data.indiaExpenses, groups: expenseGroups)
    }

    /// The Organise banner shows while something is ungrouped and the user has not dismissed it for good.
    var needsOrganise: Bool {
        !(data.settings.expenseGroupsMigrated ?? false) && !groupSuggestions.isEmpty
    }

    /// Applies `assignments` (expense name to group id). Remembers the previous state for `undoOrganise`.
    func applyOrganise(_ assignments: [String: String]) {
        organiseUndo = OrganiseUndo(
            expenses: data.expenses,
            region2: data.indiaExpenses,
            migrated: data.settings.expenseGroupsMigrated
        )
        update { data in
            let result = ExpenseGroups.applyAssignments(data.expenses, data.indiaExpenses, map: assignments)
            data.expenses = result.expenses
            data.indiaExpenses = result.region2
            data.settings.expenseGroupsMigrated = true
        }
    }

    func acceptAllSuggestions() {
        var map: [String: String] = [:]
        for suggestion in groupSuggestions {
            map[suggestion.name] = suggestion.suggested
        }
        applyOrganise(map)
    }

    func undoOrganise() {
        guard let snapshot = organiseUndo else { return }
        update { data in
            data.expenses = snapshot.expenses
            data.indiaExpenses = snapshot.region2
            data.settings.expenseGroupsMigrated = snapshot.migrated
        }
        organiseUndo = nil
    }

    /// "Don't ask again".
    func dismissOrganiseForGood() {
        update { $0.settings.expenseGroupsMigrated = true }
    }

    // MARK: Group editor

    private func storeGroups(_ groups: [ExpenseGroup]) {
        update { $0.settings.expenseGroups = groups }
    }

    func addGroup(name: String, color: String, icon: String) {
        let clean = name.trimmingCharacters(in: .whitespaces)
        guard !clean.isEmpty else { return }
        let id = "grp_\(Int(now.timeIntervalSince1970 * 1000))"
        let group = ExpenseGroup(id: id, name: clean, nameKey: nil, color: color, icon: icon, order: 0, dueDay: nil)
        storeGroups(ExpenseGroups.insertGroup(expenseGroups, group))
    }

    func updateGroup(_ group: ExpenseGroup) {
        var groups = expenseGroups
        guard let index = groups.firstIndex(where: { $0.id == group.id }) else { return }
        groups[index] = group
        storeGroups(groups)
    }

    /// Renames a group. A rename clears `nameKey` so the typed name wins.
    func renameGroup(id: String, to name: String) {
        let clean = name.trimmingCharacters(in: .whitespaces)
        guard !clean.isEmpty, var group = expenseGroups.first(where: { $0.id == id }) else { return }
        group.name = clean
        group.nameKey = nil
        updateGroup(group)
    }

    func moveGroup(id: String, delta: Int) {
        storeGroups(ExpenseGroups.moveGroup(expenseGroups, id: id, delta: delta))
    }

    /// Deletes a group (never `other`) and moves its expenses to `other`.
    func deleteGroup(id: String) {
        guard id != ExpenseGroups.otherGroupId else { return }
        let remaining = expenseGroups.filter { $0.id != id }
        update { data in
            let result = ExpenseGroups.rehome(data.expenses, data.indiaExpenses, groupId: id)
            data.expenses = result.expenses
            data.indiaExpenses = result.region2
            data.settings.expenseGroups = remaining
        }
    }

    func expenseCount(inGroup id: String) -> Int {
        ExpenseGroups.countByGroup(data.expenses, data.indiaExpenses, groups: expenseGroups)[id] ?? 0
    }

    func setDefaultDueDay(_ day: Int) {
        update { $0.settings.expenseDueDay = min(28, max(1, day)) }
    }

    // MARK: Edit one expense

    /// Region-1 and region-2 planned amounts of an existing expense name.
    func plannedAmounts(for name: String) -> (region1: Double, region2: Double?) {
        let first = data.expenses.first(where: { $0.name == name }).map { ExpenseMonths.plannedAmount($0) } ?? 0
        let second = data.indiaExpenses.first(where: { $0.name == name })?.amount
        return (first, second)
    }

    func groupId(for name: String) -> String? {
        data.expenses.first(where: { $0.name == name })?.groupId
            ?? data.indiaExpenses.first(where: { $0.name == name })?.groupId
    }

    /// True when `name` (trimmed) is already used by another expense.
    func isDuplicateExpenseName(_ name: String, original: String?) -> Bool {
        let clean = name.trimmingCharacters(in: .whitespaces)
        if clean.isEmpty || clean == original { return false }
        return data.expenses.contains { $0.name == clean } || data.indiaExpenses.contains { $0.name == clean }
    }

    /// Adds or edits an expense: planned amount(s), group, and the actual of the selected month.
    /// Renaming moves the actuals of every month to the new name too.
    func saveExpense(_ draft: ExpenseDraft) {
        let name = draft.name.trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty else { return }
        let original = draft.originalName ?? name
        let monthKey = selectedActualMonth
        let periodKey = plannedPeriodKey
        let hasRegion2 = (draft.plannedRegion2 ?? 0) > 0

        update { data in
            // Region 1
            if let index = data.expenses.firstIndex(where: { $0.name == original }) {
                var expense = data.expenses[index]
                expense.name = name
                let key: String
                if expense.amounts["default"] != nil {
                    key = "default"
                } else if let first = expense.amounts.keys.sorted().first {
                    key = first
                } else {
                    key = periodKey
                }
                expense.amounts[key] = draft.planned
                expense.groupId = draft.groupId
                data.expenses[index] = expense
            } else if draft.planned > 0 || !hasRegion2 {
                data.expenses.append(Expense(name: name, amounts: [periodKey: draft.planned], source: "salary", groupId: draft.groupId))
            }

            // Region 2
            if let index = data.indiaExpenses.firstIndex(where: { $0.name == original }) {
                if hasRegion2 {
                    var expense = data.indiaExpenses[index]
                    expense.name = name
                    expense.amount = draft.plannedRegion2 ?? 0
                    expense.groupId = draft.groupId
                    data.indiaExpenses[index] = expense
                } else {
                    data.indiaExpenses.remove(at: index)
                }
            } else if hasRegion2 {
                data.indiaExpenses.append(RegionExpense(name: name, amount: draft.plannedRegion2 ?? 0, source: "salary", groupId: draft.groupId))
            }

            // Actuals follow a rename (all months).
            if original != name {
                data.actualExpenses = data.actualExpenses.map { entry -> ActualExpense in
                    guard entry.name == original else { return entry }
                    var copy = entry
                    copy.name = name
                    return copy
                }
            }

            // The actual of the selected month.
            let rows = ExpenseMonths.buildMonthRows(
                expenses: data.expenses,
                region2: data.indiaExpenses,
                actuals: data.actualExpenses,
                monthKey: monthKey,
                rate: data.settings.eurToInrRate
            )
            let combinedPlanned = rows.first(where: { $0.name == name })?.planned ?? draft.planned
            let hasEntry = data.actualExpenses.contains { $0.name == name && $0.month == monthKey }
            if draft.actual != nil || hasEntry {
                data.actualExpenses = ExpenseMonths.upsertActual(
                    data.actualExpenses,
                    name: name,
                    monthKey: monthKey,
                    value: draft.actual,
                    planned: combinedPlanned
                )
            }
        }
    }

    /// Removes the expense from the plan and every stored actual.
    func deleteExpense(named name: String) {
        update { data in
            data.expenses.removeAll { $0.name == name }
            data.indiaExpenses.removeAll { $0.name == name }
            data.actualExpenses = ExpenseMonths.removeExpenseActuals(data.actualExpenses, name: name)
        }
    }

    // MARK: Legacy data

    /// Earlier native versions stored only actual expenses. The planned-vs-actual rows come from the planned
    /// expense lists, so every actual name that has no planned expense gets one (planned = its latest planned).
    /// Returns true when something was added.
    @discardableResult
    func adoptOrphanActuals() -> Bool {
        var known = Set(data.expenses.map { $0.name })
        for entry in data.indiaExpenses { known.insert(entry.name) }
        let periodKey = plannedPeriodKey
        var added = false
        for entry in data.actualExpenses.reversed() where !entry.name.isEmpty && !known.contains(entry.name) {
            known.insert(entry.name)
            data.expenses.append(Expense(name: entry.name, amounts: [periodKey: entry.planned], source: "salary", groupId: nil))
            added = true
        }
        return added
    }
}
