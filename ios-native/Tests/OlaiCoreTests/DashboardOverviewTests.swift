import XCTest
@testable import OlaiCore

// Mirrors client/src/utils/dashboardOverview.test.ts (the oracle for every expectation).

private let today = LocalDate(year: 2031, month: 5, day: 15)

private func todo(
    _ id: String = "x",
    appointment: Bool = false,
    date: String? = nil,
    time: String? = nil,
    status: String = "yet to start",
    priority: String = "low"
) -> TodoItem {
    TodoItem(id: id, name: id, priority: priority, status: status, isAppointment: appointment, appointmentDate: date, appointmentTime: time)
}

private func emi(_ month: String, _ paid: Bool) -> EMIEntry {
    EMIEntry(month: month, emiAmount: 100, paid: paid)
}

private func summary(_ category: String, _ limit: Double, _ percent: Int, spent: Double = 0) -> BudgetSummary {
    BudgetSummary(id: category, category: category, monthlyLimit: limit, actualSpent: spent, remainingAmount: 0, percentSpent: percent, tone: .normal, thresholdReached: 0)
}

/// Group-style summary: spent drives the percent, like the web `sum` helper.
private func sum(_ category: String, _ limit: Double, _ spent: Double) -> BudgetSummary {
    let percent = limit > 0 ? Int((spent / limit * 100).rounded()) : 0
    return summary(category, limit, percent, spent: spent)
}

private func goal(
    _ id: String = "g",
    priority: Int = 1,
    achieved: Bool = false,
    plan: [MonthlyAllocation] = [],
    actual: [MonthlyAllocation] = []
) -> SavingsGoal {
    SavingsGoal(id: id, title: "G", targetAmount: 100, priority: priority, isAchieved: achieved, remainingAmount: 100, amountSavedSoFar: 0, currency: "X", monthlyPlan: plan, actualPlan: actual)
}

private func plan(_ months: String...) -> [MonthlyAllocation] {
    months.map { MonthlyAllocation(month: $0, amount: 10) }
}

final class DashboardOverviewTests: XCTestCase {
    // MARK: nextEmi

    func testNextEmiFirstUnpaidWithDayFromLoanStart() {
        let r = DashboardOverview.nextEmi([emi("Apr 2031", true), emi("May 2031", false), emi("Jun 2031", false)], today: today, loanStartDate: "2030-01-20")
        XCTAssertEqual(r?.entry.month, "May 2031")
        XCTAssertEqual(r?.dueDate, LocalDate(year: 2031, month: 5, day: 20))
        XCTAssertEqual(r?.daysUntil, 5)
    }

    func testNextEmiClampsDayToMonthLength() {
        let r = DashboardOverview.nextEmi([emi("Feb 2031", false)], today: LocalDate(year: 2031, month: 2, day: 1), loanStartDate: "2030-01-31")
        XCTAssertEqual(r?.dueDate, LocalDate(year: 2031, month: 2, day: 28))
        XCTAssertEqual(r?.daysUntil, 27)
    }

    func testNextEmiFallsBackToFirstWhenStartMissingOrInvalid() {
        XCTAssertEqual(DashboardOverview.nextEmi([emi("Jun 2031", false)], today: today, loanStartDate: nil)?.dueDate, LocalDate(year: 2031, month: 6, day: 1))
        XCTAssertEqual(DashboardOverview.nextEmi([emi("Jun 2031", false)], today: today, loanStartDate: "garbage")?.dueDate, LocalDate(year: 2031, month: 6, day: 1))
    }

    func testNextEmiNegativeWhenInThePast() {
        let days = DashboardOverview.nextEmi([emi("Mar 2031", false)], today: today, loanStartDate: "2030-01-05")?.daysUntil
        XCTAssertNotNil(days)
        XCTAssertLessThan(days ?? 0, 0)
    }

    func testNextEmiNilWhenAllPaidOrEmpty() {
        XCTAssertNil(DashboardOverview.nextEmi([emi("Apr 2031", true)], today: today, loanStartDate: nil))
        XCTAssertNil(DashboardOverview.nextEmi([], today: today, loanStartDate: nil))
    }

    func testDaysUntilAcrossMonthBoundaryAndYear() {
        XCTAssertEqual(LocalDate(year: 2031, month: 5, day: 15).days(until: LocalDate(year: 2031, month: 6, day: 15)), 31)
        XCTAssertEqual(LocalDate(year: 2031, month: 10, day: 25).days(until: LocalDate(year: 2031, month: 11, day: 1)), 7)
        XCTAssertEqual(today.days(until: LocalDate(year: 2031, month: 5, day: 14)), -1)
    }

    func testBudgetNearPercent() {
        XCTAssertEqual(DashboardOverview.budgetNearPercent, 90)
        XCTAssertEqual(DashboardOverview.emiSoonDays, 7)
    }

    // MARK: nearest goal / pickGoalsForTile

    private func nearest(_ goals: [SavingsGoal]) -> SavingsGoal? {
        DashboardOverview.pickGoalsForTile(goals, attention: [], max: 1).first
    }

    func testNearestGoalNilWhenNoOpenGoals() {
        XCTAssertNil(nearest([]))
        XCTAssertNil(nearest([goal(achieved: true)]))
    }

    func testNearestGoalEarliestLastPlanMonth() {
        let a = goal("a", plan: plan("2031-01-01", "2031-12-01"))
        let b = goal("b", plan: plan("2031-03-01", "2031-06-15"))
        XCTAssertEqual(nearest([a, b])?.id, "b")
    }

    func testGoalsWithoutPlanLastAndAchievedSkipped() {
        let none = goal("none", priority: 1)
        let planned = goal("planned", priority: 5, plan: plan("2032-01-01"))
        let done = goal("done", achieved: true, plan: plan("2030-01-01"))
        XCTAssertEqual(nearest([none, planned, done])?.id, "planned")
        XCTAssertEqual(nearest([none, done])?.id, "none")
    }

    func testNearestGoalTieBreaksByPriority() {
        let a = goal("a", priority: 3, plan: plan("2031-06-01"))
        let b = goal("b", priority: 2, plan: plan("2031-06-20"))
        XCTAssertEqual(nearest([a, b])?.id, "b")
        XCTAssertEqual(nearest([goal("p", priority: 4), goal("q", priority: 2)])?.id, "q")
    }

    func testPickGoalsBehindFirstThenNearestWithoutDuplicates() {
        let a = goal("a", priority: 3, plan: plan("2031-12-01"))
        let b = goal("b", priority: 2, plan: plan("2031-03-01"))
        let c = goal("c", priority: 1, plan: plan("2031-06-01"))
        XCTAssertEqual(DashboardOverview.pickGoalsForTile([a, b, c], attention: [a, c]).map { $0.id }, ["c", "a", "b"])
    }

    func testPickGoalsSkipsAchievedAndRespectsMax() {
        let done = goal("done", achieved: true)
        let open = (1...5).map { goal("g\($0)", priority: $0) }
        XCTAssertEqual(DashboardOverview.pickGoalsForTile([done] + open, attention: []).map { $0.id }, ["g1", "g2", "g3", "g4"])
        XCTAssertEqual(DashboardOverview.pickGoalsForTile(open, attention: [], max: 2).count, 2)
        XCTAssertEqual(DashboardOverview.pickGoalsForTile([done], attention: [done]), [])
        XCTAssertEqual(DashboardOverview.pickGoalsForTile([], attention: []), [])
    }

    // MARK: off track

    private let fullPlan = [
        MonthlyAllocation(month: "2031-03-01", amount: 100),
        MonthlyAllocation(month: "2031-04-01", amount: 100),
        MonthlyAllocation(month: "2031-05-01", amount: 100),
        MonthlyAllocation(month: "2031-08-01", amount: 500),
    ]

    func testOffTrackWhenPlannedBeforeThisMonthExceedsActual() {
        let g = goal(plan: fullPlan, actual: [MonthlyAllocation(month: "2031-03-01", amount: 100)])
        XCTAssertTrue(DashboardOverview.isGoalOffTrack(g, today: today))
    }

    func testNotOffTrackWhenActualCoversPlanIgnoringFuture() {
        let g = goal(plan: fullPlan, actual: [MonthlyAllocation(month: "2031-03-01", amount: 150), MonthlyAllocation(month: "2031-04-01", amount: 60)])
        XCTAssertFalse(DashboardOverview.isGoalOffTrack(g, today: today))
    }

    func testOffTrackIgnoresMonthInProgressAndNoPlan() {
        XCTAssertFalse(DashboardOverview.isGoalOffTrack(goal(plan: [MonthlyAllocation(month: "2031-05-31", amount: 1)]), today: today))
        XCTAssertTrue(DashboardOverview.isGoalOffTrack(goal(plan: [MonthlyAllocation(month: "2031-04-30", amount: 1)]), today: today))
        XCTAssertFalse(DashboardOverview.isGoalOffTrack(goal(plan: [MonthlyAllocation(month: "2031-06-01", amount: 1)]), today: today))
        XCTAssertFalse(DashboardOverview.isGoalOffTrack(goal(), today: today))
    }

    func testGoalsNeedingAttentionByPriority() {
        func behind(_ id: String, _ priority: Int, achieved: Bool = false) -> SavingsGoal {
            goal(id, priority: priority, achieved: achieved, plan: [MonthlyAllocation(month: "2031-01-01", amount: 100)])
        }
        let r = DashboardOverview.goalsNeedingAttention([behind("b", 2), behind("a", 1), behind("done", 1, achieved: true), goal("noplan")], today: today)
        XCTAssertEqual(r.map { $0.id }, ["a", "b"])
    }

    // MARK: todos

    private let todos: [TodoItem] = [
        todo("old", appointment: true, date: "2031-05-10"),
        todo("older", appointment: true, date: "2031-05-05"),
        todo("oldProg", appointment: true, date: "2031-05-11", status: "in progress"),
        todo("lateToday", appointment: true, date: "2031-05-15", time: "18:00", priority: "low"),
        todo("earlyToday", appointment: true, date: "2031-05-15", time: "08:00", priority: "low"),
        todo("progHigh", status: "in progress", priority: "high"),
        todo("progLow", status: "in progress", priority: "low"),
        todo("doneToday", appointment: true, date: "2031-05-15", status: "done"),
        todo("future", appointment: true, date: "2031-05-20"),
        todo("plain"),
    ]

    func testOverdueOldestFirst() {
        XCTAssertEqual(DashboardOverview.overdueTodos(todos, today: today).map { $0.id }, ["older", "old", "oldProg"])
    }

    func testOverdueEdgeCases() {
        XCTAssertEqual(DashboardOverview.overdueTodos([todo(appointment: true, date: "2031-05-15")], today: today).count, 0)
        XCTAssertEqual(DashboardOverview.overdueTodos([todo(appointment: false, date: "2031-04-01")], today: today).count, 0)
        XCTAssertEqual(DashboardOverview.overdueTodos([todo(appointment: true, date: "2031-04-01", status: "done")], today: today).count, 0)
        XCTAssertEqual(DashboardOverview.overdueTodos([todo(appointment: true), todo(appointment: true, date: "not-a-date")], today: today).count, 0)
    }

    func testInActionTodayByTimeThenInProgressByPriority() {
        XCTAssertEqual(DashboardOverview.todosInAction(todos, today: today).map { $0.id }, ["earlyToday", "lateToday", "progHigh", "progLow"])
    }

    func testInActionEmpty() {
        XCTAssertEqual(DashboardOverview.todosInAction([todo("p")], today: today), [])
    }

    // MARK: budget

    func testOverBudgetCategoriesWorstFirstOnlyWithLimit() {
        let s = [summary("A", 100, 101), summary("B", 100, 100), summary("C", 100, 150), summary("D", 0, 300)]
        XCTAssertEqual(DashboardOverview.overBudgetCategories(s), [OverBudgetCategory(category: "C", percent: 150), OverBudgetCategory(category: "A", percent: 101)])
    }

    func testBudgetStatus() {
        XCTAssertEqual(DashboardOverview.budgetStatus([]), BudgetStatus.none)
        XCTAssertEqual(DashboardOverview.budgetStatus([summary("A", 0, 0)]), BudgetStatus.none)
        XCTAssertEqual(DashboardOverview.budgetStatus([summary("A", 100, 100)]), .under)
        XCTAssertEqual(DashboardOverview.budgetStatus([summary("A", 100, 101)]), .over)
    }

    private let nameMap = ["Visa": "card", "Amex": "card", "Food": "monthly", "Gas": "monthly", "Misc": "gone"]
    private let groups = ExpenseGroups.defaultGroups

    func testGroupOverItsSummedLimit() {
        let out = DashboardOverview.overBudgetGroups([sum("Visa", 100, 100), sum("Amex", 100, 100.5)], nameToGroup: nameMap, groups: groups)
        XCTAssertEqual(out.count, 1)
        XCTAssertEqual(out[0].groupId, "card")
        XCTAssertEqual(out[0].name, "Credit card")
        XCTAssertEqual(out[0].percent, (200.5 / 200) * 100, accuracy: 1e-9)
    }

    func testGroupNotFlaggedWhenEqualOrBelow() {
        XCTAssertEqual(DashboardOverview.overBudgetGroups([sum("Visa", 100, 80), sum("Amex", 100, 80)], nameToGroup: nameMap, groups: groups), [])
        XCTAssertEqual(DashboardOverview.overBudgetGroups([sum("Visa", 100, 100), sum("Amex", 100, 100)], nameToGroup: nameMap, groups: groups), [])
    }

    func testGroupsExcludeNoLimitAndUnmapped() {
        let s = [sum("Visa", 0, 500), sum("Food", 100, 150), sum("Loose", 100, 500)]
        let out = DashboardOverview.overBudgetGroups(s, nameToGroup: nameMap, groups: groups)
        XCTAssertEqual(out.map { $0.groupId }, ["monthly"])
        XCTAssertEqual(out[0].percent, 150, accuracy: 1e-9)
    }

    func testUnknownGroupIdGoesToOtherSortedAndTranslated() {
        let s = [sum("Misc", 100, 120), sum("Visa", 100, 300)]
        let out = DashboardOverview.overBudgetGroups(s, nameToGroup: nameMap, groups: groups, nameOf: { "n:\($0.id)" })
        XCTAssertEqual(out.map { $0.groupId }, ["card", "other"])
        XCTAssertEqual(out.map { $0.name }, ["n:card", "n:other"])
        XCTAssertEqual(out[0].percent, 300, accuracy: 1e-9)
        XCTAssertEqual(out[1].percent, 120, accuracy: 1e-9)
    }

    func testChipsGroupsFirstAndCategoryNotRepeated() {
        let s = [sum("Visa", 100, 150), sum("Amex", 100, 100), sum("Food", 100, 120), sum("Loose", 100, 200)]
        let chips = DashboardOverview.overBudgetChips(s, nameToGroup: nameMap, groups: groups)
        XCTAssertEqual(chips.map { $0.key }, ["group:card", "group:monthly", "category:Loose"])
        let categoryLabels = chips.filter { $0.kind == .category }.map { $0.label }
        XCTAssertFalse(categoryLabels.contains("Visa"))
        XCTAssertFalse(categoryLabels.contains("Food"))
    }

    func testChipsFallBackToCategoriesWhenNotOrganised() {
        let s = [sum("A", 100, 101), sum("C", 100, 150)]
        let chips = DashboardOverview.overBudgetChips(s, nameToGroup: [:], groups: groups)
        XCTAssertEqual(chips, [
            OverBudgetChip(key: "category:C", label: "C", percent: 150, kind: .category),
            OverBudgetChip(key: "category:A", label: "A", percent: 101, kind: .category),
        ])
        XCTAssertEqual(DashboardOverview.overBudgetChips([], nameToGroup: nameMap, groups: groups), [])
    }

    func testClosestToLimit() {
        let list = [summary("Food", 100, 40), summary("Fun", 100, 95), summary("Gas", 0, 300), summary("Rent", 500, 70), summary("Misc", 50, 10)]
        XCTAssertEqual(DashboardOverview.closestToLimit(list).map { $0.category }, ["Fun", "Rent", "Food"])
        XCTAssertEqual(DashboardOverview.closestToLimit(list, max: 1), [OverBudgetCategory(category: "Fun", percent: 95)])
        XCTAssertEqual(DashboardOverview.closestToLimit(list, max: 0), [])
    }

    func testClosestToLimitTiesAlphabeticalAndEmpty() {
        XCTAssertEqual(DashboardOverview.closestToLimit([summary("B", 10, 50), summary("A", 10, 50)]).map { $0.category }, ["A", "B"])
        XCTAssertEqual(DashboardOverview.closestToLimit([]), [])
        XCTAssertEqual(DashboardOverview.closestToLimit([summary("A", 10, 80), summary("B", 10, 124)])[0], OverBudgetCategory(category: "B", percent: 124))
    }

    // MARK: steps and attention

    func testStepsProgress() {
        XCTAssertEqual(DashboardOverview.stepsProgress(steps: 5000, goal: 10000), StepsProgress(fraction: 0.5, reached: false))
        XCTAssertEqual(DashboardOverview.stepsProgress(steps: 12000, goal: 10000), StepsProgress(fraction: 1, reached: true))
        XCTAssertEqual(DashboardOverview.stepsProgress(steps: 0, goal: 10000), StepsProgress(fraction: 0, reached: false))
        XCTAssertEqual(DashboardOverview.stepsProgress(steps: 500, goal: 0), StepsProgress(fraction: 0, reached: false))
    }

    func testAttentionEmptyWhenNothingApplies() {
        XCTAssertEqual(DashboardOverview.buildAttention(emiDaysUntil: nil, overdueCount: 0), [])
        XCTAssertEqual(DashboardOverview.buildAttention(emiDaysUntil: 8, overdueCount: 0), [])
    }

    func testAttentionOrderEmiOverdueThenTodoOverdue() {
        XCTAssertEqual(DashboardOverview.buildAttention(emiDaysUntil: -3, overdueCount: 2), [
            AttentionItem(kind: .emiOverdue, tone: .bad, target: .loans, params: ["days": 3]),
            AttentionItem(kind: .todoOverdue, tone: .bad, target: .plannerAppointments, params: ["count": 2]),
        ])
    }

    func testAttentionEmiSoonToneWarnOrBadToday() {
        XCTAssertEqual(
            DashboardOverview.buildAttention(emiDaysUntil: 7, overdueCount: 0).first,
            AttentionItem(kind: .emiSoon, tone: .warn, target: .loans, params: ["days": 7])
        )
        let both = DashboardOverview.buildAttention(emiDaysUntil: 0, overdueCount: 1)
        XCTAssertEqual(both.map { $0.kind }, [.todoOverdue, .emiSoon])
        XCTAssertEqual(both.map { $0.tone }, [.bad, .bad])
    }
}
