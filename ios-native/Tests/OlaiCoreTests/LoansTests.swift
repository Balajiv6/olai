import XCTest
@testable import OlaiCore

// Mirrors client/src/utils/loans.test.ts. Concrete numbers for the 120000 / 9% / 36 months / start Nov 2030
// schedule were computed independently with a standalone script of the web formulas:
//   EMI 3815.97; plain schedule: interest 17374.84, payments 137374.84, last row Oct 2033.
//   Jan 2031 prepayment 30000: row opens 114146.19, principle 2959.87, balance after EMI 111186.32,
//     closing 81186.32, schedule of 27 rows, interest 10229.20, payments 130229.20.
//   Jan 2031 prepayment 200000: 3 rows, closing 0, interest 2634.23, payments 211447.91.
//   Mar 2032 prepayment 30000, per calendar year: principal 5853.81 / 37020.87 / 42580.51 / 4544.81,
//     interest 1778.13 / 8770.77 / 3211.13 / 39.81, prepay 0 / 0 / 30000 / 0.

private let rate = 0.09
private let monthlyRate = 0.09 / 12

private func sched(_ closures: [PartClosure] = []) -> [EMIEntry] {
    EMICalculator.generateSchedule(EMIParameters(
        principal: 120000,
        annualInterestRate: rate,
        tenureMonths: 36,
        startDate: "2030-11-01",
        existingPartClosures: closures
    ))
}

private func date(_ y: Int, _ m: Int, _ d: Int) -> LocalDate { LocalDate(year: y, month: m, day: d) }

private let now = date(2031, 6, 15)

private func round2(_ n: Double) -> Double { (n * 100).rounded() / 100 }

final class LoanStateAndProgressTests: XCTestCase {
    func testMonthlyRateOf() {
        XCTAssertEqual(Loans.monthlyRate(of: 9.6), 0.008, accuracy: 1e-6)
        XCTAssertEqual(Loans.monthlyRate(of: 0.096), 0.008, accuracy: 1e-6)
        XCTAssertEqual(Loans.monthlyRate(of: 0), 0, accuracy: 1e-12)
    }

    func testCurrencyCode() {
        let regions = [Region(id: "1", name: "A"), Region(id: "2", name: "B")]
        XCTAssertEqual(Loans.currencyCode(regions: regions, loanRegion: "A", baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), "EUR")
        XCTAssertEqual(Loans.currencyCode(regions: regions, loanRegion: "B", baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), "INR")
        XCTAssertEqual(Loans.currencyCode(regions: regions, loanRegion: "Z", baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), "INR")
        XCTAssertEqual(Loans.currencyCode(regions: regions, loanRegion: nil, baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), "INR")
        XCTAssertEqual(Loans.currencyCode(regions: [], loanRegion: "A", baseCurrencyCode: "EUR", secondaryCurrencyCode: "INR"), "INR")
    }

    func testGeneratedScheduleBaseline() {
        let s = sched()
        XCTAssertEqual(s.count, 36)
        XCTAssertEqual(s[0].month, "Nov 2030")
        XCTAssertEqual(s[0].emiAmount, 3815.97, accuracy: 0.005)
        XCTAssertEqual(s[0].interestPaid, 900, accuracy: 0.005)
        XCTAssertEqual(s[0].principlePaid, 2915.97, accuracy: 0.005)
        XCTAssertEqual(s[0].closingBalance, 117084.03, accuracy: 0.005)
        XCTAssertEqual(s[35].month, "Oct 2033")
        XCTAssertEqual(s[35].closingBalance, 0, accuracy: 1e-9)
    }

    func testLoanStateNoneForEmptyEvenWithClosedOn() {
        XCTAssertEqual(Loans.loanState([], now: now), LoanState.none)
        XCTAssertEqual(Loans.loanState([], now: now, closedOn: "2031-01"), LoanState.none)
    }

    func testLoanStateActiveWhileMonthsRemain() {
        XCTAssertEqual(Loans.loanState(sched(), now: now), .active)
    }

    func testLoanStateClosedOnceLastMonthReached() {
        XCTAssertEqual(Loans.loanState(sched(), now: date(2033, 12, 1)), .closed)
        let s = sched()
        XCTAssertEqual(s[s.count - 1].month, "Oct 2033")
        XCTAssertEqual(Loans.loanState(s, now: date(2033, 9, 30)), .active)
        XCTAssertEqual(Loans.loanState(s, now: date(2033, 10, 1)), .closed)
    }

    func testLoanStateClosedWhenEveryInstalmentPaid() {
        let paid = sched().map { e -> EMIEntry in
            var copy = e
            copy.paid = true
            return copy
        }
        XCTAssertEqual(Loans.loanState(paid, now: now), .closed)
    }

    func testLoanStateClosedWhenNothingLeftAfterFinalPrepayment() {
        let s = sched([PartClosure(month: "Jan 2031", amount: 200000)])
        XCTAssertEqual(s.count, 3)
        XCTAssertEqual(Loans.loanState(s, now: now), .closed)
        XCTAssertEqual(Loans.loanState(s, now: date(2030, 11, 20)), .active)
    }

    func testClosedOnForcesClosedAndMalformedIgnored() {
        let early = date(2030, 11, 20)
        XCTAssertEqual(Loans.loanState(sched(), now: early, closedOn: "2031-01"), .closed)
        XCTAssertEqual(Loans.loanState(sched(), now: early, closedOn: "2031-13"), .active)
        XCTAssertEqual(Loans.loanState(sched(), now: early, closedOn: "soon"), .active)
        XCTAssertEqual(Loans.loanState(sched(), now: early, closedOn: ""), .active)
        XCTAssertEqual(Loans.loanState(sched(), now: early, closedOn: nil), .active)
    }

    func testParseClosedOn() {
        XCTAssertEqual(Loans.parseClosedOn("2031-03"), YearMonth(year: 2031, month: 3))
        XCTAssertNil(Loans.parseClosedOn("2031-00"))
        XCTAssertNil(Loans.parseClosedOn("2031-3"))
        XCTAssertNil(Loans.parseClosedOn(nil))
    }

    func testFlowAmountsNilWithoutSchedule() {
        XCTAssertNil(Loans.flowAmounts([], now: now, state: LoanState.none))
    }

    func testFlowAmountsReportProgressWhileActive() {
        guard let a = Loans.flowAmounts(sched(), now: now, state: .active) else { return XCTFail("nil") }
        XCTAssertGreaterThan(a.paid, 0)
        XCTAssertGreaterThan(a.remaining, 0)
        XCTAssertEqual(a.paid + a.remaining, 120000, accuracy: 0.5)
        XCTAssertEqual(a.endLabel, "Oct 2033")
    }

    func testFlowAmountsFullyPaidWhenClosed() {
        guard let a = Loans.flowAmounts(sched(), now: date(2030, 11, 20), state: .closed) else { return XCTFail("nil") }
        XCTAssertEqual(a.remaining, 0, accuracy: 1e-9)
        XCTAssertEqual(a.paid, 120000, accuracy: 0.5)
    }

    func testFlowParams() {
        XCTAssertEqual(Loans.flowParams(paid: 0, remaining: 100, closed: false), LoanFlowParams(pct: 0, coins: 2, dur: 4.5))
        let streaming = Loans.flowParams(paid: 99, remaining: 1, closed: false)
        XCTAssertEqual(streaming.coins, 6)
        XCTAssertEqual(streaming.dur, 2.4, accuracy: 1e-9)
        let mid = Loans.flowParams(paid: 50, remaining: 50, closed: false)
        XCTAssertEqual(mid.pct, 0.5, accuracy: 1e-9)
        XCTAssertEqual(mid.coins, 4)
        XCTAssertEqual(mid.dur, 3.5, accuracy: 1e-9)
        XCTAssertEqual(Loans.flowParams(paid: 100, remaining: 0, closed: true), LoanFlowParams(pct: 1, coins: 6, dur: 1.6))
        XCTAssertEqual(Loans.flowParams(paid: 0, remaining: 0, closed: false).pct, 0, accuracy: 1e-12)
        XCTAssertEqual(Loans.flowParams(paid: Double.nan, remaining: 10, closed: false).pct, 0, accuracy: 1e-12)
        XCTAssertLessThanOrEqual(Loans.flowParams(paid: 500, remaining: -100, closed: false).coins, 6)
    }

    // MARK: celebration

    private func keys(_ raw: String) -> [String] {
        guard let data = raw.data(using: .utf8),
              let object = try? JSONSerialization.jsonObject(with: data, options: []),
              let array = object as? [Any] else { return [] }
        return array.compactMap { $0 as? String }
    }

    func testCelebrationKey() {
        XCTAssertEqual(Loans.celebrationKey(HomeLoan(loanName: "Home", loanPrincipal: 5, loanStartDate: "2030-11-01", loanSanctioned: 9)), "Home|2030-11-01|5")
        XCTAssertEqual(Loans.celebrationKey(HomeLoan(loanName: "Home", loanPrincipal: 0, loanStartDate: "2030-11-01", loanSanctioned: 9)), "Home|2030-11-01|9")
        XCTAssertEqual(Loans.celebrationKey(nil), "||0")
        let car = Loans.celebrationKey(HomeLoan(loanName: "Car", loanPrincipal: 5, loanStartDate: "2040-01-01", loanSanctioned: 0))
        let home = Loans.celebrationKey(HomeLoan(loanName: "Home", loanPrincipal: 5, loanStartDate: "2030-11-01", loanSanctioned: 0))
        XCTAssertNotEqual(car, home)
    }

    func testMarkCelebratedOnceAndReadBack() {
        let one = Loans.markCelebrated(nil, key: "a")
        XCTAssertEqual(keys(one), ["a"])
        XCTAssertEqual(Loans.markCelebrated(one, key: "a"), one)
        let two = Loans.markCelebrated(one, key: "b")
        XCTAssertTrue(Loans.hasCelebrated(two, key: "a"))
        XCTAssertTrue(Loans.hasCelebrated(two, key: "b"))
        XCTAssertFalse(Loans.hasCelebrated(two, key: "c"))
    }

    func testCelebrationSurvivesCorruptStorage() {
        XCTAssertFalse(Loans.hasCelebrated("not json", key: "a"))
        XCTAssertFalse(Loans.hasCelebrated("{\"a\":1}", key: "a"))
        XCTAssertFalse(Loans.hasCelebrated(nil, key: "a"))
        XCTAssertEqual(keys(Loans.markCelebrated("not json", key: "a")), ["a"])
        XCTAssertEqual(keys(Loans.markCelebrated("[1,\"x\"]", key: "a")), ["x", "a"])
    }

    // MARK: months elapsed / closed label

    func testMonthsElapsed() {
        XCTAssertEqual(Loans.monthsElapsed(sched(), now: date(2030, 10, 31)), 0)
        XCTAssertEqual(Loans.monthsElapsed(sched(), now: date(2030, 11, 1)), 1)
        XCTAssertEqual(Loans.monthsElapsed(sched(), now: date(2031, 1, 20)), 3)
        XCTAssertEqual(Loans.monthsElapsed(sched(), now: date(2040, 1, 1)), 36)
        XCTAssertEqual(Loans.monthsElapsed([], now: now), 0)
    }

    func testClosedMonthLabel() {
        XCTAssertEqual(Loans.closedMonthLabel(sched(), closedOn: "2031-03"), "Mar 2031")
        XCTAssertEqual(Loans.closedMonthLabel(sched(), closedOn: "bad"), "Oct 2033")
        XCTAssertEqual(Loans.closedMonthLabel(sched(), closedOn: nil), "Oct 2033")
        XCTAssertEqual(Loans.closedMonthLabel([], closedOn: nil), "")
    }

    func testSettingPaidOnlyTouchesTheNamedMonth() {
        let s = sched()
        let out = Loans.settingPaid(s, month: "Dec 2030", paid: true)
        XCTAssertTrue(out[1].paid)
        XCTAssertFalse(out[0].paid)
        XCTAssertFalse(out[2].paid)
        XCTAssertEqual(Loans.settingPaid(s, month: "Foo 1999", paid: true), s)
    }
}

final class LoanSummaryTests: XCTestCase {
    func testEmptyScheduleIsZeroed() {
        let z = Loans.emiSummaryOf([], originalTenureMonths: 36, startDate: "2030-11-01")
        XCTAssertEqual(z.actualTotalPayment, 0, accuracy: 1e-12)
        XCTAssertEqual(z.partClosureEntries, [])
        XCTAssertEqual(z.actualEndDate, "")
    }

    func testPlainScheduleTotals() {
        let r = Loans.emiSummaryOf(sched(), originalTenureMonths: 36, startDate: "2030-11-01")
        XCTAssertEqual(r.actualTotalPayment, 137374.84, accuracy: 0.01)
        XCTAssertEqual(r.actualTotalInterest, 17374.84, accuracy: 0.01)
        XCTAssertEqual(r.totalPartClosures, 0, accuracy: 1e-12)
        XCTAssertEqual(r.monthsSaved, 0)
        XCTAssertEqual(r.actualEndDate, "Oct 2033")
        XCTAssertEqual(r.originalEndDate, "Nov 2033")
    }

    func testPrepaymentsCountAsPaymentsAndReportMonthsSaved() {
        let s = sched([PartClosure(month: "Jan 2031", amount: 200000)])
        let r = Loans.emiSummaryOf(s, originalTenureMonths: 36, startDate: "2030-11-01")
        XCTAssertEqual(r.totalPartClosures, 200000, accuracy: 0.005)
        XCTAssertEqual(r.partClosureEntries.count, 1)
        XCTAssertEqual(r.partClosureEntries[0].month, "Jan 2031")
        XCTAssertEqual(r.partClosureEntries[0].closingBalance, 0, accuracy: 1e-9)
        XCTAssertEqual(r.monthsSaved, 33)
        XCTAssertEqual(r.yearsSaved, 2)
        XCTAssertEqual(r.remainingMonthsSaved, 9)
        XCTAssertEqual(r.actualEndDate, "Jan 2031")
        XCTAssertEqual(r.actualTotalInterest, 2634.23, accuracy: 0.01)
        XCTAssertEqual(r.actualTotalPayment, 211447.91, accuracy: 0.01)
        // English "Mon YYYY"
        XCTAssertNotNil(r.originalEndDate.range(of: "^[A-Z][a-z]{2} [0-9]{4}$", options: .regularExpression))
    }

    func testUnparsableStartDateGivesEmptyOriginalEnd() {
        XCTAssertEqual(Loans.emiSummaryOf(sched(), originalTenureMonths: 36, startDate: "").originalEndDate, "")
    }

    // The prepayment row opens at the balance AFTER the EMI (principalAmount - principlePaid), not opening + closing.
    func testPartClosureOpeningBalanceIsPrincipalMinusPrinciplePaid() {
        let s = sched([PartClosure(month: "Jan 2031", amount: 30000)])
        XCTAssertEqual(s.count, 27)
        guard let e = s.first(where: { $0.month == "Jan 2031" }) else { return XCTFail("Jan 2031 row") }
        XCTAssertEqual(e.principalAmount, 114146.19, accuracy: 0.005)
        XCTAssertEqual(e.principlePaid, 2959.87, accuracy: 0.005)
        let r = Loans.emiSummaryOf(s, originalTenureMonths: 36, startDate: "2030-11-01")
        let entry = r.partClosureEntries[0]
        XCTAssertEqual(entry.openingBalance, 111186.32, accuracy: 0.005)
        XCTAssertEqual(entry.openingBalance, round2(e.principalAmount - e.principlePaid), accuracy: 1e-9)
        XCTAssertNotEqual(entry.openingBalance, e.principalAmount + e.closingBalance, accuracy: 1)
        XCTAssertEqual(entry.amount, 30000, accuracy: 1e-9)
        XCTAssertEqual(entry.closingBalance, 81186.32, accuracy: 0.005)
        XCTAssertEqual(entry.openingBalance - entry.amount, entry.closingBalance, accuracy: 0.01)
        XCTAssertEqual(r.actualTotalInterest, 10229.20, accuracy: 0.01)
        XCTAssertEqual(r.actualTotalPayment, 130229.20, accuracy: 0.01)
        XCTAssertEqual(r.monthsSaved, 9)
    }

    private let hl = HomeLoan(
        loanPrincipal: 120000, annualInterestRate: 0.09, loanStartDate: "2030-11-01", loanSanctioned: 120000,
        interestRate: 0.09, loanTenureMonths: 36, emiAmount: 3816
    )

    func testLoanSummaryMergesLoanAndProjectCost() {
        let r = Loans.loanSummary(homeLoan: hl, schedule: sched(), transactionsTotal: 200000)
        XCTAssertEqual(r.propertyCost, 200000, accuracy: 1e-9)
        XCTAssertEqual(r.loanAmount, 120000, accuracy: 1e-9)
        XCTAssertEqual(r.ownMoney, 80000, accuracy: 1e-9)
        XCTAssertEqual(r.loanShare, 0.6, accuracy: 1e-6)
        XCTAssertEqual(r.rate, 0.09, accuracy: 1e-6)
        XCTAssertEqual(r.emi, 3816, accuracy: 1e-9)
        XCTAssertEqual(r.tenureMonths, 36)
        XCTAssertEqual(r.actualMonths, 36)
        XCTAssertEqual(r.startMonth, "Nov 2030")
        XCTAssertEqual(r.endMonth, "Oct 2033")
        XCTAssertEqual(r.interestTotal, 17374.84, accuracy: 0.01)
        XCTAssertEqual(r.prepayTotal, 0, accuracy: 1e-12)
        XCTAssertEqual(r.prepayEntries, [])
        XCTAssertEqual(r.monthsSaved, 0)
    }

    func testOwnMoneyFlooredAndShareCappedWhenLoanExceedsCost() {
        let r = Loans.loanSummary(homeLoan: hl, schedule: sched(), transactionsTotal: 50000)
        XCTAssertEqual(r.ownMoney, 0, accuracy: 1e-12)
        XCTAssertEqual(r.loanShare, 1, accuracy: 1e-12)
    }

    func testPropertyCostFallsBackToProjectCostThenZero() {
        var withFallback = hl
        withFallback.propertyLoan = .object(["totalProjectCost": .number(300000)])
        XCTAssertEqual(Loans.loanSummary(homeLoan: withFallback, schedule: sched(), transactionsTotal: 0).propertyCost, 300000, accuracy: 1e-9)
        let none = Loans.loanSummary(homeLoan: hl, schedule: sched(), transactionsTotal: 0)
        XCTAssertEqual(none.propertyCost, 0, accuracy: 1e-12)
        XCTAssertEqual(none.loanShare, 0, accuracy: 1e-12)
        XCTAssertEqual(none.ownMoney, 0, accuracy: 1e-12)
    }

    func testSanctionedPercentRateAndFirstEmiFallbacks() {
        let loan = HomeLoan(loanStartDate: "2030-11-01", loanSanctioned: 120000, interestRate: 9, loanTenureMonths: 36)
        let s = sched()
        let r = Loans.loanSummary(homeLoan: loan, schedule: s, transactionsTotal: 0)
        XCTAssertEqual(r.loanAmount, 120000, accuracy: 1e-9)
        XCTAssertEqual(r.rate, 0.09, accuracy: 1e-6)
        XCTAssertEqual(r.emi, s[0].emiAmount, accuracy: 1e-9)
    }

    func testSummaryReportsPrepaymentsMonthsAndInterestSaved() {
        let s = sched([PartClosure(month: "Jan 2031", amount: 200000)])
        let r = Loans.loanSummary(homeLoan: hl, schedule: s, transactionsTotal: 0)
        XCTAssertEqual(r.prepayTotal, 200000, accuracy: 0.005)
        XCTAssertEqual(r.prepayEntries.count, 1)
        XCTAssertEqual(r.monthsSaved, 33)
        // 3815.97 x 36 - 120000 - 2634.23
        XCTAssertEqual(r.interestSaved, 14740.69, accuracy: 0.02)
    }

    func testSummarySafeWithEmptyLoan() {
        let r = Loans.loanSummary(homeLoan: HomeLoan(), schedule: [], transactionsTotal: 0)
        XCTAssertEqual(r.loanAmount, 0, accuracy: 1e-12)
        XCTAssertEqual(r.emi, 0, accuracy: 1e-12)
        XCTAssertEqual(r.startMonth, "")
        XCTAssertEqual(r.interestSaved, 0, accuracy: 1e-12)
    }

    func testExtraCostsAddRegistrationAndConstruction() {
        let loan = HomeLoan(loanPrincipal: 1000, loanTenureMonths: 12, propertyLoan: .object(["extraCostRegistration": .number(40), "extraCostConstruction": .number(60)]))
        XCTAssertEqual(Loans.loanSummary(homeLoan: loan, schedule: [], transactionsTotal: 0).extraCosts, 100, accuracy: 1e-9)
        XCTAssertEqual(Loans.loanSummary(homeLoan: HomeLoan(), schedule: [], transactionsTotal: 0).extraCosts, 0, accuracy: 1e-12)
    }

    func testTransactionsTotal() {
        let list: JSONValue = .array([.object(["amount": .number(100000)]), .object(["amount": .number(100000)]), .object(["amount": .string("oops")])])
        XCTAssertEqual(Loans.transactionsTotal(list), 200000, accuracy: 1e-9)
        XCTAssertEqual(Loans.transactionsTotal(nil), 0, accuracy: 1e-12)
    }
}

final class LoanSplitAndPrepaymentTests: XCTestCase {
    func testSplitByYearPrincipalAndPrepayNeverDoubleCount() {
        let s = sched([PartClosure(month: "Mar 2032", amount: 30000)])
        let series = Loans.splitSeries(s, granularity: .year)
        XCTAssertEqual(series.map { $0.label }, ["2030", "2031", "2032", "2033"])
        XCTAssertEqual(series.map { $0.principal }[0], 5853.81, accuracy: 0.01)
        XCTAssertEqual(series[1].principal, 37020.87, accuracy: 0.01)
        XCTAssertEqual(series[2].principal, 42580.51, accuracy: 0.01)
        XCTAssertEqual(series[3].principal, 4544.81, accuracy: 0.01)
        XCTAssertEqual(series[0].interest, 1778.13, accuracy: 0.01)
        XCTAssertEqual(series[1].interest, 8770.77, accuracy: 0.01)
        XCTAssertEqual(series[2].interest, 3211.13, accuracy: 0.01)
        XCTAssertEqual(series[3].interest, 39.81, accuracy: 0.01)
        XCTAssertEqual(series.map { $0.prepay }, [0, 0, 30000, 0])
        let principal = series.reduce(0) { $0 + $1.principal }
        let prepay = series.reduce(0) { $0 + $1.prepay }
        XCTAssertEqual(principal + prepay, 120000, accuracy: 0.5)
        XCTAssertEqual(series[2].total, series[2].principal + series[2].interest + series[2].prepay, accuracy: 0.01)
        XCTAssertEqual(series[2].total, 75791.64, accuracy: 0.02)
    }

    func testPrinciplePaidExcludesPartClosureOfSameRow() {
        let s = sched([PartClosure(month: "Jan 2031", amount: 50000)])
        guard let row = s.first(where: { $0.month == "Jan 2031" }) else { return XCTFail("row") }
        XCTAssertEqual(row.principlePaid + (row.partClosure ?? 0) + row.closingBalance, row.principalAmount, accuracy: 0.5)
        XCTAssertLessThan(row.principlePaid, 10000)
    }

    func testOneYearLoanByMonth() {
        let s = EMICalculator.generateSchedule(EMIParameters(principal: 12000, annualInterestRate: 0.12, tenureMonths: 6, startDate: "2030-01-01"))
        let series = Loans.splitSeries(s, granularity: .month)
        XCTAssertEqual(series.map { $0.label }, ["Jan 2030", "Feb 2030", "Mar 2030", "Apr 2030", "May 2030", "Jun 2030"])
        XCTAssertTrue(series.allSatisfy { $0.prepay == 0 })
        XCTAssertEqual(Loans.splitGranularity(s), .month)
        XCTAssertEqual(Loans.splitSeries(s, granularity: .year).count, 1)
    }

    func testSplitEmptyAndMultiYear() {
        XCTAssertEqual(Loans.splitSeries([], granularity: .year), [])
        XCTAssertEqual(Loans.splitGranularity([]), .month)
        XCTAssertEqual(Loans.splitGranularity(sched()), .year)
    }

    func testSplitShares() {
        let shares = Loans.splitShares([SplitPoint(label: "a", principal: 60, interest: 30, prepay: 10, total: 100)])
        XCTAssertEqual(shares.principalPct, 70)
        XCTAssertEqual(shares.interestPct, 30)
        let none = Loans.splitShares([])
        XCTAssertEqual(none.principalPct, 0)
        XCTAssertEqual(none.interestPct, 0)
    }

    // MARK: simulateRemaining

    func testSimulateRemainingGuards() {
        func zero(_ r: (months: Int, interest: Double)) {
            XCTAssertEqual(r.months, 0)
            XCTAssertEqual(r.interest, 0, accuracy: 1e-12)
        }
        zero(Loans.simulateRemaining(balance: 0, monthlyRate: 0.01, emi: 100))
        zero(Loans.simulateRemaining(balance: -5, monthlyRate: 0.01, emi: 100))
        zero(Loans.simulateRemaining(balance: 1000, monthlyRate: 0.01, emi: 0))
        zero(Loans.simulateRemaining(balance: 1000, monthlyRate: 0.01, emi: 10)) // emi == interest: never amortises
        zero(Loans.simulateRemaining(balance: 1000, monthlyRate: 0.01, emi: 5))
        let free = Loans.simulateRemaining(balance: 1200, monthlyRate: 0, emi: 100)
        XCTAssertEqual(free.months, 12)
        XCTAssertEqual(free.interest, 0, accuracy: 1e-12)
        XCTAssertLessThanOrEqual(Loans.simulateRemaining(balance: 1000, monthlyRate: 0.01, emi: 11).months, 1200)
    }

    // MARK: prepayment rows

    private func withPrepay(_ closures: [(String, Double)]) -> [EMIEntry] {
        sched(closures.map { PartClosure(month: $0.0, amount: $0.1) })
    }

    func testNoPrepaymentsGivesEmptyRows() {
        XCTAssertEqual(Loans.prepaymentRows(sched(), now: date(2031, 1, 15), annualRate: rate), [])
        XCTAssertEqual(Loans.prepaymentRows([], now: date(2031, 1, 15), annualRate: rate), [])
    }

    func testMadeVersusPlannedAroundMonthBoundary() {
        let s = withPrepay([("Jan 2031", 30000), ("Mar 2031", 10000)])
        let jan31 = Loans.prepaymentRows(s, now: date(2031, 1, 31), annualRate: rate)
        XCTAssertEqual(jan31.map { $0.month }, ["Jan 2031", "Mar 2031"])
        XCTAssertEqual(jan31.map { $0.status }, [.made, .planned])
        XCTAssertEqual(Loans.prepaymentRows(s, now: date(2030, 12, 31), annualRate: rate).map { $0.status }, [.planned, .planned])
        XCTAssertEqual(Loans.prepaymentRows(s, now: date(2031, 2, 1), annualRate: rate).map { $0.status }, [.made, .planned])
    }

    func testRowBalancesAndSavingsEstimates() {
        let s = withPrepay([("Jan 2031", 30000)])
        let rows = Loans.prepaymentRows(s, now: date(2031, 6, 1), annualRate: rate)
        XCTAssertEqual(rows.count, 1)
        let row = rows[0]
        let e = s[row.scheduleIndex]
        XCTAssertEqual(row.amount, 30000, accuracy: 1e-9)
        XCTAssertEqual(row.balanceBefore, 111186.32, accuracy: 0.005)
        XCTAssertEqual(row.balanceBefore, e.principalAmount - e.principlePaid, accuracy: 0.005)
        XCTAssertEqual(row.balanceAfter, e.closingBalance, accuracy: 1e-9)
        XCTAssertEqual(row.balanceBefore - row.amount, row.balanceAfter, accuracy: 0.01)
        XCTAssertGreaterThan(row.interestSaved, 0)
        XCTAssertGreaterThan(row.monthsSaved, 0)
        XCTAssertLessThan(row.monthsSaved, 36)
    }

    func testClearingPrepaymentSavesAllRemainingMonths() {
        let s = withPrepay([("Jan 2031", 200000)])
        let rows = Loans.prepaymentRows(s, now: date(2031, 6, 1), annualRate: rate)
        XCTAssertEqual(rows.count, 1)
        let row = rows[0]
        XCTAssertEqual(row.balanceAfter, 0, accuracy: 1e-9)
        let before = Loans.simulateRemaining(balance: row.balanceBefore, monthlyRate: rate / 12, emi: s[row.scheduleIndex].emiAmount)
        XCTAssertEqual(row.monthsSaved, before.months)
        XCTAssertEqual(row.interestSaved, before.interest, accuracy: 0.005)
    }

    func testPercentageRateEqualsFraction() {
        let s = withPrepay([("Jan 2031", 30000)])
        let a = Loans.prepaymentRows(s, now: date(2031, 6, 1), annualRate: 9)
        let b = Loans.prepaymentRows(s, now: date(2031, 6, 1), annualRate: 0.09)
        XCTAssertEqual(a[0].interestSaved, b[0].interestSaved, accuracy: 1e-9)
        XCTAssertEqual(a[0].monthsSaved, b[0].monthsSaved)
    }

    func testPrepaymentTotalsSplitMadeAndPlanned() {
        let s = withPrepay([("Jan 2031", 30000), ("Mar 2031", 10000)])
        let rows = Loans.prepaymentRows(s, now: date(2031, 1, 10), annualRate: rate)
        XCTAssertEqual(Loans.prepaymentTotals(rows), PrepaymentTotals(count: 2, total: 40000, made: 30000, planned: 10000))
        XCTAssertEqual(Loans.prepaymentTotals([]), PrepaymentTotals(count: 0, total: 0, made: 0, planned: 0))
    }

    func testMarkersYearlyShareABucketMonthlyUseMonthKey() {
        let s = withPrepay([("Jan 2031", 30000), ("Mar 2031", 10000)])
        let rows = Loans.prepaymentRows(s, now: date(2031, 1, 10), annualRate: rate)
        let years = Loans.splitSeries(s, granularity: .year)
        let yearly = Loans.prepaymentMarkers(rows, series: years, granularity: .year)
        XCTAssertEqual(yearly.count, 2)
        XCTAssertEqual(yearly[0].seriesIndex, yearly[1].seriesIndex)
        XCTAssertEqual(years[yearly[0].seriesIndex].label, "2031")
        let months = Loans.splitSeries(s, granularity: .month)
        let monthly = Loans.prepaymentMarkers(rows, series: months, granularity: .month)
        XCTAssertEqual(monthly.count, 2)
        XCTAssertEqual(months[monthly[0].seriesIndex].label, "Jan 2031")
        XCTAssertEqual(months[monthly[1].seriesIndex].label, "Mar 2031")
        XCTAssertEqual(monthly[0].month, "Jan 2031")
        XCTAssertEqual(monthly[0].amount, 30000, accuracy: 1e-9)
        XCTAssertEqual(monthly[0].status, .made)
        let stranger = [SplitPoint(label: "1999", principal: 1, interest: 1, prepay: 0, total: 2)]
        XCTAssertEqual(Loans.prepaymentMarkers(rows, series: stranger, granularity: .year), [])
    }

    // MARK: schedule rows

    func testScheduleRowsAddPrepaymentRowsWithBalanceInvariants() {
        let s = withPrepay([("Jan 2031", 30000), ("Mar 2031", 10000)])
        let rows = Loans.scheduleRows(s, now: date(2031, 1, 10))
        XCTAssertEqual(rows.count, s.count + 2)
        for (i, row) in rows.enumerated() {
            if row.kind == .prepay {
                let prev = rows[i - 1]
                XCTAssertEqual(prev.entry.month, row.entry.month)
                XCTAssertEqual(row.key, row.entry.month + "#prepay")
                XCTAssertEqual(row.opening, prev.closing, accuracy: 1e-9)
                XCTAssertEqual(row.closing, row.entry.closingBalance, accuracy: 1e-9)
                XCTAssertEqual(round2(row.opening - (row.entry.partClosure ?? 0)), max(0, row.closing), accuracy: 0.005)
                XCTAssertNotNil(row.status)
            } else {
                XCTAssertEqual(row.key, row.entry.month)
                XCTAssertEqual(row.opening, row.entry.principalAmount, accuracy: 1e-9)
            }
        }
        XCTAssertEqual(rows.filter { $0.kind == .emi }.count, s.count)
        XCTAssertEqual(rows.first(where: { $0.key == "Jan 2031#prepay" })?.status, .made)
        XCTAssertEqual(rows.first(where: { $0.key == "Mar 2031#prepay" })?.status, .planned)
        for index in 1..<rows.count where rows[index].kind == .emi {
            XCTAssertEqual(rows[index].opening, rows[index - 1].closing, accuracy: 1e-9)
        }
    }

    func testScheduleRowsWithoutPrepaymentsIsOnePerMonth() {
        let s = sched()
        XCTAssertEqual(Loans.scheduleRows(s, now: date(2031, 1, 1)).count, s.count)
    }

    func testScheduleRowsForPdfKeepsStepLastAndPrepaymentMonths() {
        let s = withPrepay([("Mar 2031", 10000)])
        let rows = Loans.scheduleRowsForPdf(s, now: date(2031, 1, 10), step: 6)
        let months = rows.filter { $0.kind == .emi }.map { $0.entry.month }
        XCTAssertTrue(months.contains(s[0].month))
        XCTAssertTrue(months.contains(s[6].month))
        XCTAssertTrue(months.contains("Mar 2031"))
        XCTAssertTrue(months.contains(s[s.count - 1].month))
        XCTAssertFalse(months.contains(s[1].month))
        XCTAssertTrue(rows.contains { $0.key == "Mar 2031#prepay" })
    }
}

final class LoanPartClosureEditTests: XCTestCase {
    private let r = monthlyRate

    private func edit(_ s: [EMIEntry], _ month: String, _ value: Double?, rate: Double = monthlyRate) -> [EMIEntry] {
        Loans.applyPartClosureEdit(s, month: month, value: value, monthlyRate: rate)?.schedule ?? []
    }

    private func expectInvariants(_ s: [EMIEntry], file: StaticString = #filePath, line: UInt = #line) {
        for (i, e) in s.enumerated() {
            let expected = max(0, round2(e.principalAmount - e.principlePaid - (e.partClosure ?? 0)))
            XCTAssertEqual(e.closingBalance, expected, accuracy: 0.005, "closing of \(e.month)", file: file, line: line)
            if i + 1 < s.count {
                XCTAssertEqual(s[i + 1].principalAmount, e.closingBalance, accuracy: 1e-9, "opening after \(e.month)", file: file, line: line)
            }
        }
    }

    func testUnknownMonthReturnsNil() {
        XCTAssertNil(Loans.applyPartClosureEdit(sched(), month: "Foo 1999", value: 1, monthlyRate: r))
    }

    func testRecalculatesFollowingMonthsAndShortensLoan() {
        let s = sched()
        guard let result = Loans.applyPartClosureEdit(s, month: s[5].month, value: 40000, monthlyRate: r) else { return XCTFail("nil") }
        XCTAssertTrue(result.recalculated)
        let out = result.schedule
        XCTAssertEqual(out[5].partClosure, 40000)
        XCTAssertEqual(out[5].closingBalance, s[5].closingBalance - 40000, accuracy: 0.5)
        XCTAssertLessThan(out.count, s.count)
        XCTAssertEqual(out[out.count - 1].closingBalance, 0, accuracy: 1e-9)
        XCTAssertEqual(out[6].principalAmount, out[5].closingBalance, accuracy: 1e-9)
    }

    func testClearedPartClosureIsZeroAndBalanceConsistent() {
        let s = sched()
        let withPc = edit(s, s[5].month, 1000)
        let cleared = edit(withPc, s[5].month, nil)
        XCTAssertEqual(cleared[5].partClosure, 0)
        XCTAssertEqual(cleared[5].closingBalance, s[5].closingBalance, accuracy: 0.5)
    }

    func testKeepsLaterPartClosuresWhenRecalculating() {
        let s = sched()
        let first = edit(s, s[20].month, 5000)
        let second = edit(first, s[5].month, 2000)
        XCTAssertEqual(second.first(where: { $0.month == s[20].month })?.partClosure, 5000)
    }

    func testClosureThatClearsLoanThenZeroRestoresFullSchedule() {
        let s = sched()
        let cleared = edit(s, s[5].month, 1_000_000)
        XCTAssertEqual(cleared.count, 6)
        XCTAssertEqual(cleared[5].closingBalance, 0, accuracy: 1e-9)
        let back = edit(cleared, s[5].month, 0)
        XCTAssertEqual(back.map { $0.month }, s.map { $0.month })
        for (i, e) in back.enumerated() {
            XCTAssertLessThan(abs(e.closingBalance - s[i].closingBalance), 1, "row \(i)")
        }
        XCTAssertEqual(back[back.count - 1].closingBalance, 0, accuracy: 1e-9)
        XCTAssertFalse(back[6].paid)
    }

    func testReducingAClosureExtendsScheduleWithConsecutiveMonthKeys() {
        let s = sched()
        let big = edit(s, s[5].month, 100000)
        let smaller = edit(big, s[5].month, 20000)
        XCTAssertGreaterThan(smaller.count, big.count)
        XCTAssertLessThan(smaller.count, s.count)
        XCTAssertEqual(smaller[smaller.count - 1].closingBalance, 0, accuracy: 1e-9)
        for (i, e) in smaller.enumerated() {
            XCTAssertEqual(e.month, s[i].month)
        }
    }

    func testKeepsPaidFlagsAndDoesNotLoopWhenEmiCannotAmortise() {
        var s = sched()
        s[8].paid = true
        XCTAssertTrue(edit(s, s[5].month, 1000)[8].paid)
        let stuck = edit(s, s[5].month, 0, rate: 0.5) // interest exceeds the EMI
        XCTAssertGreaterThan(stuck.count, 0)
    }

    func testInvariantsAfterAddingEditingClearingAndLaterClosure() {
        var s = sched()
        s = edit(s, s[4].month, 20000)
        expectInvariants(s)
        s = edit(s, s[4].month, 35000)
        expectInvariants(s)
        let later = s[s.count - 6].month
        s = edit(s, later, 3000)
        expectInvariants(s)
        s = edit(s, s[4].month, 0)
        expectInvariants(s)
        XCTAssertEqual(s[4].partClosure, 0)
    }
}
