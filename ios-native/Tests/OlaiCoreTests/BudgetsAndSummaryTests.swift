import XCTest
import OlaiCore

final class BudgetsTests: XCTestCase {
    func testBuildsPerCategorySummariesFromTheRequestedMonthOnly() throws {
        let result = Budgets.buildSummaries(
            budgetLimits: [
                BudgetLimit(id: "1", category: "Rent", monthlyLimit: 1200),
                BudgetLimit(id: "2", category: "Groceries", monthlyLimit: 400),
            ],
            actualExpenses: [
                ActualExpense(name: "Rent", planned: 1200, actual: 1150, month: "April 2026"),
                ActualExpense(name: "Groceries", planned: 300, actual: 320, month: "April 2026"),
                ActualExpense(name: "Groceries", planned: 100, actual: 20, month: "April 2026"),
                ActualExpense(name: "Rent", planned: 1200, actual: 1100, month: "March 2026"),
            ],
            month: "April 2026"
        )

        XCTAssertEqual(result.map { $0.category }, ["Rent", "Groceries"])
        let rent = try XCTUnwrap(result.first)
        XCTAssertEqual(rent.actualSpent, 1150)
        XCTAssertEqual(rent.percentSpent, 96)
        XCTAssertEqual(rent.thresholdReached, 80)
        XCTAssertEqual(rent.tone, .warning)
        XCTAssertEqual(rent.remainingAmount, 50)

        let groceries = try XCTUnwrap(result.last)
        XCTAssertEqual(groceries.actualSpent, 340)
        XCTAssertEqual(groceries.percentSpent, 85)
        XCTAssertEqual(groceries.tone, .warning)
    }

    func testToneThresholds() {
        func tone(forSpent spent: Double) -> (BudgetTone, Int, Int) {
            let summary = Budgets.buildSummaries(
                budgetLimits: [BudgetLimit(id: "b", category: "Fun", monthlyLimit: 100)],
                actualExpenses: [ActualExpense(name: "Fun", planned: 0, actual: spent, month: "May 2026")],
                month: "May 2026"
            )[0]
            return (summary.tone, summary.thresholdReached, summary.percentSpent)
        }

        XCTAssertEqual(tone(forSpent: 79).0, .normal)
        XCTAssertEqual(tone(forSpent: 79).1, 0)
        XCTAssertEqual(tone(forSpent: 80).0, .warning)
        XCTAssertEqual(tone(forSpent: 80).1, 80)
        XCTAssertEqual(tone(forSpent: 99).0, .warning)
        XCTAssertEqual(tone(forSpent: 100).0, .danger)
        XCTAssertEqual(tone(forSpent: 100).1, 100)
        XCTAssertEqual(tone(forSpent: 250).0, .danger)
        XCTAssertEqual(tone(forSpent: 250).2, 250)
    }

    func testPercentIsRounded() {
        let summary = Budgets.buildSummaries(
            budgetLimits: [BudgetLimit(id: "b", category: "Fun", monthlyLimit: 300)],
            actualExpenses: [ActualExpense(name: "Fun", planned: 0, actual: 100, month: "May 2026")],
            month: "May 2026"
        )[0]
        XCTAssertEqual(summary.percentSpent, 33)
    }

    func testZeroLimitHasZeroPercentAndEmptyActualsAreIgnored() {
        let summary = Budgets.buildSummaries(
            budgetLimits: [BudgetLimit(id: "b", category: "Fun", monthlyLimit: 0)],
            actualExpenses: [ActualExpense(name: "Fun", planned: 50, actual: nil, month: "May 2026")],
            month: "May 2026"
        )[0]
        XCTAssertEqual(summary.percentSpent, 0)
        XCTAssertEqual(summary.actualSpent, 0)
        XCTAssertEqual(summary.tone, .normal)
    }

    func testSummariesAreSortedByPercentThenCategory() {
        let result = Budgets.buildSummaries(
            budgetLimits: [
                BudgetLimit(id: "1", category: "Beta", monthlyLimit: 100),
                BudgetLimit(id: "2", category: "Alpha", monthlyLimit: 100),
                BudgetLimit(id: "3", category: "Gamma", monthlyLimit: 100),
            ],
            actualExpenses: [ActualExpense(name: "Gamma", planned: 0, actual: 90, month: "May 2026")],
            month: "May 2026"
        )
        XCTAssertEqual(result.map { $0.category }, ["Gamma", "Alpha", "Beta"])
    }

    func testTotals() {
        let totals = Budgets.totals(for: [
            BudgetSummary(id: "1", category: "Rent", monthlyLimit: 1200, actualSpent: 900, remainingAmount: 300, percentSpent: 75, tone: .normal, thresholdReached: 0),
            BudgetSummary(id: "2", category: "Groceries", monthlyLimit: 400, actualSpent: 420, remainingAmount: -20, percentSpent: 105, tone: .danger, thresholdReached: 100),
        ])
        XCTAssertEqual(totals.totalBudget, 1600)
        XCTAssertEqual(totals.totalActual, 1320)
        XCTAssertEqual(totals.remainingAmount, 280)
        XCTAssertEqual(totals.percentSpent, 83)
        XCTAssertEqual(totals.trackedCount, 2)
    }

    func testTotalsOfNothingAreZero() {
        let totals = Budgets.totals(for: [])
        XCTAssertEqual(totals.percentSpent, 0)
        XCTAssertEqual(totals.trackedCount, 0)
    }

    func testNewAlertsOnlyForMissingThresholds() throws {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        let now = try XCTUnwrap(formatter.date(from: "2026-04-07T10:00:00Z"))

        let alerts = Budgets.newAlerts(
            summaries: [
                BudgetSummary(id: "1", category: "Rent", monthlyLimit: 1200, actualSpent: 1210, remainingAmount: -10, percentSpent: 101, tone: .danger, thresholdReached: 100),
                BudgetSummary(id: "2", category: "Groceries", monthlyLimit: 400, actualSpent: 320, remainingAmount: 80, percentSpent: 80, tone: .warning, thresholdReached: 80),
                BudgetSummary(id: "3", category: "Fuel", monthlyLimit: 200, actualSpent: 40, remainingAmount: 160, percentSpent: 20, tone: .normal, thresholdReached: 0),
            ],
            existingAlerts: [
                BudgetAlertRecord(budgetId: "2", category: "Groceries", month: "April 2026", threshold: 80, triggeredAt: "2026-04-06T09:00:00Z"),
            ],
            month: "April 2026",
            now: now
        )

        XCTAssertEqual(alerts, [
            BudgetAlertRecord(budgetId: "1", category: "Rent", month: "April 2026", threshold: 100, triggeredAt: "2026-04-07T10:00:00.000Z"),
        ])
    }
}

final class FinanceSummaryTests: XCTestCase {
    func testIncomeIsSalaryPlusBenefits() {
        let income = Income(name: "Main", salary: 3000, benefits: [Benefit(type: "Food Card", amount: 200), Benefit(type: "Transport", amount: 50)])
        XCTAssertEqual(income.monthlyTotal, 3250)
    }

    func testLegacyFoodCardIsCountedOnlyWithoutBenefits() {
        XCTAssertEqual(Income(name: "A", salary: 3000, benefits: [], foodCard: 200).monthlyTotal, 3200)
        XCTAssertEqual(Income(name: "B", salary: 3000, benefits: [Benefit(type: "Food Card", amount: 100)], foodCard: 200).monthlyTotal, 3100)
        XCTAssertEqual(Income(name: "C", salary: 3000).monthlyTotal, 3000)
    }

    func testTotalIncomeSumsAllSources() {
        let total = FinanceSummary.totalIncome([
            Income(name: "A", salary: 1000, benefits: [Benefit(type: "x", amount: 100)]),
            Income(name: "B", salary: 500, foodCard: 50),
        ])
        XCTAssertEqual(total, 1650)
        XCTAssertEqual(FinanceSummary.totalIncome([]), 0)
    }

    func testMonthSummaryUsesActualWhereEnteredAndPlannedOtherwise() {
        let expenses = [
            ActualExpense(name: "Rent", planned: 1000, actual: 900, month: "May 2026"),
            ActualExpense(name: "Food", planned: 400, actual: nil, month: "May 2026"),
            ActualExpense(name: "Rent", planned: 1000, actual: 1000, month: "April 2026"),
        ]
        let summary = FinanceSummary.monthSummary(incomes: [Income(name: "A", salary: 2000)], expenses: expenses, month: "May 2026")

        XCTAssertEqual(summary.income, 2000)
        XCTAssertEqual(summary.plannedSpend, 1400)
        XCTAssertEqual(summary.actualSpend, 900)
        XCTAssertEqual(summary.effectiveSpend, 1300)
        XCTAssertTrue(summary.hasActuals)
        XCTAssertEqual(summary.saved, 700)
        XCTAssertEqual(summary.spentPercent, 65)
        XCTAssertEqual(summary.savedPercent, 35)
    }

    func testMonthSummaryWithoutIncomeHasZeroPercentages() {
        let summary = FinanceSummary.monthSummary(
            incomes: [],
            expenses: [ActualExpense(name: "Rent", planned: 500, actual: nil, month: "May 2026")],
            month: "May 2026"
        )
        XCTAssertEqual(summary.spentPercent, 0)
        XCTAssertEqual(summary.savedPercent, 0)
        XCTAssertFalse(summary.hasActuals)
        XCTAssertEqual(summary.saved, -500)
    }

    func testOverspendingGivesNegativeSavedPercent() {
        let summary = FinanceSummary.monthSummary(
            incomes: [Income(name: "A", salary: 1000)],
            expenses: [ActualExpense(name: "Rent", planned: 1500, actual: 1500, month: "May 2026")],
            month: "May 2026"
        )
        XCTAssertEqual(summary.spentPercent, 150)
        XCTAssertEqual(summary.savedPercent, -50)
    }

    func testPlannedAndActualSpendHelpers() {
        let expenses = [
            ActualExpense(name: "A", planned: 10.10, actual: 9.95, month: "May 2026"),
            ActualExpense(name: "B", planned: 5, actual: nil, month: "May 2026"),
            ActualExpense(name: "C", planned: 99, actual: 99, month: "June 2026"),
        ]
        XCTAssertEqual(FinanceSummary.plannedSpend(expenses, month: "May 2026"), 15.10, accuracy: 0.0001)
        XCTAssertEqual(FinanceSummary.actualSpend(expenses, month: "May 2026"), 9.95, accuracy: 0.0001)
        XCTAssertEqual(FinanceSummary.actualSpend(expenses, month: "July 2026"), 0)
    }
}
