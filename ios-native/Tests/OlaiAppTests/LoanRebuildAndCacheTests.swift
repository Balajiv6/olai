import XCTest
import OlaiCore
@testable import Olai

@MainActor
final class LoanRebuildAndCacheTests: XCTestCase {
    /// 15 December 2026, noon local time.
    private var now: Date {
        Calendar.current.date(from: DateComponents(year: 2026, month: 12, day: 15, hour: 12)) ?? Date()
    }

    private func parameters(principal: Double = 100_000) -> EMIParameters {
        EMIParameters(principal: principal, annualInterestRate: 0.09, tenureMonths: 24, startDate: "2026-01-01")
    }

    func testRebuildKeepsPrepaymentsAndPaidFlags() {
        var withClosure = parameters()
        withClosure.existingPartClosures = [PartClosure(month: "Jun 2026", amount: 5_000)]
        var previous = EMICalculator.generateSchedule(withClosure)
        previous[0].paid = true
        previous[1].paid = true

        let rebuilt = LoanScheduleRebuild.rebuild(parameters: parameters(principal: 120_000), previous: previous)

        XCTAssertTrue(rebuilt[0].paid)
        XCTAssertTrue(rebuilt[1].paid)
        XCTAssertFalse(rebuilt[2].paid)
        XCTAssertEqual(rebuilt.first(where: { $0.month == "Jun 2026" })?.partClosure, 5_000)
        let plain = EMICalculator.generateSchedule(parameters(principal: 120_000))
        XCTAssertLessThanOrEqual(rebuilt.count, plain.count)
    }

    func testScheduleWouldChangeOnlyWhenAnInputThatAffectsItChanged() {
        let schedule = EMICalculator.generateSchedule(parameters())
        var loan = HomeLoan()
        loan.loanPrincipal = 100_000
        loan.annualInterestRate = 0.09
        loan.loanStartDate = "2026-01-01"
        loan.loanTenureMonths = 24
        loan.prepaymentAmount = 0

        XCTAssertFalse(LoanScheduleRebuild.scheduleWouldChange(parameters: parameters(), loan: loan, previous: schedule))
        XCTAssertTrue(LoanScheduleRebuild.scheduleWouldChange(parameters: parameters(principal: 90_000), loan: loan, previous: schedule))
        XCTAssertTrue(LoanScheduleRebuild.scheduleWouldChange(parameters: parameters(), loan: loan, previous: []))
    }

    func testSaveLoanWithSameInputsKeepsTheSchedule() {
        let store = AppStore(persistence: nil, now: now)
        store.saveLoan(parameters: parameters(), regionName: nil)
        store.setLoanPaid(month: store.data.emiSchedule[0].month, paid: true)
        _ = store.setPrepayment(month: "Jun 2026", amount: 4_000)
        let before = store.data.emiSchedule

        store.saveLoan(parameters: parameters(), regionName: "Home")

        XCTAssertEqual(store.data.emiSchedule, before)
        XCTAssertEqual(store.data.homeLoan.loanRegion, "Home")
    }

    func testTypedSectionCacheFollowsUpdates() {
        let store = AppStore(persistence: nil, now: now)
        XCTAssertTrue(store.todos.isEmpty)

        let item = TodoItem(
            id: "a", name: "One", priority: TodoPriority.medium.rawValue,
            status: TodoStatus.yetToStart.rawValue, category: "General", isAppointment: false
        )
        store.upsertTodo(item)
        XCTAssertEqual(store.todos.count, 1)
        XCTAssertEqual(store.todos.count, 1)

        var second = item
        second.id = "b"
        store.upsertTodo(second)
        XCTAssertEqual(store.todos.count, 2)

        store.resetAllData()
        XCTAssertTrue(store.todos.isEmpty)
    }

    func testPatchFitnessDayUsesTheStoreClock() {
        let store = AppStore(persistence: nil, now: now)
        let key = FitnessHub.dayKey(store.today)
        store.addWater(ml: 250, key: key)
        XCTAssertEqual(store.fitnessLog[key]?.waterMl, 250)
    }
}
