import XCTest
import OlaiCore

final class MonthKeyTests: XCTestCase {
    func testKeyFormats() {
        let month = YearMonth(year: 2026, month: 12)
        XCTAssertEqual(month.shortKey, "Dec 2026")
        XCTAssertEqual(month.longKey, "December 2026")
        XCTAssertEqual(month.planKey, "2026-12")
        XCTAssertEqual(YearMonth(year: 2026, month: 3).planKey, "2026-03")
        XCTAssertEqual(month.id, "2026-12")
    }

    func testShortKeysAreEnglishForEveryMonth() {
        let keys = (1...12).map { YearMonth(year: 2026, month: $0).shortKey }
        XCTAssertEqual(keys, ["Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026", "May 2026", "Jun 2026",
                              "Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026", "Dec 2026"])
    }

    func testParsingShortKey() {
        XCTAssertEqual(YearMonth(shortKey: "Jan 2026"), YearMonth(year: 2026, month: 1))
        XCTAssertNil(YearMonth(shortKey: "janvier 2026"))
        XCTAssertNil(YearMonth(shortKey: "Jan"))
        XCTAssertNil(YearMonth(shortKey: "Jan abcd"))
        XCTAssertNil(YearMonth(shortKey: ""))
    }

    func testParsingLongKey() {
        XCTAssertEqual(YearMonth(longKey: "December 2026"), YearMonth(year: 2026, month: 12))
        XCTAssertNil(YearMonth(longKey: "Dec 2026"))
        XCTAssertNil(YearMonth(longKey: "Décembre 2026"))
        XCTAssertNil(YearMonth(longKey: "December"))
    }

    func testParsingPlanKeyAndIsoDates() {
        XCTAssertEqual(YearMonth(planKey: "2026-04"), YearMonth(year: 2026, month: 4))
        XCTAssertEqual(YearMonth(isoDate: "2026-04-30"), YearMonth(year: 2026, month: 4))
        XCTAssertEqual(YearMonth(isoDate: "2026-04-01T23:30:00Z"), YearMonth(year: 2026, month: 4))
        XCTAssertNil(YearMonth(planKey: "2026-13"))
        XCTAssertNil(YearMonth(planKey: "2026-00"))
        XCTAssertNil(YearMonth(planKey: "26-04"))
        XCTAssertNil(YearMonth(planKey: "2026"))
        XCTAssertNil(YearMonth(planKey: ""))
        XCTAssertNil(YearMonth(planKey: "abcd-ef"))
    }

    func testAddingMonthsAcrossYearBoundaries() {
        XCTAssertEqual(YearMonth(year: 2026, month: 11).adding(months: 3), YearMonth(year: 2027, month: 2))
        XCTAssertEqual(YearMonth(year: 2026, month: 1).adding(months: -1), YearMonth(year: 2025, month: 12))
        XCTAssertEqual(YearMonth(year: 2026, month: 1).adding(months: -13), YearMonth(year: 2024, month: 12))
        XCTAssertEqual(YearMonth(year: 2026, month: 6).adding(months: 0), YearMonth(year: 2026, month: 6))
        XCTAssertEqual(YearMonth(year: 2026, month: 12).adding(months: 24), YearMonth(year: 2028, month: 12))
    }

    func testMonthsUntilAndOrdering() {
        let a = YearMonth(year: 2026, month: 11)
        let b = YearMonth(year: 2027, month: 2)
        XCTAssertEqual(a.months(until: b), 3)
        XCTAssertEqual(b.months(until: a), -3)
        XCTAssertLessThan(a, b)
        XCTAssertGreaterThan(b, a)
    }

    func testOutOfRangeMonthIsClamped() {
        XCTAssertEqual(YearMonth(year: 2026, month: 0).month, 1)
        XCTAssertEqual(YearMonth(year: 2026, month: 99).month, 12)
    }

    func testCurrentMonthUsesTheGivenDateAndCalendar() {
        let calendar = utcCalendar()
        let month = YearMonth.current(now: utcDate(2031, 7, 15), calendar: calendar)
        XCTAssertEqual(month, YearMonth(year: 2031, month: 7))
        XCTAssertEqual(YearMonth(date: utcDate(2031, 7, 31), calendar: calendar), month)
    }

    func testConversionsBetweenStoredFormats() {
        XCTAssertEqual(MonthKeys.actualKey(fromPlanKey: "2026-12"), "December 2026")
        XCTAssertEqual(MonthKeys.planKey(fromActualKey: "December 2026"), "2026-12")
        XCTAssertEqual(MonthKeys.planKey(fromEMIKey: "Jan 2026"), "2026-01")
        XCTAssertNil(MonthKeys.actualKey(fromPlanKey: "nonsense"))
        XCTAssertNil(MonthKeys.planKey(fromActualKey: "Dec 2026"))
        XCTAssertNil(MonthKeys.planKey(fromEMIKey: "December 2026"))
    }

    func testDisplayNameIsLocalisedButKeysAreNot() {
        let month = YearMonth(year: 2026, month: 3)
        XCTAssertTrue(month.displayName(locale: Locale(identifier: "en_US")).contains("2026"))
        XCTAssertTrue(month.displayName(locale: Locale(identifier: "fr_FR")).lowercased().contains("mars"))
        XCTAssertEqual(month.longKey, "March 2026")
    }

    func testFirstDayIsTheFirstOfTheMonthInUTC() {
        let day = utcCalendar().dateComponents([.year, .month, .day], from: YearMonth(year: 2026, month: 3).firstDay)
        XCTAssertEqual(day.year, 2026)
        XCTAssertEqual(day.month, 3)
        XCTAssertEqual(day.day, 1)
    }
}
