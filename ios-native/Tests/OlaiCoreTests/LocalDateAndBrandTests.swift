import XCTest
@testable import OlaiCore

final class LocalDateTests: XCTestCase {
    func testEpochDayKnownValues() {
        XCTAssertEqual(LocalDate(year: 1970, month: 1, day: 1).epochDay, 0)
        XCTAssertEqual(LocalDate(year: 2000, month: 3, day: 1).epochDay, 11017)
        XCTAssertEqual(LocalDate(year: 1969, month: 12, day: 31).epochDay, -1)
        XCTAssertEqual(LocalDate(epochDay: 11017), LocalDate(year: 2000, month: 3, day: 1))
        XCTAssertEqual(LocalDate(epochDay: -1), LocalDate(year: 1969, month: 12, day: 31))
    }

    func testEpochDayRoundTripOverManyDays() {
        var day = -800
        while day < 30000 {
            XCTAssertEqual(LocalDate(epochDay: day).epochDay, day)
            day += 37
        }
    }

    func testIsoWeekday() {
        XCTAssertEqual(LocalDate(year: 2026, month: 12, day: 21).isoWeekday, 1) // Monday
        XCTAssertEqual(LocalDate(year: 2026, month: 12, day: 20).isoWeekday, 7) // Sunday
        XCTAssertEqual(LocalDate(year: 2026, month: 12, day: 25).isoWeekday, 5) // Friday
        XCTAssertEqual(LocalDate(year: 1970, month: 1, day: 1).isoWeekday, 4) // Thursday
        XCTAssertEqual(LocalDate(year: 2027, month: 1, day: 1).isoWeekday, 5)
    }

    func testAddingDaysCrossesMonthYearAndLeapDay() {
        XCTAssertEqual(LocalDate(year: 2026, month: 12, day: 31).adding(days: 1), LocalDate(year: 2027, month: 1, day: 1))
        XCTAssertEqual(LocalDate(year: 2028, month: 2, day: 28).adding(days: 1), LocalDate(year: 2028, month: 2, day: 29))
        XCTAssertEqual(LocalDate(year: 2027, month: 3, day: 1).adding(days: -1), LocalDate(year: 2027, month: 2, day: 28))
        XCTAssertEqual(LocalDate(year: 2026, month: 12, day: 21).days(until: LocalDate(year: 2027, month: 1, day: 21)), 31)
    }

    func testIsoStringParsing() {
        XCTAssertEqual(LocalDate(isoString: "2028-02-29"), LocalDate(year: 2028, month: 2, day: 29))
        XCTAssertEqual(LocalDate(isoString: "2026-12-21T10:00:00.000Z"), LocalDate(year: 2026, month: 12, day: 21))
        XCTAssertNil(LocalDate(isoString: "2027-02-31"))
        XCTAssertNil(LocalDate(isoString: "2026-13-01"))
        XCTAssertNil(LocalDate(isoString: "garbage"))
        XCTAssertNil(LocalDate(isoString: "2026-12"))
        XCTAssertEqual(LocalDate(year: 2026, month: 3, day: 9).isoString, "2026-03-09")
    }

    func testInitClampsDayAndMonth() {
        XCTAssertEqual(LocalDate(year: 2027, month: 2, day: 31), LocalDate(year: 2027, month: 2, day: 28))
        XCTAssertEqual(LocalDate(year: 2027, month: 14, day: 1).month, 12)
    }

    func testDeviceDateConversionUsesTheGivenCalendar() {
        let date = utcDate(2026, 12, 21)
        XCTAssertEqual(LocalDate(date: date, calendar: utcCalendar()), LocalDate(year: 2026, month: 12, day: 21))
    }

    func testWeekHelpers() {
        let sunday = LocalDate(year: 2026, month: 12, day: 20)
        XCTAssertEqual(sunday.mondayOfWeek, LocalDate(year: 2026, month: 12, day: 14))
        XCTAssertEqual(LocalDate(year: 2028, month: 2, day: 10).endOfMonth.day, 29)
        XCTAssertEqual(sunday.yearMonth, YearMonth(year: 2026, month: 12))
        XCTAssertEqual(LocalDate(year: 2026, month: 12, day: 31).firstOfMonth(adding: 1), LocalDate(year: 2027, month: 1, day: 1))
    }

    func testLocalDateTimeArithmeticCrossesMidnight() {
        let late = LocalDateTime(year: 2026, month: 12, day: 20, hour: 23, minute: 50)
        let next = late.adding(minutes: 30)
        XCTAssertEqual(next.date, LocalDate(year: 2026, month: 12, day: 21))
        XCTAssertEqual(next.hour, 0)
        XCTAssertEqual(next.minute, 20)
        XCTAssertTrue(late < next)
        XCTAssertEqual(late.minuteOfDay, 23 * 60 + 50)
        XCTAssertEqual(LocalDateTime(epochMinute: late.epochMinute), late)
    }

    func testISOTimestampRoundTrip() {
        XCTAssertEqual(ISOTimestamp.string(Date(timeIntervalSince1970: 0)), "1970-01-01T00:00:00.000Z")
        XCTAssertEqual(ISOTimestamp.date("1970-01-01T00:00:00.000Z"), Date(timeIntervalSince1970: 0))
        XCTAssertEqual(ISOTimestamp.date("1970-01-01T00:00:00Z"), Date(timeIntervalSince1970: 0))
        XCTAssertEqual(ISOTimestamp.date("1970-01-02"), Date(timeIntervalSince1970: 86400))
        XCTAssertNil(ISOTimestamp.date("nope"))
        XCTAssertNil(ISOTimestamp.date(""))
    }
}

final class AppBrandTests: XCTestCase {
    func testBrandConstant() {
        XCTAssertEqual(AppBrand.appName, "Olai")
    }

    func testEmptyAndLegacyNamesShowTheCurrentBrand() {
        XCTAssertEqual(AppBrand.displayName(nil), "Olai")
        XCTAssertEqual(AppBrand.displayName("   "), "Olai")
        XCTAssertEqual(AppBrand.displayName("PocketPilot"), "Olai")
        XCTAssertEqual(AppBrand.displayName("pocket pilot"), "Olai")
        XCTAssertEqual(AppBrand.displayName("  Balaji Family Finance "), "Olai")
        XCTAssertEqual(AppBrand.displayName("MyDay Hub"), "Olai")
        XCTAssertEqual(AppBrand.displayName(" myday hub "), "Olai")
    }

    func testCustomNamesAreKept() {
        XCTAssertEqual(AppBrand.displayName("Our Home"), "Our Home")
        var settings = AppSettings()
        settings.appName = "Casa"
        XCTAssertEqual(AppBrand.displayName(settings: settings), "Casa")
        XCTAssertEqual(AppBrand.displayName(settings: AppSettings()), "Olai")
    }
}
