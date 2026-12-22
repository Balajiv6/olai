import XCTest
import OlaiCore

final class DecodingTests: XCTestCase {
    private func decode(_ json: String) throws -> AppData {
        try JSONDecoder().decode(AppData.self, from: Data(json.utf8))
    }

    // MARK: legacy fixture

    func testLegacyBackupImports() throws {
        let result = try BackupImporter.importBackup(from: Fixture.data("legacy_backup"))
        let data = result.appData

        // Income: foodCard-only legacy income plus a salary stored as a string.
        XCTAssertEqual(data.income.count, 2)
        XCTAssertEqual(data.income[0].monthlyTotal, 3200)
        XCTAssertEqual(data.income[1].salary, 450.5, accuracy: 0.0001)
        XCTAssertEqual(data.totalIncome, 3650.5, accuracy: 0.0001)

        // Expenses: amountPeriod1/2 are migrated, source defaults to salary.
        XCTAssertEqual(data.expenses[0].amounts, ["period1": 1000, "period2": 1100])
        XCTAssertEqual(data.expenses[0].source, "salary")
        XCTAssertEqual(data.expenses[1].amounts, ["period1": 300])
        XCTAssertEqual(data.indiaExpenses.first?.amount, 15_000)

        // Garbage array element is skipped, missing/null actual stays nil.
        XCTAssertEqual(data.actualExpenses.count, 3)
        XCTAssertEqual(data.actualExpenses[0].actual, 950)
        XCTAssertNil(data.actualExpenses[1].actual)
        XCTAssertNil(data.actualExpenses[2].actual)
        XCTAssertEqual(data.actualExpenses[2].month, "April 2026")

        // Savings goal with omitted fields.
        let goal = try XCTUnwrap(data.savingsGoals.first)
        XCTAssertEqual(goal.title, "Emergency fund")
        XCTAssertEqual(goal.priority, 0)
        XCTAssertFalse(goal.isAchieved)
        XCTAssertEqual(goal.currency, "")
        XCTAssertEqual(goal.actualPlan.first?.amount, 150)

        // Home loan: Migration 7 fills the generic EMI fields from the legacy ones.
        XCTAssertEqual(data.homeLoan.loanPrincipal, 2_000_000)
        XCTAssertEqual(data.homeLoan.annualInterestRate, 9.35, accuracy: 0.0001)
        XCTAssertEqual(data.homeLoan.loanTenureMonths, 240)
        XCTAssertEqual(data.homeLoan.loanStartDate, "")
        XCTAssertFalse(data.homeLoan.useCalculatedEMI)

        // EMI rows: paid defaults to false, null part closure is nil.
        let row = try XCTUnwrap(data.emiSchedule.first)
        XCTAssertFalse(row.paid)
        XCTAssertNil(row.partClosure)
        XCTAssertEqual(row.closingBalanceWithPayment, row.closingBalance)

        // Missing settings fall back to defaults.
        XCTAssertNil(data.settings.baseCurrencyCode)
        XCTAssertTrue(data.settings.users.isEmpty)
        XCTAssertEqual(data.settings.eurToInrRate, 1)
        XCTAssertTrue(data.recurringExpenses.isEmpty)
        XCTAssertTrue(data.budgetLimits.isEmpty)

        // Sections the app does not model are carried through, as are unknown future keys.
        XCTAssertEqual(data.extras["todos"]?.arrayCount, 1)
        XCTAssertEqual(data.extras["notes"]?.arrayCount, 1)
        XCTAssertNotNil(data.extras["futureThing"])
        XCTAssertNil(data.extras["income"])

        XCTAssertTrue(result.warnings.contains { $0.contains("no settings") })
        XCTAssertTrue(result.warnings.contains { $0.contains("two-period") })
        XCTAssertTrue(result.warnings.contains { $0.contains("food card") })
    }

    func testLegacyBackupSurvivesAnExportImportCycle() throws {
        let imported = try BackupImporter.importBackup(from: Fixture.data("legacy_backup")).appData
        let exported = try BackupExporter.encode(imported)
        let reimported = try BackupImporter.importBackup(from: exported).appData
        XCTAssertEqual(reimported, imported)
        XCTAssertNotNil(reimported.extras["futureThing"])
    }

    // MARK: tolerance

    func testEmptyObjectDecodesToDefaults() throws {
        let data = try decode("{}")
        XCTAssertTrue(data.income.isEmpty)
        XCTAssertEqual(data.totalIncome, 0)
        XCTAssertEqual(data.settings, AppSettings())
        XCTAssertEqual(data.homeLoan, HomeLoan())
        XCTAssertTrue(data.extras.isEmpty)
    }

    func testWrongTypesFallBackInsteadOfThrowing() throws {
        let data = try decode("""
        {
          "income": "not an array",
          "expenses": [{ "name": 42, "amounts": "oops", "source": null }],
          "settings": { "eurToInrRate": "abc", "users": 5, "configDropdowns": "x", "baseCurrencyCode": 7 },
          "homeLoan": "nope",
          "emiSchedule": [{ "month": "Jan 2026", "paid": "yes", "closingBalance": "12.5" }]
        }
        """)
        XCTAssertTrue(data.income.isEmpty)
        XCTAssertEqual(data.expenses.count, 1)
        XCTAssertEqual(data.expenses[0].name, "")
        XCTAssertTrue(data.expenses[0].amounts.isEmpty)
        XCTAssertEqual(data.expenses[0].source, "salary")
        XCTAssertEqual(data.settings.eurToInrRate, 1)
        XCTAssertTrue(data.settings.users.isEmpty)
        XCTAssertNil(data.settings.baseCurrencyCode)
        XCTAssertEqual(data.homeLoan, HomeLoan())
        XCTAssertFalse(data.emiSchedule[0].paid)
        XCTAssertEqual(data.emiSchedule[0].closingBalance, 12.5)
    }

    func testBenefitAcceptsTypeOrNameKey() throws {
        let data = try decode("""
        { "income": [ { "name": "A", "salary": 100, "benefits": [ { "type": "Food Card", "amount": 10 }, { "name": "Transport", "amount": 5 } ] } ] }
        """)
        XCTAssertEqual(data.income[0].benefits, [Benefit(type: "Food Card", amount: 10), Benefit(type: "Transport", amount: 5)])
        XCTAssertEqual(data.totalIncome, 115)
    }

    func testTotalIncomeIsRecomputedOnLoadWhenIncomeExists() throws {
        let data = try decode(#"{ "totalIncome": 1, "income": [ { "name": "A", "salary": 100, "benefits": [] } ] }"#)
        XCTAssertEqual(data.totalIncome, 100)
        let onlyStored = try decode(#"{ "totalIncome": 77 }"#)
        XCTAssertEqual(onlyStored.totalIncome, 77)
    }

    func testIntegerFieldsAcceptFractionsAndRejectAbsurdValues() throws {
        let data = try decode(#"{ "homeLoan": { "loanTenureMonths": 240.0 }, "savingsGoals": [ { "id": "g", "priority": 1e30 } ] }"#)
        XCTAssertEqual(data.homeLoan.loanTenureMonths, 240)
        XCTAssertEqual(data.savingsGoals[0].priority, 0)
    }

    func testBudgetAlertsAndLimitsDecode() throws {
        let data = try decode("""
        {
          "budgetLimits": [ { "id": "b1", "category": "Rent", "monthlyLimit": 1200 } ],
          "budgetAlerts": [ { "budgetId": "b1", "category": "Rent", "month": "April 2026", "threshold": 80, "triggeredAt": "2026-04-07T10:00:00.000Z" } ],
          "recurringExpenses": [ { "id": "r1", "name": "Netflix", "amount": 14.99, "regionId": "region1", "startMonth": "2026-01" } ]
        }
        """)
        XCTAssertEqual(data.budgetLimits, [BudgetLimit(id: "b1", category: "Rent", monthlyLimit: 1200)])
        XCTAssertEqual(data.budgetAlerts.first?.threshold, 80)
        XCTAssertEqual(data.recurringExpenses.first?.frequency, "monthly")
        XCTAssertEqual(data.recurringExpenses.first?.isActive, true)
    }

    // MARK: round trip

    func testRoundTripOfAFullDocument() throws {
        var original = AppData.empty()
        original.income = [Income(name: "Main", salary: 3000, benefits: [Benefit(type: "Food Card", amount: 200)])]
        original.expenses = [Expense(name: "Rent", amounts: ["period1": 1000], source: "both")]
        original.indiaExpenses = [RegionExpense(name: "Parents", amount: 5000, source: "salary")]
        original.actualExpenses = [
            ActualExpense(name: "Rent", planned: 1000, actual: 950, month: "March 2026"),
            ActualExpense(name: "Food", planned: 300, actual: nil, month: "March 2026"),
        ]
        original.budgetLimits = [BudgetLimit(id: "b", category: "Rent", monthlyLimit: 1100)]
        original.savingsGoals = [SavingsGoal(
            id: "g", title: "Trip", targetAmount: 1000, priority: 2, currency: "USD",
            monthlyPlan: [MonthlyAllocation(month: "2026-03-01", amount: 100)],
            actualPlan: [MonthlyAllocation(month: "2026-03-01", amount: 80)]
        )]
        original.recurringExpenses = [RecurringExpenseRule(id: "r", name: "Gym", amount: 30, regionId: "r1", startMonth: "2026-01", lastGeneratedMonth: "2026-03")]
        original.homeLoan = HomeLoan(loanName: "Home", loanPrincipal: 100_000, annualInterestRate: 0.0935, loanStartDate: "2026-01-01", loanTenureMonths: 24)
        original.emiSchedule = EMICalculator.generateSchedule(EMIParameters(principal: 100_000, annualInterestRate: 0.0935, tenureMonths: 6, startDate: "2026-01-01"))
        original.settings.baseCurrencyCode = "USD"
        original.settings.secondaryCurrencyCode = "GBP"
        original.settings.eurToInrRate = 0.8
        original.settings.regions = [Region(id: "r1", name: "Home"), Region(id: "r2", name: "Away")]
        original.settings.users = [UserAccount(name: "me", pinHash: "abc", role: "admin", biometricEnabled: true)]
        original.settings.configDropdowns = ConfigDropdowns(expenseCategories: ["Rent"], benefitTypes: ["Food Card"], customCostCategories: .array([.object(["id": .string("x")])]))
        original.extras = ["todos": .array([.object(["name": .string("t"), "done": .bool(false), "n": .number(3), "nothing": .null])])]
        original.recomputeDerived()

        let encoded = try JSONEncoder().encode(original)
        let decoded = try JSONDecoder().decode(AppData.self, from: encoded)
        XCTAssertEqual(decoded, original)
        XCTAssertEqual(decoded.totalIncome, 3200)
    }

    func testExportContainsStandardKeysAndNullForMissingActual() throws {
        var original = AppData.empty()
        original.actualExpenses = [ActualExpense(name: "Food", planned: 10, actual: nil, month: "May 2026")]
        let json = try XCTUnwrap(String(data: BackupExporter.encode(original), encoding: .utf8))
        XCTAssertTrue(json.contains("\"actualExpenses\""))
        XCTAssertTrue(json.contains("\"actual\" : null"))
        XCTAssertTrue(json.contains("\"settings\""))
        XCTAssertTrue(json.contains("\"activePeriodId\" : \"period1\""))
    }

    func testExtrasCannotOverrideKnownKeysOnEncode() throws {
        var original = AppData.empty()
        original.extras = ["income": .string("sneaky"), "custom": .number(1)]
        let encoded = try JSONEncoder().encode(original)
        let decoded = try JSONDecoder().decode(AppData.self, from: encoded)
        XCTAssertTrue(decoded.income.isEmpty)
        XCTAssertEqual(decoded.extras["custom"], .number(1))
        XCTAssertNil(decoded.extras["income"])
    }

    func testJSONValueRoundTripsEveryCase() throws {
        let value: JSONValue = .object([
            "a": .array([.null, .bool(true), .number(1.5), .string("x")]),
            "b": .object([:]),
        ])
        let data = try JSONEncoder().encode(value)
        XCTAssertEqual(try JSONDecoder().decode(JSONValue.self, from: data), value)
        XCTAssertNil(JSONValue.string("x").arrayCount)
        XCTAssertEqual(JSONValue.array([.null]).arrayCount, 1)
    }

    func testEmptyDocumentHasDefaultPeriods() {
        let data = AppData.empty()
        XCTAssertEqual(data.expensePeriods.map { $0.id }, ["period1", "period2"])
        XCTAssertEqual(data.activePeriodId, "period1")
    }

    func testSettingsHelpers() {
        var settings = AppSettings()
        XCTAssertNil(settings.resolvedSecondaryCurrency)
        XCTAssertNil(settings.greetingName)

        settings.baseCurrencyCode = "USD"
        settings.secondaryCurrencyCode = "GBP"
        settings.userName = "  Sam "
        XCTAssertEqual(settings.resolvedBaseCurrency, "USD")
        XCTAssertEqual(settings.resolvedSecondaryCurrency, "GBP")
        XCTAssertEqual(settings.greetingName, "Sam")

        settings.nickname = "Sammy"
        XCTAssertEqual(settings.greetingName, "Sammy")

        settings.baseCurrencyCode = ""
        XCTAssertEqual(settings.resolvedBaseCurrency, Locale.current.currencyCode ?? "")
    }
}
