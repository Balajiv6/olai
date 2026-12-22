import XCTest
import OlaiCore

final class EMICalculatorTests: XCTestCase {
    private func params(
        principal: Double = 100_000,
        rate: Double = 9.35,
        months: Int = 12,
        start: String = "2024-01-01",
        prepayment: Double = 0,
        closures: [PartClosure] = []
    ) -> EMIParameters {
        EMIParameters(
            principal: principal,
            annualInterestRate: rate,
            tenureMonths: months,
            startDate: start,
            prepaymentAmount: prepayment,
            existingPartClosures: closures
        )
    }

    private func schedule(
        principal: Double = 100_000,
        rate: Double = 9.35,
        months: Int = 12,
        start: String = "2024-01-01",
        prepayment: Double = 0,
        closures: [PartClosure] = []
    ) -> [EMIEntry] {
        EMICalculator.generateSchedule(params(principal: principal, rate: rate, months: months, start: start, prepayment: prepayment, closures: closures))
    }

    // MARK: calculateEMI

    func testKnownEMIFor100000At9PercentOver24Months() {
        // Closed form gives about 4568.5 (the familiar "4568" for a 1 lakh / 2 year / 9% loan).
        let emi = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9, tenureMonths: 24)
        XCTAssertEqual(emi, 4568.5, accuracy: 0.5)
    }

    func testEMIIsRoundedToTwoDecimals() {
        let emi = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9.35, tenureMonths: 12)
        XCTAssertEqual(emi, (emi * 100).rounded() / 100, accuracy: 1e-9)
    }

    func testZeroPrincipalOrTenureGivesZero() {
        XCTAssertEqual(EMICalculator.calculateEMI(principal: 0, annualInterestRate: 9.35, tenureMonths: 12), 0)
        XCTAssertEqual(EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9.35, tenureMonths: 0), 0)
        XCTAssertEqual(EMICalculator.calculateEMI(principal: -5, annualInterestRate: 9.35, tenureMonths: 12), 0)
    }

    func testZeroRateDividesPrincipalEvenly() {
        XCTAssertEqual(EMICalculator.calculateEMI(principal: 120_000, annualInterestRate: 0, tenureMonths: 12), 10_000, accuracy: 0.001)
    }

    func testOnePercentIsOnePercentNotOneHundred() {
        XCTAssertEqual(EMICalculator.calculateEMI(principal: 120_000, annualInterestRate: 1, tenureMonths: 12), 10_054.25, accuracy: 0.05)
    }

    func testDecimalAndPercentRatesAreEquivalent() {
        let percent = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9.35, tenureMonths: 12)
        let decimal = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 0.0935, tenureMonths: 12)
        XCTAssertEqual(percent, decimal, accuracy: 0.011)
    }

    func testEMIMonotonicity() {
        let base = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9.35, tenureMonths: 12)
        XCTAssertGreaterThan(EMICalculator.calculateEMI(principal: 200_000, annualInterestRate: 9.35, tenureMonths: 12), base)
        XCTAssertLessThan(EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9.35, tenureMonths: 24), base)
        XCTAssertGreaterThan(EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 10, tenureMonths: 12),
                             EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 8.5, tenureMonths: 12))
    }

    func testNormalizedRateAndDisplayPercent() {
        XCTAssertEqual(EMICalculator.normalizedRate(0.0935), 0.0935, accuracy: 1e-12)
        XCTAssertEqual(EMICalculator.normalizedRate(9.35), 0.0935, accuracy: 1e-12)
        XCTAssertEqual(EMICalculator.normalizedRate(1), 0.01, accuracy: 1e-12)
        XCTAssertEqual(EMICalculator.displayPercent(forStoredRate: 0.0935), 9.35, accuracy: 1e-9)
        XCTAssertEqual(EMICalculator.displayPercent(forStoredRate: 9.35), 9.35, accuracy: 1e-9)
    }

    // MARK: summary

    func testSummaryValuesAreWholeNumbersAndTotalInterestMatches() {
        let summary = EMICalculator.calculateSummary(principal: 100_000, annualInterestRate: 9, tenureMonths: 24)
        XCTAssertEqual(summary.emi, summary.emi.rounded())
        XCTAssertEqual(summary.totalPayment, summary.totalPayment.rounded())
        XCTAssertEqual(summary.totalInterest, 9643.5, accuracy: 1.0)
        XCTAssertEqual(summary.totalInterest, summary.totalPayment - 100_000, accuracy: 1.0)
    }

    func testSummaryHasNoInterestAtZeroRate() {
        let summary = EMICalculator.calculateSummary(principal: 120_000, annualInterestRate: 0, tenureMonths: 12)
        XCTAssertEqual(summary.totalInterest, 0)
    }

    // MARK: generateSchedule

    func testScheduleOf24MonthsEndsAtZeroBalance() {
        let rows = schedule(principal: 100_000, rate: 9, months: 24, start: "2026-01-15")
        XCTAssertEqual(rows.count, 24)
        XCTAssertEqual(rows.last?.closingBalance, 0)
        XCTAssertEqual(rows.first?.month, "Jan 2026")
        XCTAssertEqual(rows.last?.month, "Dec 2027")
        XCTAssertEqual(rows.first?.principalAmount, 100_000)
    }

    func testScheduleTotalsAreConsistent() throws {
        let rows = schedule(principal: 100_000, rate: 9, months: 24)
        let totalPrincipal = rows.reduce(0) { $0 + $1.principlePaid }
        XCTAssertEqual(totalPrincipal, 100_000, accuracy: 0.01)
        let totalInterest = try XCTUnwrap(rows.last).interestPaidSoFar
        XCTAssertEqual(totalInterest, 9643.5, accuracy: 2.0)
    }

    func testScheduleRowsChainAndNeverGoNegative() {
        let rows = schedule()
        XCTAssertFalse(rows.isEmpty)
        for index in 1..<rows.count {
            XCTAssertEqual(rows[index].principalAmount, rows[index - 1].closingBalance)
            XCTAssertGreaterThan(rows[index].interestPaidSoFar, rows[index - 1].interestPaidSoFar)
        }
        for row in rows {
            XCTAssertGreaterThanOrEqual(row.closingBalance, 0)
            XCTAssertFalse(row.paid)
        }
    }

    func testFirstMonthInterestIsOpeningTimesMonthlyRate() throws {
        let first = try XCTUnwrap(schedule().first)
        XCTAssertEqual(first.interestPaid, Rounding.round2(100_000 * 0.0935 / 12), accuracy: 0.011)
    }

    func testPreclosureAmountIsTwoPercentAboveClosingBalance() throws {
        let first = try XCTUnwrap(schedule().first)
        XCTAssertEqual(first.preclosureAmount, first.closingBalance * 1.02, accuracy: 0.06)
    }

    func testEmptyScheduleForInvalidInput() {
        XCTAssertTrue(schedule(principal: 0).isEmpty)
        XCTAssertTrue(schedule(months: 0).isEmpty)
        XCTAssertTrue(schedule(principal: 1000, prepayment: 1000).isEmpty)
    }

    func testPrepaymentReducesOpeningBalance() throws {
        let first = try XCTUnwrap(schedule(prepayment: 20_000).first)
        XCTAssertEqual(first.principalAmount, 80_000)
    }

    func testMonthKeysAreEnglishAndDoNotSkipShortMonths() {
        let rows = schedule(months: 3, start: "2026-01-31")
        XCTAssertEqual(rows.map { $0.month }, ["Jan 2026", "Feb 2026", "Mar 2026"])
    }

    func testMonthKeysRollOverYears() {
        let rows = schedule(months: 4, start: "2026-11-01")
        XCTAssertEqual(rows.map { $0.month }, ["Nov 2026", "Dec 2026", "Jan 2027", "Feb 2027"])
    }

    func testDecimalAndPercentSchedulesMatch() throws {
        let percent = schedule(rate: 9.35)
        let decimal = schedule(rate: 0.0935)
        XCTAssertEqual(percent.count, decimal.count)
        XCTAssertEqual(try XCTUnwrap(percent.first).interestPaid, try XCTUnwrap(decimal.first).interestPaid, accuracy: 0.011)
    }

    func testExistingPartClosureIsAppliedToItsMonth() throws {
        let rows = schedule(closures: [PartClosure(month: "Mar 2024", amount: 10_000)])
        let march = try XCTUnwrap(rows.first { $0.month == "Mar 2024" })
        let january = try XCTUnwrap(rows.first { $0.month == "Jan 2024" })
        XCTAssertEqual(march.partClosure, 10_000)
        XCTAssertNil(january.partClosure)

        let withoutClosure = schedule()
        let marchWithout = try XCTUnwrap(withoutClosure.first { $0.month == "Mar 2024" })
        XCTAssertLessThan(march.closingBalance, marchWithout.closingBalance)
    }

    func testLongTenureEndsNearZero() throws {
        let rows = schedule(principal: 2_000_000, rate: 8.5, months: 240, start: "2020-01-01")
        XCTAssertEqual(rows.count, 240)
        XCTAssertEqual(try XCTUnwrap(rows.last).closingBalance, 0)
    }

    func testLastInstalmentClearsResidueAndIsNotLargerThanEMI() throws {
        let rows = schedule()
        let emi = try XCTUnwrap(rows.first).emiAmount
        for row in rows.dropLast() {
            XCTAssertEqual(row.emiAmount, emi, accuracy: 0.011)
        }
        let last = try XCTUnwrap(rows.last)
        XCTAssertLessThanOrEqual(last.emiAmount, emi)
        XCTAssertGreaterThan(last.emiAmount, emi - 1)
    }

    func testZeroRateScheduleHasNoInterest() throws {
        let rows = schedule(principal: 1200, rate: 0, months: 12)
        XCTAssertEqual(rows.count, 12)
        XCTAssertEqual(try XCTUnwrap(rows.last).interestPaidSoFar, 0)
        XCTAssertEqual(try XCTUnwrap(rows.last).closingBalance, 0)
    }

    // MARK: part closure

    func testPartClosureShortensTenureAndEndsAtZero() throws {
        let original = schedule(principal: 120_000, months: 12)
        let updated = EMICalculator.recalculateAfterPartClosure(
            schedule: original, partClosureMonth: "Mar 2024", partClosureAmount: 20_000, annualInterestRate: 9.35
        )
        XCTAssertLessThan(updated.count, original.count)
        XCTAssertEqual(try XCTUnwrap(updated.last).closingBalance, 0)

        let march = try XCTUnwrap(updated.first { $0.month == "Mar 2024" })
        let marchBefore = try XCTUnwrap(original.first { $0.month == "Mar 2024" })
        XCTAssertEqual(march.partClosure, 20_000)
        XCTAssertLessThan(march.closingBalance, marchBefore.closingBalance)
    }

    func testPartClosureKeepsEarlierRowsUnchanged() {
        let original = schedule(principal: 120_000, months: 12)
        let updated = EMICalculator.recalculateAfterPartClosure(
            schedule: original, partClosureMonth: "Mar 2024", partClosureAmount: 10_000, annualInterestRate: 9.35
        )
        XCTAssertEqual(updated[0], original[0])
        XCTAssertEqual(updated[1], original[1])
        for row in updated {
            XCTAssertGreaterThanOrEqual(row.closingBalance, 0)
        }
    }

    func testPartClosureInFirstMonth() {
        let original = schedule(principal: 120_000, months: 12)
        let updated = EMICalculator.recalculateAfterPartClosure(
            schedule: original, partClosureMonth: "Jan 2024", partClosureAmount: 20_000, annualInterestRate: 9.35
        )
        XCTAssertEqual(updated[0].partClosure, 20_000)
        XCTAssertLessThan(updated.count, original.count)
    }

    func testPartClosureForUnknownMonthReturnsOriginal() {
        let original = schedule()
        let updated = EMICalculator.recalculateAfterPartClosure(
            schedule: original, partClosureMonth: "Dec 2099", partClosureAmount: 10_000, annualInterestRate: 9.35
        )
        XCTAssertEqual(updated, original)
    }

    func testPartClosureTreatsDecimalAndPercentAlike() {
        let original = schedule(principal: 120_000, months: 12)
        let percent = EMICalculator.recalculateAfterPartClosure(schedule: original, partClosureMonth: "Mar 2024", partClosureAmount: 10_000, annualInterestRate: 9.35)
        let decimal = EMICalculator.recalculateAfterPartClosure(schedule: original, partClosureMonth: "Mar 2024", partClosureAmount: 10_000, annualInterestRate: 0.0935)
        XCTAssertEqual(percent.count, decimal.count)
    }

    func testPartClosureIsBoundedWhenEMICannotCoverInterest() {
        var original = schedule(principal: 100_000, months: 12)
        original[0].emiAmount = 1 // far below the monthly interest, so the balance never shrinks
        let updated = EMICalculator.recalculateAfterPartClosure(
            schedule: original, partClosureMonth: "Jan 2024", partClosureAmount: 1000, annualInterestRate: 9.35
        )
        XCTAssertLessThanOrEqual(updated.count, 601)
    }

    // MARK: remaining tenure

    func testRemainingTenureEdgeCases() {
        XCTAssertEqual(EMICalculator.remainingTenure(currentBalance: 0, emi: 2000, annualInterestRate: 9.35), 0)
        XCTAssertEqual(EMICalculator.remainingTenure(currentBalance: -1, emi: 2000, annualInterestRate: 9.35), 0)
        XCTAssertEqual(EMICalculator.remainingTenure(currentBalance: 100_000, emi: 0, annualInterestRate: 9.35), 0)
        XCTAssertEqual(EMICalculator.remainingTenure(currentBalance: 100_000, emi: -5, annualInterestRate: 9.35), 0)
        // EMI below the monthly interest can never pay the loan off.
        XCTAssertEqual(EMICalculator.remainingTenure(currentBalance: 100_000, emi: 100, annualInterestRate: 9.35), 0)
    }

    func testRemainingTenureRoundTripsTheOriginalTenure() {
        let emi = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9, tenureMonths: 24)
        let months = EMICalculator.remainingTenure(currentBalance: 100_000, emi: emi, annualInterestRate: 9)
        XCTAssertTrue((24...25).contains(months), "got \(months)")
    }

    func testRemainingTenureComparisons() {
        let large = EMICalculator.remainingTenure(currentBalance: 200_000, emi: 8757, annualInterestRate: 9.35)
        let small = EMICalculator.remainingTenure(currentBalance: 50_000, emi: 8757, annualInterestRate: 9.35)
        XCTAssertGreaterThan(small, 0)
        XCTAssertLessThan(small, large)
        XCTAssertEqual(
            EMICalculator.remainingTenure(currentBalance: 100_000, emi: 8757, annualInterestRate: 9.35),
            EMICalculator.remainingTenure(currentBalance: 100_000, emi: 8757, annualInterestRate: 0.0935)
        )
    }

    func testRemainingTenureAtZeroRate() {
        XCTAssertEqual(EMICalculator.remainingTenure(currentBalance: 1000, emi: 300, annualInterestRate: 0), 4)
    }

    // MARK: interest savings

    func testInterestSavingsEdgeCases() {
        XCTAssertEqual(EMICalculator.interestSavings(partClosureAmount: 0, remainingMonths: 24, annualInterestRate: 9.35), 0)
        XCTAssertEqual(EMICalculator.interestSavings(partClosureAmount: 50_000, remainingMonths: 0, annualInterestRate: 9.35), 0)
        XCTAssertEqual(EMICalculator.interestSavings(partClosureAmount: 50_000, remainingMonths: 24, annualInterestRate: 0), 0)
    }

    func testInterestSavingsEqualsInterestOfAnEquivalentLoan() {
        let savings = EMICalculator.interestSavings(partClosureAmount: 100_000, remainingMonths: 120, annualInterestRate: 9)
        let r = 0.09 / 12
        let growth = pow(1 + r, 120.0)
        let expected = Rounding.round2((100_000 * r * growth / (growth - 1)) * 120 - 100_000)
        XCTAssertEqual(savings, expected, accuracy: 0.0001)

        let viaEMI = EMICalculator.calculateEMI(principal: 100_000, annualInterestRate: 9, tenureMonths: 120) * 120 - 100_000
        XCTAssertEqual(savings, viaEMI, accuracy: 1.0)
    }

    func testInterestSavingsGrowWithAmountAndMonths() {
        let small = EMICalculator.interestSavings(partClosureAmount: 10_000, remainingMonths: 24, annualInterestRate: 9.35)
        let large = EMICalculator.interestSavings(partClosureAmount: 100_000, remainingMonths: 24, annualInterestRate: 9.35)
        XCTAssertGreaterThan(large, small)
        let short = EMICalculator.interestSavings(partClosureAmount: 50_000, remainingMonths: 12, annualInterestRate: 9.35)
        let long = EMICalculator.interestSavings(partClosureAmount: 50_000, remainingMonths: 60, annualInterestRate: 9.35)
        XCTAssertGreaterThan(long, short)
        XCTAssertEqual(
            EMICalculator.interestSavings(partClosureAmount: 50_000, remainingMonths: 24, annualInterestRate: 9.35),
            EMICalculator.interestSavings(partClosureAmount: 50_000, remainingMonths: 24, annualInterestRate: 0.0935),
            accuracy: 0.011
        )
    }

    // MARK: stats

    func testStatsOfEmptyScheduleAreZero() {
        let stats = EMICalculator.stats(for: [])
        XCTAssertEqual(stats.totalEMIs, 0)
        XCTAssertEqual(stats.paidEMIs, 0)
        XCTAssertEqual(stats.remainingEMIs, 0)
        XCTAssertEqual(stats.totalInterest, 0)
        XCTAssertEqual(stats.interestPaidSoFar, 0)
        XCTAssertEqual(stats.remainingInterest, 0)
        XCTAssertEqual(stats.currentBalance, 0)
        XCTAssertEqual(stats.totalPartClosures, 0)
    }

    func testStatsCountPaidAndRemaining() {
        var rows = schedule()
        rows[0].paid = true
        rows[1].paid = true
        let stats = EMICalculator.stats(for: rows)
        XCTAssertEqual(stats.totalEMIs, rows.count)
        XCTAssertEqual(stats.paidEMIs, 2)
        XCTAssertEqual(stats.remainingEMIs, rows.count - 2)
        XCTAssertEqual(stats.currentBalance, rows[1].closingBalance)
        XCTAssertEqual(stats.totalInterest, rows.last?.interestPaidSoFar)
        XCTAssertEqual(stats.remainingInterest, stats.totalInterest - stats.interestPaidSoFar, accuracy: 0.001)
    }

    func testStatsWithNothingPaidUseFirstRow() {
        let rows = schedule()
        let stats = EMICalculator.stats(for: rows)
        XCTAssertEqual(stats.paidEMIs, 0)
        XCTAssertEqual(stats.remainingEMIs, stats.totalEMIs)
        XCTAssertEqual(stats.currentBalance, rows[0].closingBalance)
    }

    func testStatsWhenEverythingIsPaid() {
        var rows = schedule()
        for index in rows.indices { rows[index].paid = true }
        let stats = EMICalculator.stats(for: rows)
        XCTAssertEqual(stats.remainingEMIs, 0)
        XCTAssertEqual(stats.interestPaidSoFar, stats.totalInterest)
        XCTAssertEqual(stats.remainingInterest, 0)
    }

    func testStatsSumPartClosures() {
        let rows = schedule(
            principal: 200_000, months: 24,
            closures: [PartClosure(month: "Mar 2024", amount: 10_000), PartClosure(month: "Jun 2024", amount: 15_000)]
        )
        XCTAssertEqual(EMICalculator.stats(for: rows).totalPartClosures, 25_000)
    }
}
