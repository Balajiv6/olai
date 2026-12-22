import XCTest
@testable import OlaiCore

/// Mirrors the expectations of client/src/utils/visuals.ts.
final class VisualsTests: XCTestCase {
    func testClamp01() {
        XCTAssertEqual(Visuals.clamp01(-1), 0)
        XCTAssertEqual(Visuals.clamp01(0.4), 0.4)
        XCTAssertEqual(Visuals.clamp01(7), 1)
        XCTAssertEqual(Visuals.clamp01(.nan), 0)
        XCTAssertEqual(Visuals.clamp01(.infinity), 0)
    }

    func testFillFraction() {
        XCTAssertEqual(Visuals.fillFraction(saved: 50, target: 200), 0.25, accuracy: 1e-9)
        XCTAssertEqual(Visuals.fillFraction(saved: 300, target: 200), 1)
        XCTAssertEqual(Visuals.fillFraction(saved: -5, target: 200), 0)
        XCTAssertEqual(Visuals.fillFraction(saved: 10, target: 0), 0)
        XCTAssertEqual(Visuals.fillFraction(saved: 10, target: -4), 0)
    }

    func testVesselMarksAndPercent() {
        XCTAssertEqual(Visuals.vesselMarks, [0.25, 0.5, 0.75, 1.0])
        XCTAssertEqual(Visuals.percentValue(0.6), 60)
        XCTAssertEqual(Visuals.percentValue(0.125), 13) // half rounds up like Math.round
        XCTAssertEqual(Visuals.percentValue(2), 100)
        XCTAssertEqual(Visuals.reachedMark(0), 0)
        XCTAssertEqual(Visuals.reachedMark(0.24), 0)
        XCTAssertEqual(Visuals.reachedMark(0.25), 25)
        XCTAssertEqual(Visuals.reachedMark(0.74), 50)
        XCTAssertEqual(Visuals.reachedMark(1), 100)
        XCTAssertEqual(Visuals.reachedMark(5), 100)
    }

    func testDialAngle() {
        XCTAssertEqual(Visuals.dialAngle(value: 40, min: 40, max: 120), -90)
        XCTAssertEqual(Visuals.dialAngle(value: 80, min: 40, max: 120), 0)
        XCTAssertEqual(Visuals.dialAngle(value: 120, min: 40, max: 120), 90)
        XCTAssertEqual(Visuals.dialAngle(value: 500, min: 40, max: 120), 90)
        XCTAssertEqual(Visuals.dialAngle(value: 10, min: 40, max: 120), -90)
        XCTAssertEqual(Visuals.dialAngle(value: 5, min: 10, max: 10), -90)
    }

    func testSpendBreakdownMergesAndDropsNonPositive() {
        let items = [
            Visuals.SpendItem(name: "Food", amount: 10),
            Visuals.SpendItem(name: "Rent", amount: 100),
            Visuals.SpendItem(name: "Food", amount: 15),
            Visuals.SpendItem(name: "Zero", amount: 0),
            Visuals.SpendItem(name: "Refund", amount: -5),
        ]
        let result = Visuals.buildSpendBreakdown(items)
        XCTAssertEqual(result, [
            Visuals.SpendItem(name: "Rent", amount: 100),
            Visuals.SpendItem(name: "Food", amount: 25),
        ])
    }

    func testSpendBreakdownFoldsTheRestIntoOther() {
        let items = (1...7).map { Visuals.SpendItem(name: "c\($0)", amount: Double($0)) }
        let result = Visuals.buildSpendBreakdown(items, maxItems: 3, otherLabel: "Rest")
        XCTAssertEqual(result.map { $0.name }, ["c7", "c6", "c5", "Rest"])
        XCTAssertEqual(result.last?.amount, 1 + 2 + 3 + 4)
    }

    func testSpendBreakdownEmptyAndTies() {
        XCTAssertTrue(Visuals.buildSpendBreakdown([]).isEmpty)
        let tied = Visuals.buildSpendBreakdown([
            Visuals.SpendItem(name: "b", amount: 5),
            Visuals.SpendItem(name: "a", amount: 5),
        ])
        XCTAssertEqual(tied.map { $0.name }, ["b", "a"])
    }

    func testWaterfall() {
        let spend = [Visuals.SpendItem(name: "Rent", amount: 400), Visuals.SpendItem(name: "Food", amount: 100)]
        let steps = Visuals.buildWaterfall(income: 1000, spend: spend, incomeLabel: "Income", leftLabel: "Left")
        XCTAssertEqual(steps.map { $0.label }, ["Income", "Rent", "Food", "Left"])
        XCTAssertEqual(steps.map { $0.value }, [1000, -400, -100, 500])
        XCTAssertEqual(steps.first?.kind, .total)
        XCTAssertEqual(steps[1].kind, .delta)
        XCTAssertEqual(steps.last?.kind, .total)
    }

    func testWaterfallOverspentIsNegative() {
        let steps = Visuals.buildWaterfall(
            income: 100,
            spend: [Visuals.SpendItem(name: "Big", amount: 130)],
            incomeLabel: "In",
            leftLabel: "Left"
        )
        XCTAssertEqual(steps.last?.value, -30)
    }

    func testWaterfallSpans() {
        let steps = Visuals.buildWaterfall(
            income: 1000,
            spend: [Visuals.SpendItem(name: "Rent", amount: 400), Visuals.SpendItem(name: "Food", amount: 100)],
            incomeLabel: "Income",
            leftLabel: "Left"
        )
        let spans = Visuals.waterfallSpans(steps)
        XCTAssertEqual(spans.map { $0.start }, [0, 1000, 600, 0])
        XCTAssertEqual(spans.map { $0.end }, [1000, 600, 500, 500])
    }

    func testLoanPaidFraction() {
        let schedule = [
            EMIEntry(month: "Jan 2026", principalAmount: 1000, principalPaidSoFar: 100),
            EMIEntry(month: "Feb 2026", principalAmount: 1000, principalPaidSoFar: 250),
            EMIEntry(month: "Mar 2026", principalAmount: 1000, principalPaidSoFar: 500),
            EMIEntry(month: "Apr 2026", principalAmount: 1000, principalPaidSoFar: 1000),
        ]
        let calendar = utcCalendar()
        XCTAssertEqual(Visuals.loanPaidFraction(schedule, now: utcDate(2025, 12, 15), calendar: calendar), 0)
        XCTAssertEqual(Visuals.loanPaidFraction(schedule, now: utcDate(2026, 2, 10), calendar: calendar), 0.25, accuracy: 1e-9)
        XCTAssertEqual(Visuals.loanPaidFraction(schedule, now: utcDate(2026, 3, 31), calendar: calendar), 0.5, accuracy: 1e-9)
        XCTAssertEqual(Visuals.loanPaidFraction(schedule, now: utcDate(2030, 1, 1), calendar: calendar), 1)
        XCTAssertEqual(Visuals.loanPaidFraction([], now: Date()), 0)
    }

    func testVesselSummaryText() {
        XCTAssertEqual(Visuals.vesselSummary(title: "Holiday", fraction: 0.6), "Holiday, 60 percent saved")
    }
}
