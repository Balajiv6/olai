import XCTest
import OlaiCore

final class CurrencyTests: XCTestCase {
    func testConversionFollowsSecondaryEqualsBaseTimesRate() {
        let converter = CurrencyConverter(baseCode: "USD", secondaryCode: "GBP", rate: 0.8)
        XCTAssertEqual(converter.convert(100, from: "USD", to: "GBP"), 80, accuracy: 1e-9)
        XCTAssertEqual(converter.convert(80, from: "GBP", to: "USD"), 100, accuracy: 1e-9)
        XCTAssertEqual(converter.convert(100, from: "USD", to: "USD"), 100)
        XCTAssertEqual(converter.convert(100, from: "USD", to: "JPY"), 100, "unknown pairs are returned unchanged")
        XCTAssertEqual(converter.baseToSecondary(10), 8, accuracy: 1e-9)
        XCTAssertEqual(converter.secondaryToBase(8), 10, accuracy: 1e-9)
    }

    func testRateGreaterThanOneMultipliesInTheSameDirection() {
        let converter = CurrencyConverter(baseCode: "AAA", secondaryCode: "BBB", rate: 95)
        XCTAssertEqual(converter.convert(2, from: "AAA", to: "BBB"), 190, accuracy: 1e-9)
        XCTAssertEqual(converter.convert(190, from: "BBB", to: "AAA"), 2, accuracy: 1e-9)
    }

    func testNonPositiveRateIsTreatedAsOne() {
        let converter = CurrencyConverter(baseCode: "USD", secondaryCode: "GBP", rate: 0)
        XCTAssertEqual(converter.convert(50, from: "USD", to: "GBP"), 50)
        XCTAssertEqual(converter.convert(50, from: "GBP", to: "USD"), 50)
    }

    func testNoSecondaryCurrencyMeansNoConversion() {
        let converter = CurrencyConverter(baseCode: "USD", secondaryCode: nil, rate: 3)
        XCTAssertEqual(converter.convert(10, from: "USD", to: "GBP"), 10)
    }

    func testConverterFromSettings() {
        var settings = AppSettings()
        settings.baseCurrencyCode = "USD"
        settings.secondaryCurrencyCode = "GBP"
        settings.eurToInrRate = 0.5
        let converter = CurrencyConverter(settings: settings)
        XCTAssertEqual(converter.baseCode, "USD")
        XCTAssertEqual(converter.secondaryCode, "GBP")
        XCTAssertEqual(converter.rate, 0.5)
    }

    func testFormatterUsesTheLocaleAndCurrencyCode() {
        let us = CurrencyFormatter(currencyCode: "USD", locale: Locale(identifier: "en_US"), fractionDigits: 2)
        XCTAssertEqual(us.string(from: 1234.5), "$1,234.50")
        XCTAssertEqual(us.withFractionDigits(0).string(from: 1234.4), "$1,234")
    }

    func testFormatterWithoutCurrencyCodePrintsAPlainNumber() {
        let plain = CurrencyFormatter(currencyCode: "", locale: Locale(identifier: "en_US"), fractionDigits: 2)
        XCTAssertEqual(plain.string(from: 1234.5), "1,234.50")
    }

    func testNegativeFractionDigitsAreClamped() {
        XCTAssertEqual(CurrencyFormatter(currencyCode: "", locale: Locale(identifier: "en_US"), fractionDigits: -3).fractionDigits, 0)
    }
}

final class SavingsCalculatorTests: XCTestCase {
    private func goal() -> SavingsGoal {
        SavingsGoal(
            id: "g", title: "Trip", targetAmount: 1000,
            monthlyPlan: [MonthlyAllocation(month: "2026-03-01", amount: 100)],
            actualPlan: [MonthlyAllocation(month: "2026-02-01", amount: 150), MonthlyAllocation(month: "2026-03-01", amount: 50)]
        )
    }

    func testSavedSoFarAndProgress() {
        XCTAssertEqual(SavingsCalculator.savedSoFar(goal()), 200)
        XCTAssertEqual(SavingsCalculator.progress(goal()), 0.2, accuracy: 1e-9)
    }

    func testProgressIsClampedAndSafeWithoutTarget() {
        var over = goal()
        over.targetAmount = 100
        XCTAssertEqual(SavingsCalculator.progress(over), 1)
        over.targetAmount = 0
        XCTAssertEqual(SavingsCalculator.progress(over), 0)
    }

    func testRecomputedRefreshesDerivedFields() {
        let updated = SavingsCalculator.recomputed(goal())
        XCTAssertEqual(updated.amountSavedSoFar, 200)
        XCTAssertEqual(updated.remainingAmount, 800)
        XCTAssertFalse(updated.isAchieved)

        var done = goal()
        done.targetAmount = 150
        let achieved = SavingsCalculator.recomputed(done)
        XCTAssertTrue(achieved.isAchieved)
        XCTAssertEqual(achieved.remainingAmount, 0)
    }

    func testPlannedAndActualAmountsMatchOnYearMonth() {
        XCTAssertEqual(SavingsCalculator.plannedAmount(goal(), planMonth: "2026-03"), 100)
        XCTAssertEqual(SavingsCalculator.plannedAmount(goal(), planMonth: "2026-04"), 0)
        XCTAssertEqual(SavingsCalculator.actualAmount(goal(), planMonth: "2026-02"), 150)
        XCTAssertEqual(SavingsCalculator.totalPlanned([goal(), goal()], planMonth: "2026-03"), 200)
    }

    func testSettingPlanReplacesTheMonthAndKeepsOrder() {
        let updated = SavingsCalculator.settingPlan(goal(), planMonth: "2026-03", amount: 250)
        XCTAssertEqual(updated.monthlyPlan, [MonthlyAllocation(month: "2026-03-01", amount: 250)])

        let more = SavingsCalculator.settingPlan(updated, planMonth: "2026-01", amount: 10)
        XCTAssertEqual(more.monthlyPlan.map { $0.month }, ["2026-01-01", "2026-03-01"])

        let removed = SavingsCalculator.settingPlan(more, planMonth: "2026-01", amount: 0)
        XCTAssertEqual(removed.monthlyPlan.count, 1)
    }

    func testAddingActualAccumulatesAndRecomputes() {
        let updated = SavingsCalculator.addingActual(goal(), planMonth: "2026-03", amount: 25)
        XCTAssertEqual(SavingsCalculator.actualAmount(updated, planMonth: "2026-03"), 75)
        XCTAssertEqual(updated.amountSavedSoFar, 225)
        XCTAssertEqual(updated.remainingAmount, 775)
    }

    func testSettingActualReplaces() {
        let updated = SavingsCalculator.settingActual(goal(), planMonth: "2026-03", amount: 500)
        XCTAssertEqual(updated.amountSavedSoFar, 650)
    }
}

final class RecurringExpensesTests: XCTestCase {
    private func rule(
        name: String = "Gym", amount: Double = 30, region: String = "r1", start: String = "2026-01",
        active: Bool = true, last: String? = nil
    ) -> RecurringExpenseRule {
        RecurringExpenseRule(
            id: "id-\(name)", name: name, amount: amount, regionId: region, frequency: "monthly",
            startMonth: start, isActive: active, lastGeneratedMonth: last
        )
    }

    func testShouldApply() {
        XCTAssertTrue(RecurringExpenses.shouldApply(rule(), targetMonth: "2026-03"))
        XCTAssertTrue(RecurringExpenses.shouldApply(rule(), targetMonth: "2026-01"))
        XCTAssertFalse(RecurringExpenses.shouldApply(rule(), targetMonth: "2025-12"))
        XCTAssertFalse(RecurringExpenses.shouldApply(rule(active: false), targetMonth: "2026-03"))

        var weekly = rule()
        weekly.frequency = "weekly"
        XCTAssertFalse(RecurringExpenses.shouldApply(weekly, targetMonth: "2026-03"))
    }

    func testShouldGenerateSkipsAlreadyGeneratedMonths() {
        XCTAssertTrue(RecurringExpenses.shouldGenerate(rule(), targetMonth: "2026-03"))
        XCTAssertTrue(RecurringExpenses.shouldGenerate(rule(last: "2026-02"), targetMonth: "2026-03"))
        XCTAssertFalse(RecurringExpenses.shouldGenerate(rule(last: "2026-03"), targetMonth: "2026-03"))
        XCTAssertFalse(RecurringExpenses.shouldGenerate(rule(last: "2026-05"), targetMonth: "2026-03"))
        XCTAssertFalse(RecurringExpenses.shouldGenerate(rule(active: false), targetMonth: "2026-03"))
    }

    func testPlannedMapNormalisesSecondRegionAmountsToBase() {
        let merged = RecurringExpenses.applyToPlannedMap(
            ["Gym": 10, "Rent": 500],
            rules: [rule(name: "Gym", amount: 30, region: "r1"), rule(name: "Gym", amount: 200, region: "r2"), rule(name: "Old", active: false)],
            targetMonth: "2026-03", region2Id: "r2", exchangeRate: 100
        )
        XCTAssertEqual(merged["Gym"] ?? 0, 42, accuracy: 1e-9)
        XCTAssertEqual(merged["Rent"], 500)
        XCTAssertNil(merged["Old"])
    }

    func testMaterializeUsesActualExpenseMonthKeyAndAvoidsDuplicates() throws {
        let existing = [ActualExpense(name: "Gym", planned: 30, actual: 30, month: "March 2026")]
        let rules = [rule(name: "Gym"), rule(name: "Netflix", amount: 15.556), rule(name: "Foreign", amount: 1000, region: "r2")]

        let result = RecurringExpenses.materialize(
            actualExpenses: existing, rules: rules, targetMonth: "2026-03",
            region2Id: "r2", exchangeRate: 100, now: utcDate(2026, 3, 1)
        )

        XCTAssertEqual(result.generatedCount, 2)
        XCTAssertEqual(result.touchedRuleCount, 3)
        XCTAssertEqual(result.actualExpenses.count, 3)

        let netflix = try XCTUnwrap(result.actualExpenses.first { $0.name == "Netflix" })
        XCTAssertEqual(netflix.month, "March 2026")
        XCTAssertEqual(netflix.planned, 15.56, accuracy: 0.0001)
        XCTAssertNil(netflix.actual)

        let foreign = try XCTUnwrap(result.actualExpenses.first { $0.name == "Foreign" })
        XCTAssertEqual(foreign.planned, 10, accuracy: 0.0001)

        XCTAssertTrue(result.recurringExpenses.allSatisfy { $0.lastGeneratedMonth == "2026-03" })
        XCTAssertTrue(result.recurringExpenses.allSatisfy { $0.updatedAt.hasSuffix("Z") })
    }

    func testMaterializeIsIdempotent() {
        let first = RecurringExpenses.materialize(
            actualExpenses: [], rules: [rule()], targetMonth: "2026-03", region2Id: "r2", exchangeRate: 1
        )
        let second = RecurringExpenses.materialize(
            actualExpenses: first.actualExpenses, rules: first.recurringExpenses, targetMonth: "2026-03", region2Id: "r2", exchangeRate: 1
        )
        XCTAssertEqual(second.generatedCount, 0)
        XCTAssertEqual(second.touchedRuleCount, 0)
        XCTAssertEqual(second.actualExpenses, first.actualExpenses)
    }
}

final class PinPolicyTests: XCTestCase {
    func testValidity() {
        XCTAssertTrue(PinPolicy.isValid("4829"))
        XCTAssertTrue(PinPolicy.isValid("482913"))
        XCTAssertFalse(PinPolicy.isValid("123"))
        XCTAssertFalse(PinPolicy.isValid("1234567"))
        XCTAssertFalse(PinPolicy.isValid("12a4"))
        XCTAssertFalse(PinPolicy.isValid("12 4"))
        XCTAssertFalse(PinPolicy.isValid(""))
        XCTAssertFalse(PinPolicy.isValid("١٢٣٤"), "non-ASCII digits are rejected")
    }

    func testWeakPins() {
        XCTAssertTrue(PinPolicy.isWeak("0000"))
        XCTAssertTrue(PinPolicy.isWeak("777777"))
        XCTAssertTrue(PinPolicy.isWeak("1234"))
        XCTAssertTrue(PinPolicy.isWeak("4321"))
        XCTAssertTrue(PinPolicy.isWeak("123456"))
        XCTAssertFalse(PinPolicy.isWeak("4829"))
        XCTAssertFalse(PinPolicy.isWeak("1357"))
        XCTAssertFalse(PinPolicy.isWeak("1"))
    }

    func testConstantTimeEquals() {
        XCTAssertTrue(PinPolicy.constantTimeEquals(Data([1, 2, 3]), Data([1, 2, 3])))
        XCTAssertFalse(PinPolicy.constantTimeEquals(Data([1, 2, 3]), Data([1, 2, 4])))
        XCTAssertFalse(PinPolicy.constantTimeEquals(Data([1, 2, 3]), Data([1, 2])))
        XCTAssertTrue(PinPolicy.constantTimeEquals(Data(), Data()))
    }

    func testLockoutAfterFiveFailuresThenExpires() {
        var state = LockoutState()
        let start = utcDate(2026, 1, 1)

        for attempt in 1...4 {
            state.registerFailure(now: start)
            XCTAssertFalse(state.isLocked(now: start), "attempt \(attempt)")
        }
        XCTAssertEqual(state.attemptsRemaining, 1)

        state.registerFailure(now: start)
        XCTAssertTrue(state.isLocked(now: start))
        XCTAssertEqual(state.remainingSeconds(now: start), 60)
        XCTAssertEqual(state.remainingSeconds(now: start.addingTimeInterval(59.2)), 1)

        let later = start.addingTimeInterval(61)
        XCTAssertFalse(state.isLocked(now: later))
        XCTAssertEqual(state.remainingSeconds(now: later), 0)

        state.registerFailure(now: later)
        XCTAssertEqual(state.failedAttempts, 1)
        XCTAssertNil(state.lockedUntil)
    }

    func testSuccessResetsTheCounter() {
        var state = LockoutState()
        let now = utcDate(2026, 1, 1)
        state.registerFailure(now: now)
        state.registerFailure(now: now)
        state.registerSuccess()
        XCTAssertEqual(state, LockoutState())
        XCTAssertEqual(state.attemptsRemaining, LockoutState.maxAttempts)
    }

    func testLockoutEscalatesWithEachRound() {
        var state = LockoutState()
        var now = utcDate(2026, 1, 1)
        let expected: [Int] = [60, 300, 900, 3600, 3600]

        for seconds in expected {
            for _ in 1...LockoutState.maxAttempts {
                state.registerFailure(now: now)
            }
            XCTAssertTrue(state.isLocked(now: now))
            XCTAssertEqual(state.remainingSeconds(now: now), seconds)
            // Wait the lockout out, then start the next round of attempts.
            now = now.addingTimeInterval(TimeInterval(seconds) + 1)
            XCTAssertFalse(state.isLocked(now: now))
        }
        XCTAssertEqual(state.lockoutRounds, expected.count)
    }

    func testEscalationSurvivesEncodingAndResetsOnSuccess() throws {
        var state = LockoutState()
        let now = utcDate(2026, 1, 1)
        for _ in 1...LockoutState.maxAttempts { state.registerFailure(now: now) }

        var restored = try JSONDecoder().decode(LockoutState.self, from: JSONEncoder().encode(state))
        XCTAssertEqual(restored.lockoutRounds, 1)
        let later = now.addingTimeInterval(61)
        for _ in 1...LockoutState.maxAttempts { restored.registerFailure(now: later) }
        XCTAssertEqual(restored.remainingSeconds(now: later), 300)

        restored.registerSuccess()
        XCTAssertEqual(restored, LockoutState())
    }

    func testLockoutStateWithoutRoundsDecodesAsRoundZero() throws {
        let legacy = Data(#"{"failedAttempts":2}"#.utf8)
        let state = try JSONDecoder().decode(LockoutState.self, from: legacy)
        XCTAssertEqual(state.failedAttempts, 2)
        XCTAssertEqual(state.lockoutRounds, 0)
        XCTAssertNil(state.lockedUntil)
    }

    func testLockoutStateIsCodable() throws {
        var state = LockoutState()
        state.registerFailure(now: utcDate(2026, 1, 1))
        let decoded = try JSONDecoder().decode(LockoutState.self, from: JSONEncoder().encode(state))
        XCTAssertEqual(decoded, state)
    }
}
