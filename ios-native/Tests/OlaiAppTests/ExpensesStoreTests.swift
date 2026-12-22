import XCTest
import OlaiCore
@testable import Olai

/// App-level logic of the Expenses v9 / Dashboard v7 / Savings v10 screens (the maths itself is tested in
/// OlaiCoreTests).
@MainActor
final class ExpensesStoreTests: XCTestCase {
    /// 15 December 2026, noon local time.
    private var now: Date {
        Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 15, hour: 12)) ?? Date()
    }

    private func makeStore() -> AppStore {
        AppStore(persistence: nil, now: now)
    }

    func testSaveNewExpenseWritesPlanGroupAndActualWithEnglishMonthKey() {
        let store = makeStore()
        store.saveExpense(ExpenseDraft(
            originalName: nil, name: "Rent", planned: 800, plannedRegion2: nil, actual: 750, groupId: "monthly"
        ))

        XCTAssertEqual(store.data.expenses.count, 1)
        XCTAssertEqual(store.data.expenses.first?.groupId, "monthly")
        XCTAssertEqual(ExpenseMonths.plannedAmount(store.data.expenses[0]), 800)
        XCTAssertEqual(store.data.actualExpenses.first?.month, "December 2026")
        XCTAssertEqual(store.data.actualExpenses.first?.actual, 750)

        let rows = store.selectedMonthRows
        XCTAssertEqual(rows.count, 1)
        XCTAssertEqual(rows.first?.planned, 800)
        XCTAssertEqual(rows.first?.actual, 750)
    }

    func testEditingAnExpenseRenamesItsActualsAndKeepsOneRow() {
        let store = makeStore()
        store.saveExpense(ExpenseDraft(originalName: nil, name: "Gym", planned: 30, plannedRegion2: nil, actual: 30, groupId: "monthly"))
        store.saveExpense(ExpenseDraft(originalName: "Gym", name: "Fitness club", planned: 35, plannedRegion2: nil, actual: 35, groupId: "monthly"))

        XCTAssertEqual(store.data.expenses.map { $0.name }, ["Fitness club"])
        XCTAssertEqual(store.data.actualExpenses.map { $0.name }, ["Fitness club"])
        XCTAssertEqual(store.selectedMonthRows.first?.planned, 35)
        XCTAssertEqual(store.selectedMonthRows.first?.actual, 35)
    }

    func testClearingTheActualMakesTheRowNotEntered() {
        let store = makeStore()
        store.saveExpense(ExpenseDraft(originalName: nil, name: "Phone", planned: 20, plannedRegion2: nil, actual: 20, groupId: "monthly"))
        store.saveExpense(ExpenseDraft(originalName: "Phone", name: "Phone", planned: 20, plannedRegion2: nil, actual: nil, groupId: "monthly"))
        XCTAssertNil(store.selectedMonthRows.first?.actual)
    }

    func testDeleteRemovesPlanAndAllActuals() {
        let store = makeStore()
        store.saveExpense(ExpenseDraft(originalName: nil, name: "Phone", planned: 20, plannedRegion2: nil, actual: 20, groupId: "monthly"))
        store.deleteExpense(named: "Phone")
        XCTAssertTrue(store.data.expenses.isEmpty)
        XCTAssertTrue(store.data.actualExpenses.isEmpty)
    }

    func testDuplicateNamesAreDetected() {
        let store = makeStore()
        store.saveExpense(ExpenseDraft(originalName: nil, name: "Phone", planned: 20, plannedRegion2: nil, actual: nil, groupId: "monthly"))
        XCTAssertTrue(store.isDuplicateExpenseName("Phone", original: nil))
        XCTAssertFalse(store.isDuplicateExpenseName("Phone", original: "Phone"))
        XCTAssertFalse(store.isDuplicateExpenseName("Water", original: nil))
    }

    func testOrphanActualsAreAdoptedAsPlannedExpenses() {
        let store = makeStore()
        store.data.actualExpenses = [ActualExpense(name: "Old rent", planned: 400, actual: 380, month: "November 2026")]
        XCTAssertTrue(store.adoptOrphanActuals())
        XCTAssertEqual(store.data.expenses.map { $0.name }, ["Old rent"])
        XCTAssertFalse(store.adoptOrphanActuals(), "a second run must not add it again")
        XCTAssertEqual(store.monthRows(for: YearMonth(year: 2026, month: 11)).first?.actual, 380)
    }

    func testGroupStatusesUseTheDueDay() {
        let store = makeStore()
        store.data.expenses = [
            Expense(name: "Rent", amounts: ["default": 500], groupId: "monthly"),
            Expense(name: "Water", amounts: ["default": 40], groupId: "monthly"),
            Expense(name: "Gym", amounts: ["default": 30], groupId: "monthly"),
        ]
        store.data.actualExpenses = [
            ActualExpense(name: "Rent", planned: 500, actual: 600, month: "December 2026"),
            ActualExpense(name: "Gym", planned: 30, actual: 30, month: "December 2026"),
        ]
        let groups = store.groupRows(region: .all)
        XCTAssertEqual(groups.count, 1)
        let statuses = groups[0].statuses
        XCTAssertEqual(statuses["Rent"], .over)
        // Today is the 15th, after the default due day (10): nothing entered = overdue.
        XCTAssertEqual(statuses["Water"], .overdue)
        XCTAssertEqual(statuses["Gym"], .onTrack)
        XCTAssertEqual(groups[0].status.attention, 2)
        XCTAssertEqual(groups[0].status.total, 3)
    }

    func testFutureMonthsAreNeverOverdue() {
        let store = makeStore()
        store.data.expenses = [Expense(name: "Water", amounts: ["default": 40], groupId: "monthly")]
        store.selectMonth(YearMonth(year: 2027, month: 2))
        XCTAssertEqual(store.groupRows(region: .all).first?.statuses["Water"], .notEntered)
    }

    func testMonthNavigationStopsTwelveMonthsAfterTheCurrentMonth() {
        let store = makeStore()
        store.selectMonth(YearMonth(year: 2040, month: 1))
        XCTAssertEqual(store.selectedMonth, YearMonth(year: 2027, month: 12))
        store.stepMonth(by: 1)
        XCTAssertEqual(store.selectedMonth, YearMonth(year: 2027, month: 12))
        store.stepMonth(by: -1)
        XCTAssertEqual(store.selectedMonth, YearMonth(year: 2027, month: 11))
    }

    func testAcceptAllSuggestionsAndUndo() {
        let store = makeStore()
        store.data.expenses = [
            Expense(name: "Groceries", amounts: ["default": 300]),
            Expense(name: "Visa card", amounts: ["default": 100]),
        ]
        XCTAssertTrue(store.needsOrganise)

        store.acceptAllSuggestions()
        XCTAssertFalse(store.needsOrganise)
        XCTAssertEqual(store.data.expenses.first(where: { $0.name == "Groceries" })?.groupId, "monthly")
        XCTAssertEqual(store.data.expenses.first(where: { $0.name == "Visa card" })?.groupId, "card")
        XCTAssertEqual(store.data.settings.expenseGroupsMigrated, true)
        XCTAssertNotNil(store.organiseUndo)

        store.undoOrganise()
        XCTAssertNil(store.data.expenses.first?.groupId)
        XCTAssertNil(store.organiseUndo)
        XCTAssertTrue(store.needsOrganise)
    }

    func testDismissingForGoodHidesTheBanner() {
        let store = makeStore()
        store.data.expenses = [Expense(name: "Groceries", amounts: ["default": 300])]
        store.dismissOrganiseForGood()
        XCTAssertFalse(store.needsOrganise)
    }

    func testDeletingAGroupMovesItsExpensesToOther() {
        let store = makeStore()
        store.addGroup(name: "Taxes", color: "bad", icon: "bank")
        guard let taxes = store.expenseGroups.first(where: { $0.name == "Taxes" }) else {
            return XCTFail("group was not added")
        }
        store.data.expenses = [Expense(name: "Income tax", amounts: ["default": 100], groupId: taxes.id)]
        XCTAssertEqual(store.expenseCount(inGroup: taxes.id), 1)

        store.deleteGroup(id: taxes.id)
        XCTAssertNil(store.expenseGroups.first(where: { $0.id == taxes.id }))
        XCTAssertEqual(store.data.expenses.first?.groupId, ExpenseGroups.otherGroupId)

        store.deleteGroup(id: ExpenseGroups.otherGroupId)
        XCTAssertNotNil(store.expenseGroups.first(where: { $0.id == ExpenseGroups.otherGroupId }), "Other cannot be deleted")
    }

    func testRenamingAGroupClearsItsLocalisedKey() {
        let store = makeStore()
        store.renameGroup(id: "monthly", to: "Everyday")
        let group = store.expenseGroups.first(where: { $0.id == "monthly" })
        XCTAssertEqual(group?.name, "Everyday")
        XCTAssertNil(group?.nameKey)
        XCTAssertEqual(store.groupName(group ?? ExpenseGroup()), "Everyday")
    }
}

@MainActor
final class DashboardModelTests: XCTestCase {
    private let today = LocalDate(year: 2026, month: 12, day: 15)

    private func model(_ data: AppData) -> DashboardModel {
        DashboardModel.build(data: data, today: today, month: today.yearMonth, groupName: { $0.name })
    }

    func testEmptyDataIsAllClearWithNoBudget() {
        let result = model(AppData.empty())
        XCTAssertFalse(result.hasAttention)
        XCTAssertEqual(result.budgetStatus, .none)
        XCTAssertTrue(result.inAction.isEmpty)
        XCTAssertFalse(result.goalsNeedAttention)
        XCTAssertEqual(result.stepGoal, FitnessConstants.dailyStepGoal)
        XCTAssertFalse(result.stepsProgress.reached)
    }

    func testOverdueAppointmentCreatesAnAttentionRow() {
        var data = AppData.empty()
        data.todos = [TodoItem(id: "a", name: "Dentist", isAppointment: true, appointmentDate: "2026-12-10")]
        let result = model(data)
        XCTAssertEqual(result.attention.map { $0.kind }, [.todoOverdue])
        XCTAssertEqual(result.attention.first?.params["count"], 1)
    }

    func testInProgressTaskIsInActionNotOverdue() {
        var data = AppData.empty()
        data.todos = [TodoItem(id: "t", name: "Write report", status: "in progress")]
        let result = model(data)
        XCTAssertEqual(result.inAction.map { $0.id }, ["t"])
        XCTAssertFalse(result.hasAttention)
    }

    func testBudgetOverShowsChipsAndPromotesTheTile() {
        var data = AppData.empty()
        data.budgetLimits = [BudgetLimit(id: "b1", category: "Groceries", monthlyLimit: 100)]
        data.actualExpenses = [ActualExpense(name: "Groceries", planned: 100, actual: 150, month: "December 2026")]
        let result = model(data)
        XCTAssertEqual(result.budgetStatus, .over)
        XCTAssertTrue(result.isBudgetOver)
        XCTAssertEqual(result.overBudgetChips.first?.label, "Groceries")
    }

    func testBudgetUnderWhenLimitsAreRespected() {
        var data = AppData.empty()
        data.budgetLimits = [BudgetLimit(id: "b1", category: "Groceries", monthlyLimit: 100)]
        data.actualExpenses = [ActualExpense(name: "Groceries", planned: 100, actual: 50, month: "December 2026")]
        XCTAssertEqual(model(data).budgetStatus, .under)
    }

    func testStepsUseTheConfiguredGoal() {
        var data = AppData.empty()
        data.settings.fitness = FitnessPrefs(targets: FitnessTargets(stepsPerDay: 5000))
        data.fitnessLog = ["2026-12-15": FitnessDayLog(steps: 6000)]
        let result = model(data)
        XCTAssertEqual(result.steps, 6000)
        XCTAssertEqual(result.stepGoal, 5000)
        XCTAssertTrue(result.stepsProgress.reached)
    }
}

final class SavingsTextTests: XCTestCase {
    private let format: (Double) -> String = { String(Int($0)) }

    private func status(_ planned: Double, _ actual: Double, _ relation: PlanRelation) -> PlanStatus {
        SavingsPlan.planStatus(planned: planned, actual: actual, relation: relation)
    }

    func testStatusWords() {
        XCTAssertEqual(SavingsText.long(status(300, 150, .past), format: format), "Behind by 150")
        XCTAssertEqual(SavingsText.long(status(100, 120, .past), format: format), "Ahead by 20")
        XCTAssertEqual(SavingsText.long(status(300, 150, .current), format: format), "150 to go")
        XCTAssertEqual(SavingsText.long(status(100, 100, .past), format: format), "On plan")
        XCTAssertEqual(SavingsText.long(status(0, 0, .past), format: format), "No plan yet")
        XCTAssertEqual(SavingsText.long(status(100, 0, .future), format: format), "Planned")
    }

    func testCaptionAlwaysCarriesWordsOrNumbersNotColourOnly() {
        let behind = SavingsText.caption(status(300, 150, .past), compact: { String(Int($0)) })
        XCTAssertEqual(behind.text, "-150")
        XCTAssertFalse(behind.symbol.isEmpty)
        let planned = SavingsText.caption(status(100, 0, .future), compact: { String(Int($0)) })
        XCTAssertEqual(planned.text, "Planned")
    }
}
