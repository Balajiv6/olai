import XCTest
@testable import OlaiCore

// Mirrors client/src/utils/savingsPlan.test.ts and goalAchievement.test.ts (the oracle for every expectation).

private func goal(
    _ id: String = "g",
    title: String = "Car",
    target: Double = 1000,
    priority: Int = 0,
    achieved: Bool = false,
    saved: Double = 0,
    currency: String = "EUR",
    plan: [MonthlyAllocation] = [],
    actual: [MonthlyAllocation] = []
) -> SavingsGoal {
    SavingsGoal(id: id, title: title, targetAmount: target, priority: priority, isAchieved: achieved, remainingAmount: target, amountSavedSoFar: saved, currency: currency, monthlyPlan: plan, actualPlan: actual)
}

private func alloc(_ month: String, _ amount: Double) -> MonthlyAllocation {
    MonthlyAllocation(month: month, amount: amount)
}

final class SavingsPlanTests: XCTestCase {
    // Today for the month-first plan: 20 December 2026.
    private let today = LocalDate(year: 2026, month: 12, day: 20)

    private func g(_ id: String = "a", priority: Int = 1, title: String = "A", target: Double = 1000, saved: Double = 0, currency: String = "EUR", achieved: Bool = false, plan: [MonthlyAllocation] = [], actual: [MonthlyAllocation] = []) -> SavingsGoal {
        goal(id, title: title, target: target, priority: priority, achieved: achieved, saved: saved, currency: currency, plan: plan, actual: actual)
    }

    // MARK: goal month helpers

    func testGoalMonthRowsUnionSortedWithZeros() {
        let rows = SavingsPlan.goalMonthRows(goal(
            plan: [alloc("2030-03-01", 100), alloc("2030-01-01", 50)],
            actual: [alloc("2030-02-01", 20), alloc("2030-01-01", 50)]
        ))
        XCTAssertEqual(rows, [
            GoalMonthRow(month: "2030-01-01", planned: 50, actual: 50),
            GoalMonthRow(month: "2030-02-01", planned: 0, actual: 20),
            GoalMonthRow(month: "2030-03-01", planned: 100, actual: 0),
        ])
        XCTAssertEqual(SavingsPlan.goalMonthRows(goal()), [])
    }

    func testMonthStatus() {
        XCTAssertEqual(SavingsPlan.monthStatus(planned: 10, actual: 10), .done)
        XCTAssertEqual(SavingsPlan.monthStatus(planned: 10, actual: 12), .done)
        XCTAssertEqual(SavingsPlan.monthStatus(planned: 10, actual: 3), .partial)
        XCTAssertEqual(SavingsPlan.monthStatus(planned: 0, actual: 3), .partial)
        XCTAssertEqual(SavingsPlan.monthStatus(planned: 10, actual: 0), .pending)
        XCTAssertEqual(SavingsPlan.monthStatus(planned: 0, actual: 0), .pending)
    }

    func testSetGoalPlannedUpdatesOrAppends() {
        let base = goal(plan: [alloc("m1", 5)])
        XCTAssertEqual(SavingsPlan.setGoalPlanned(base, month: "m1", amount: 9).monthlyPlan, [alloc("m1", 9)])
        XCTAssertEqual(SavingsPlan.setGoalPlanned(base, month: "m2", amount: 7).monthlyPlan, [alloc("m1", 5), alloc("m2", 7)])
        XCTAssertEqual(SavingsPlan.setGoalPlanned(goal(), month: "m", amount: 1).monthlyPlan, [alloc("m", 1)])
    }

    func testSetGoalActualDerivesSavedRemainingAchieved() {
        var s = SavingsPlan.setGoalActual(goal(), month: "m1", amount: 400)
        XCTAssertEqual(s.amountSavedSoFar, 400, accuracy: 1e-9)
        XCTAssertEqual(s.remainingAmount, 600, accuracy: 1e-9)
        XCTAssertFalse(s.isAchieved)
        s = SavingsPlan.setGoalActual(s, month: "m2", amount: 700)
        XCTAssertEqual(s.amountSavedSoFar, 1100, accuracy: 1e-9)
        XCTAssertEqual(s.remainingAmount, 0, accuracy: 1e-9)
        XCTAssertTrue(s.isAchieved)
        s = SavingsPlan.setGoalActual(s, month: "m2", amount: 100)
        XCTAssertEqual(s.amountSavedSoFar, 500, accuracy: 1e-9)
        XCTAssertEqual(s.remainingAmount, 500, accuracy: 1e-9)
        XCTAssertFalse(s.isAchieved)
        XCTAssertEqual(SavingsPlan.setGoalActual(goal(), month: "m", amount: 5).actualPlan, [alloc("m", 5)])
    }

    func testRenameGoalMonthInBothPlans() {
        let r = SavingsPlan.renameGoalMonth(goal(plan: [alloc("a", 1)], actual: [alloc("a", 2), alloc("b", 3)]), from: "a", to: "z")
        XCTAssertEqual(r.monthlyPlan, [alloc("z", 1)])
        XCTAssertEqual(r.actualPlan, [alloc("z", 2), alloc("b", 3)])
    }

    func testAddGoalPlanMonthMatchesOnYearMonth() {
        let base = goal(plan: [alloc("2030-05-01T00:00:00.000Z", 5)])
        XCTAssertEqual(SavingsPlan.addGoalPlanMonth(base, monthIso: "2030-06-01T00:00:00.000Z", amount: 8).monthlyPlan.count, 2)
        XCTAssertEqual(SavingsPlan.addGoalPlanMonth(base, monthIso: "2030-05-15T00:00:00.000Z", amount: 9).monthlyPlan, [alloc("2030-05-01T00:00:00.000Z", 9)])
        XCTAssertEqual(SavingsPlan.addGoalPlanMonth(goal(), monthIso: "2030-06-01", amount: 1).monthlyPlan.count, 1)
    }

    func testRemoveGoalMonthFromBothPlans() {
        let r = SavingsPlan.removeGoalMonth(goal(plan: [alloc("a", 1), alloc("b", 1)], actual: [alloc("a", 2)]), month: "a")
        XCTAssertEqual(r.monthlyPlan, [alloc("b", 1)])
        XCTAssertEqual(r.actualPlan, [])
        XCTAssertEqual(SavingsPlan.removeGoalMonth(goal(), month: "a").monthlyPlan, [])
    }

    // MARK: capacity and month savings

    private var base: AppData {
        AppData(
            income: [
                Income(name: "A", salary: 3000, benefits: [Benefit(type: "Card", amount: 200)]),
                Income(name: "B", salary: 1000, benefits: [], foodCard: 50),
            ],
            expenses: [
                Expense(name: "Rent", amounts: ["p1": 1000], source: "salary"),
                Expense(name: "Food", amounts: ["p1": 300], source: "both"),
            ],
            expensePeriods: [ExpensePeriod(id: "p1", name: "P1")],
            activePeriodId: "p1",
            savingsGoals: [goal(plan: [alloc("2030-04-01T00:00:00.000Z", 500)], actual: [alloc("2030-04-01T00:00:00.000Z", 200)])],
            indiaExpenses: [RegionExpense(name: "Food", amount: 900)]
        )
    }

    func testCapacityIsIncomeMinusRegion1AndConvertedRegion2() {
        // income 3200 + 1050 = 4250; expenses 1300 + 900/90 = 1310
        XCTAssertEqual(SavingsPlan.monthlySavingsCapacity(base, rate: 90), 2940, accuracy: 1e-9)
    }

    func testCapacityNeverNegativeAndFallsBackToLastPeriod() {
        var noActive = base
        noActive.activePeriodId = ""
        XCTAssertEqual(SavingsPlan.monthlySavingsCapacity(noActive, rate: 90), 2940, accuracy: 1e-9)
        var noIncome = base
        noIncome.income = []
        XCTAssertEqual(SavingsPlan.monthlySavingsCapacity(noIncome, rate: 90), 0, accuracy: 1e-9)
        XCTAssertEqual(SavingsPlan.monthlySavingsCapacity(AppData(), rate: 90), 0, accuracy: 1e-9)
    }

    func testMonthSavingsUsesPlannedExpensesWithoutActuals() {
        let r = SavingsPlan.monthSavings(base, rate: 90, month: YearMonth(year: 2030, month: 4))
        XCTAssertEqual(r.planned, 500, accuracy: 1e-9)
        XCTAssertEqual(r.actual, 200, accuracy: 1e-9)
        XCTAssertEqual(r.leftForSavings, 2940, accuracy: 1e-9)
        XCTAssertTrue(r.achievable)
        XCTAssertEqual(r.difference, 300, accuracy: 1e-9)
        XCTAssertFalse(r.planAchieved)
    }

    func testMonthSavingsUsesActualExpensesWhenEntered() {
        var data = base
        data.actualExpenses = [ActualExpense(name: "Rent", planned: 1000, actual: 4000, month: "April 2030")]
        let r = SavingsPlan.monthSavings(data, rate: 90, month: YearMonth(year: 2030, month: 4))
        XCTAssertEqual(r.leftForSavings, 250, accuracy: 1e-9)
        XCTAssertFalse(r.achievable)
    }

    func testMonthSavingsPlanAchievedAndEmptyMonths() {
        var data = base
        data.savingsGoals = [goal(plan: [alloc("2030-04-01T00:00:00.000Z", 100)], actual: [alloc("2030-04-01T00:00:00.000Z", 150)])]
        XCTAssertTrue(SavingsPlan.monthSavings(data, rate: 90, month: YearMonth(year: 2030, month: 4)).planAchieved)
        let none = SavingsPlan.monthSavings(base, rate: 90, month: YearMonth(year: 2031, month: 1))
        XCTAssertEqual(none.planned, 0, accuracy: 1e-9)
        XCTAssertEqual(none.actual, 0, accuracy: 1e-9)
        XCTAssertFalse(none.planAchieved)
        XCTAssertTrue(none.achievable)
        XCTAssertEqual(SavingsPlan.monthSavings(AppData(), rate: 90, month: YearMonth(year: 2030, month: 4)).leftForSavings, 0, accuracy: 1e-9)
    }

    // MARK: outlook and projection

    func testOutlookAchieved() {
        XCTAssertEqual(SavingsPlan.goalOutlook(goal(achieved: true)), .achieved)
    }

    func testOutlookByMonth() {
        let s = goal(target: 100, saved: 20, plan: [alloc("2030-01-01", 50), alloc("2030-02-01", 50)])
        XCTAssertEqual(SavingsPlan.goalOutlook(s), .by(month: "2030-02-01", amount: 120))
    }

    func testOutlookNoPlanAndShortfall() {
        XCTAssertEqual(SavingsPlan.goalOutlook(goal()), .noPlan)
        let s = goal(target: 1000, saved: 100, plan: [alloc("2030-01-01", 200)])
        XCTAssertEqual(SavingsPlan.goalOutlook(s), .short(shortfall: 700))
    }

    private func m(_ ym: String) -> String { "\(ym)-15T12:00:00.000Z" }

    func testProjectCountsUnfulfilledPartOfPartialMonth() {
        let r = SavingsPlan.projectGoal(goal(target: 1300, saved: 600, plan: [alloc(m("2027-03"), 1300)], actual: [alloc(m("2027-03"), 600)]))
        XCTAssertEqual(r.achievementMonth, m("2027-03"))
        XCTAssertEqual(r.achievementAmount, 1300, accuracy: 1e-9)
        XCTAssertEqual(r.shortfall, 0, accuracy: 1e-9)
    }

    func testProjectDoesNotDoubleCountFullyMetMonth() {
        let r = SavingsPlan.projectGoal(goal(
            target: 2000, saved: 1000,
            plan: [alloc(m("2026-11"), 1000), alloc(m("2026-12"), 1000)],
            actual: [alloc(m("2026-11"), 1000)]
        ))
        XCTAssertEqual(r.achievementMonth, m("2026-12"))
        XCTAssertEqual(r.plannedRemaining, 1000, accuracy: 1e-9)
    }

    func testProjectShortfallAndNoPlanAndActualAbovePlan() {
        let short = SavingsPlan.projectGoal(goal(target: 54000, saved: 0, plan: [alloc(m("2027-04"), 15400)]))
        XCTAssertNil(short.achievementMonth)
        XCTAssertEqual(short.shortfall, 38600, accuracy: 1e-9)
        XCTAssertTrue(short.hasPlan)

        let noPlan = SavingsPlan.projectGoal(goal(target: 500, saved: 100))
        XCTAssertFalse(noPlan.hasPlan)
        XCTAssertEqual(noPlan.shortfall, 400, accuracy: 1e-9)
        XCTAssertNil(noPlan.achievementMonth)

        let over = SavingsPlan.projectGoal(goal(target: 1000, saved: 900, plan: [alloc(m("2027-01"), 500)], actual: [alloc(m("2027-01"), 900)]))
        XCTAssertEqual(over.plannedRemaining, 0, accuracy: 1e-9)
        XCTAssertEqual(over.shortfall, 100, accuracy: 1e-9)
    }

    // MARK: month-first plan

    func testRelationAndAddMonthsAcrossYears() {
        XCTAssertEqual(SavingsPlan.relation(ofYm: "2026-11", today: today), .past)
        XCTAssertEqual(SavingsPlan.relation(ofYm: "2026-12", today: today), .current)
        XCTAssertEqual(SavingsPlan.relation(ofYm: "2027-01", today: today), .future)
        XCTAssertEqual(SavingsPlan.addMonths("2026-12", 1), "2027-01")
        XCTAssertEqual(SavingsPlan.addMonths("2027-01", -1), "2026-12")
        XCTAssertEqual(SavingsPlan.addMonths("2026-03", -14), "2025-01")
    }

    func testPlanStatusMatrix() {
        func kind(_ p: Double, _ a: Double, _ r: PlanRelation, _ done: Bool = false) -> PlanStatusKind {
            SavingsPlan.planStatus(planned: p, actual: a, relation: r, goalAchieved: done).kind
        }
        XCTAssertEqual(kind(0, 0, .past), PlanStatusKind.none)
        XCTAssertEqual(kind(0, 0, .future), PlanStatusKind.none)
        XCTAssertEqual(kind(100, 0, .future), .planned)
        XCTAssertEqual(kind(100, 100, .future), .onPlan)
        XCTAssertEqual(kind(100, 150, .future), .ahead)
        XCTAssertEqual(kind(100, 40, .future), .planned)
        XCTAssertEqual(SavingsPlan.planStatus(planned: 100, actual: 40, relation: .current), PlanStatus(kind: .toGo, diff: -60))
        XCTAssertEqual(kind(100, 0, .current), .toGo)
        XCTAssertEqual(kind(100, 100, .current), .onPlan)
        XCTAssertEqual(SavingsPlan.planStatus(planned: 100, actual: 120, relation: .current), PlanStatus(kind: .ahead, diff: 20))
        XCTAssertEqual(SavingsPlan.planStatus(planned: 100, actual: 40, relation: .past), PlanStatus(kind: .behind, diff: -60))
        XCTAssertEqual(kind(100, 0, .past), .behind)
        XCTAssertEqual(kind(100, 100, .past), .onPlan)
        XCTAssertEqual(SavingsPlan.planStatus(planned: 0, actual: 30, relation: .past), PlanStatus(kind: .ahead, diff: 30))
    }

    func testPlanStatusRoundsToCentsAndCompletedGoals() {
        let s = SavingsPlan.planStatus(planned: 0.3, actual: 0.1 + 0.2, relation: .past)
        XCTAssertEqual(s.kind, .onPlan)
        XCTAssertEqual(s.diff, 0, accuracy: 1e-12)
        XCTAssertEqual(SavingsPlan.planStatus(planned: 100, actual: 40, relation: .past, goalAchieved: true).kind, .completed)
        XCTAssertEqual(SavingsPlan.planStatus(planned: 100, actual: 0, relation: .future, goalAchieved: true).kind, .completed)
        XCTAssertEqual(SavingsPlan.planStatus(planned: 100, actual: 100, relation: .past, goalAchieved: true).kind, .onPlan)
    }

    func testGridIsSixteenMonthsAcrossYearChange() {
        let cells = SavingsPlan.buildMonthPlanGrid([], today: today)
        XCTAssertEqual(cells.count, 16)
        XCTAssertEqual(cells[0].ym, "2026-09")
        XCTAssertEqual(cells[3].ym, "2026-12")
        XCTAssertEqual(cells[3].relation, .current)
        XCTAssertEqual(cells[4].ym, "2027-01")
        XCTAssertEqual(cells[4].relation, .future)
        XCTAssertTrue(cells[4].showYear)
        XCTAssertEqual(cells[15].ym, "2027-12")
        XCTAssertTrue(cells[0].showYear)
        XCTAssertFalse(cells[1].showYear)
        XCTAssertEqual(cells[0].iso, "2026-09-01")
    }

    func testGridShiftsByPagerSteps() {
        XCTAssertEqual(SavingsPlan.buildMonthPlanGrid([], today: today, shift: 12)[0].ym, "2027-09")
        XCTAssertEqual(SavingsPlan.buildMonthPlanGrid([], today: today, shift: -12)[0].ym, "2025-09")
    }

    func testGridSumsFillsOverflowCountsAndLegacyIsoStrings() {
        let goals = [
            g(plan: [alloc("2026-11-01T00:00:00.000Z", 100), alloc("2026-12-01", 200)], actual: [alloc("2026-11-15T10:00:00", 150)]),
            g("b", plan: [alloc("2026-12-01", 50)], actual: [alloc("2026-12-01", 50)]),
        ]
        let cells = SavingsPlan.buildMonthPlanGrid(goals, today: today)
        guard let nov = cells.first(where: { $0.ym == "2026-11" }),
              let dec = cells.first(where: { $0.ym == "2026-12" }),
              let empty = cells.first(where: { $0.ym == "2027-05" }) else { return XCTFail("cells") }
        XCTAssertEqual(nov.planned, 100, accuracy: 1e-9)
        XCTAssertEqual(nov.actual, 150, accuracy: 1e-9)
        XCTAssertTrue(nov.overflow)
        XCTAssertEqual(nov.fill, 1, accuracy: 1e-9)
        XCTAssertEqual(nov.goalCount, 1)
        XCTAssertEqual(nov.status.kind, .ahead)
        XCTAssertEqual(dec.planned, 250, accuracy: 1e-9)
        XCTAssertEqual(dec.actual, 50, accuracy: 1e-9)
        XCTAssertEqual(dec.diff, -200, accuracy: 1e-9)
        XCTAssertEqual(dec.goalCount, 2)
        XCTAssertEqual(dec.fill, 0.2, accuracy: 1e-9)
        XCTAssertEqual(dec.status.kind, .toGo)
        XCTAssertEqual(empty.planned, 0, accuracy: 1e-9)
        XCTAssertEqual(empty.fill, 0, accuracy: 1e-9)
        XCTAssertEqual(empty.goalCount, 0)
        XCTAssertEqual(empty.status.kind, PlanStatusKind.none)
    }

    func testGridConvertsCurrenciesWithToBase() {
        let goals = [
            g(currency: "INR", plan: [alloc("2027-01-01", 1000)]),
            g("b", currency: "EUR", plan: [alloc("2027-01-01", 10)]),
        ]
        let cells = SavingsPlan.buildMonthPlanGrid(goals, today: today, toBase: { n, c in c == "INR" ? n / 100 : n })
        XCTAssertEqual(cells.first(where: { $0.ym == "2027-01" })?.planned ?? .nan, 20, accuracy: 1e-9)
    }

    func testGridExcludesAchievedGoalsFuturePlanButKeepsPast() {
        let done = g(achieved: true, plan: [alloc("2026-10-01", 100), alloc("2027-02-01", 100)], actual: [alloc("2026-10-01", 100)])
        let cells = SavingsPlan.buildMonthPlanGrid([done], today: today)
        XCTAssertEqual(cells.first(where: { $0.ym == "2027-02" })?.planned ?? .nan, 0, accuracy: 1e-9)
        XCTAssertEqual(cells.first(where: { $0.ym == "2027-02" })?.goalCount, 0)
        XCTAssertEqual(cells.first(where: { $0.ym == "2026-10" })?.planned ?? .nan, 100, accuracy: 1e-9)
        XCTAssertEqual(cells.first(where: { $0.ym == "2026-10" })?.actual ?? .nan, 100, accuracy: 1e-9)
    }

    func testMonthGoalLinesSortedByPriority() {
        let lines = SavingsPlan.monthGoalLines([
            g("x", priority: 5, title: "X", plan: [alloc("2026-12-01", 100)], actual: [alloc("2026-12-01", 30)]),
            g("y", priority: 1, title: "Y"),
        ], ym: "2026-12", today: today)
        XCTAssertEqual(lines.map { $0.goalId }, ["y", "x"])
        XCTAssertEqual(lines[1].planned, 100, accuracy: 1e-9)
        XCTAssertEqual(lines[1].actual, 30, accuracy: 1e-9)
        XCTAssertEqual(lines[1].remaining, 70, accuracy: 1e-9)
        XCTAssertEqual(lines[1].status.kind, .toGo)
        XCTAssertEqual(lines[0].status.kind, PlanStatusKind.none)
    }

    func testGoalMonthCellsRange() {
        XCTAssertEqual(SavingsPlan.goalMonthCells(g(), today: today), [])
        let a = SavingsPlan.goalMonthCells(g(plan: [alloc("2026-12-01", 10)]), today: today)
        XCTAssertEqual(a.first?.ym, "2026-09")
        XCTAssertEqual(a.count, 6)
        let b = SavingsPlan.goalMonthCells(g(plan: [alloc("2026-05-01", 10), alloc("2027-06-01", 10)]), today: today)
        XCTAssertEqual(b.first?.ym, "2026-05")
        XCTAssertEqual(b.last?.ym, "2027-06")
        let c = SavingsPlan.goalMonthCells(g(achieved: true, plan: [alloc("2027-01-01", 10)]), today: today)
        XCTAssertEqual(c.first(where: { $0.ym == "2027-01" })?.status.kind, .completed)
    }

    func testHeroModelCurrentNextAndTotals() {
        let m = SavingsPlan.savingsHeroModel([
            g(target: 1000, saved: 300, plan: [alloc("2026-12-01", 100), alloc("2027-01-01", 120)]),
            g("b", target: 5000, saved: 1000, currency: "INR"),
        ], today: today, toBase: { n, c in c == "INR" ? n / 100 : n })
        XCTAssertEqual(m.current.ym, "2026-12")
        XCTAssertEqual(m.next.ym, "2027-01")
        XCTAssertEqual(m.next.planned, 120, accuracy: 1e-9)
        XCTAssertEqual(m.totalSaved, 310, accuracy: 1e-9)
        XCTAssertEqual(m.totalTarget, 1050, accuracy: 1e-9)
        XCTAssertTrue(m.hasPlan)
        XCTAssertFalse(SavingsPlan.savingsHeroModel([g()], today: today).hasPlan)
    }

    func testSetGoalPlannedYmAndActualYm() {
        let b = g(plan: [alloc("2026-12-01T00:00:00", 10)])
        let upd = SavingsPlan.setGoalPlannedYm(b, ym: "2026-12", amount: 40)
        XCTAssertEqual(upd.monthlyPlan, [alloc("2026-12-01T00:00:00", 40)])
        let added = SavingsPlan.setGoalPlannedYm(b, ym: "2027-02", amount: 5)
        XCTAssertEqual(added.monthlyPlan.count, 2)
        XCTAssertEqual(added.monthlyPlan[1].month, "2027-02-01")
        let act = SavingsPlan.setGoalActualYm(b, ym: "2026-12", amount: 300)
        XCTAssertEqual(act.amountSavedSoFar, 300, accuracy: 1e-9)
        XCTAssertEqual(act.remainingAmount, 700, accuracy: 1e-9)
        XCTAssertFalse(act.isAchieved)
        XCTAssertEqual(b.monthlyPlan[0].amount, 10)
    }

    // Quick save ADDS to the month's existing actual; the Month SET path (setGoalActualYm) replaces it.
    func testQuickSaveIsAdditiveWhileSetReplaces() {
        let goals = [
            g(target: 100, actual: [alloc("2026-12-01T00:00:00", 30)]),
            g("b", target: 100),
        ]
        let out = SavingsPlan.applyQuickSave(goals, ym: "2026-12", entries: [QuickSaveEntry(goalId: "a", amount: 70), QuickSaveEntry(goalId: "b", amount: 0)])
        XCTAssertEqual(out[0].actualPlan, [alloc("2026-12-01T00:00:00", 100)])
        XCTAssertEqual(out[0].amountSavedSoFar, 100, accuracy: 1e-9)
        XCTAssertTrue(out[0].isAchieved)
        XCTAssertEqual(out[0].remainingAmount, 0, accuracy: 1e-9)
        XCTAssertEqual(out[1], goals[1])
        XCTAssertEqual(goals[0].actualPlan, [alloc("2026-12-01T00:00:00", 30)])

        let twice = SavingsPlan.applyQuickSave(out, ym: "2026-12", entries: [QuickSaveEntry(goalId: "b", amount: 10), QuickSaveEntry(goalId: "b", amount: 5.1)])
        XCTAssertEqual(twice[1].actualPlan.count, 1)
        XCTAssertEqual(twice[1].actualPlan[0].amount, 15.1, accuracy: 1e-9)

        // SET replaces: 30 existing, set to 70 gives 70 (not 100).
        let set = SavingsPlan.setGoalActualYm(goals[0], ym: "2026-12", amount: 70)
        XCTAssertEqual(set.actualPlan, [alloc("2026-12-01T00:00:00", 70)])
        XCTAssertEqual(set.amountSavedSoFar, 70, accuracy: 1e-9)
    }

    func testEvenPlanSumsExactlyWithRemainderOnLastMonth() {
        let plan = SavingsPlan.evenPlan(remaining: 100, startYm: "2026-12", months: 3)
        XCTAssertEqual(plan.map { $0.ym }, ["2026-12", "2027-01", "2027-02"])
        XCTAssertEqual(plan.map { $0.amount }, [33.33, 33.33, 33.34])
        XCTAssertEqual(plan.reduce(0) { $0 + Int(($1.amount * 100).rounded()) }, 10000)
        XCTAssertEqual(SavingsPlan.evenPlan(remaining: 0, startYm: "2026-12", months: 3), [])
        XCTAssertEqual(SavingsPlan.evenPlan(remaining: 100, startYm: "2026-12", months: 0), [])
        XCTAssertEqual(SavingsPlan.evenPlan(remaining: 10, startYm: "2026-12", months: 1), [EvenPlanEntry(ym: "2026-12", amount: 10)])
    }

    func testToBaseAmount() {
        XCTAssertEqual(CurrencyConverter.toBaseAmount(900, from: "INR", rate: 90, baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), 10, accuracy: 1e-9)
        XCTAssertEqual(CurrencyConverter.toBaseAmount(900, from: "EUR", rate: 90, baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), 900, accuracy: 1e-9)
        XCTAssertEqual(CurrencyConverter.toBaseAmount(900, from: "USD", rate: 90, baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), 900, accuracy: 1e-9)
        XCTAssertEqual(CurrencyConverter.toBaseAmount(900, from: "INR", rate: 0, baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), 900, accuracy: 1e-9)
    }
}
