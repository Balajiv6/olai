import Foundation

/// Floor division and modulo for Int (Swift's `/` and `%` truncate toward zero).
enum IntMath {
    static func floorDiv(_ a: Int, _ b: Int) -> Int {
        let q = a / b
        if (a % b != 0) && ((a < 0) != (b < 0)) { return q - 1 }
        return q
    }

    static func floorMod(_ a: Int, _ b: Int) -> Int {
        a - floorDiv(a, b) * b
    }
}

/// A calendar day without a time zone: the web app's local `YYYY-MM-DD`. All "today" logic in the core
/// takes one of these (built from the device clock by the UI with `LocalDate(date:calendar:)`), so nothing
/// below ever reads the clock and results never shift with a time zone.
public struct LocalDate: Hashable, Comparable, Sendable {
    public let year: Int
    /// 1...12
    public let month: Int
    /// 1...daysInMonth
    public let day: Int

    /// Clamps month to 1...12 and day to 1...daysInMonth.
    public init(year: Int, month: Int, day: Int) {
        let m = min(12, max(1, month))
        self.year = year
        self.month = m
        self.day = min(LocalDate.daysInMonth(year: year, month: m), max(1, day))
    }

    /// The calendar day of `date` in `calendar` (defaults to the device calendar and time zone).
    public init(date: Date, calendar: Calendar = .current) {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        self.init(year: parts.year ?? 1970, month: parts.month ?? 1, day: parts.day ?? 1)
    }

    /// Parses the first ten characters `YYYY-MM-DD` (a longer ISO timestamp is accepted and only its date
    /// part is used). Impossible dates such as 2027-02-31 return nil.
    public init?(isoString: String) {
        let chars = Array(isoString.trimmingCharacters(in: .whitespaces))
        guard chars.count >= 10, chars[4] == "-", chars[7] == "-" else { return nil }
        guard let y = Int(String(chars[0..<4])),
              let m = Int(String(chars[5..<7])),
              let d = Int(String(chars[8..<10])) else { return nil }
        guard m >= 1, m <= 12, d >= 1, d <= LocalDate.daysInMonth(year: y, month: m) else { return nil }
        self.year = y
        self.month = m
        self.day = d
    }

    public static func < (lhs: LocalDate, rhs: LocalDate) -> Bool {
        if lhs.year != rhs.year { return lhs.year < rhs.year }
        if lhs.month != rhs.month { return lhs.month < rhs.month }
        return lhs.day < rhs.day
    }

    public static func isLeapYear(_ year: Int) -> Bool {
        (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
    }

    public static func daysInMonth(year: Int, month: Int) -> Int {
        switch month {
        case 1, 3, 5, 7, 8, 10, 12: return 31
        case 4, 6, 9, 11: return 30
        default: return isLeapYear(year) ? 29 : 28
        }
    }

    /// "2026-12-21"
    public var isoString: String {
        String(format: "%04ld-%02ld-%02ld", year, month, day)
    }

    public var yearMonth: YearMonth { YearMonth(year: year, month: month) }

    /// Days since 1970-01-01 (proleptic Gregorian).
    public var epochDay: Int {
        let y = month <= 2 ? year - 1 : year
        let era = IntMath.floorDiv(y, 400)
        let yoe = y - era * 400
        let shifted = month > 2 ? month - 3 : month + 9
        let doy = (153 * shifted + 2) / 5 + day - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    public init(epochDay: Int) {
        let z = epochDay + 719468
        let era = IntMath.floorDiv(z, 146097)
        let doe = z - era * 146097
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        let y = yoe + era * 400
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp < 10 ? mp + 3 : mp - 9
        self.init(year: m <= 2 ? y + 1 : y, month: m, day: d)
    }

    /// Calendar-day arithmetic (DST free).
    public func adding(days: Int) -> LocalDate {
        LocalDate(epochDay: epochDay + days)
    }

    /// First day of the month `months` away (like the web `shiftMonth`).
    public func firstOfMonth(adding months: Int) -> LocalDate {
        let ym = yearMonth.adding(months: months)
        return LocalDate(year: ym.year, month: ym.month, day: 1)
    }

    /// Whole calendar days from `self` to `other` (positive when `other` is later).
    public func days(until other: LocalDate) -> Int {
        other.epochDay - epochDay
    }

    /// ISO weekday: 1 = Monday ... 7 = Sunday.
    public var isoWeekday: Int {
        IntMath.floorMod(epochDay + 3, 7) + 1
    }

    /// Monday of the ISO week containing this day.
    public var mondayOfWeek: LocalDate {
        adding(days: -(isoWeekday - 1))
    }

    public var endOfMonth: LocalDate {
        LocalDate(year: year, month: month, day: LocalDate.daysInMonth(year: year, month: month))
    }
}

/// A local date plus a time of day. Used where the web app needs "now" including the clock time (voice
/// commands, reminders).
public struct LocalDateTime: Hashable, Comparable, Sendable {
    public let date: LocalDate
    /// 0...23
    public let hour: Int
    /// 0...59
    public let minute: Int

    public init(date: LocalDate, hour: Int, minute: Int) {
        self.date = date
        self.hour = min(23, max(0, hour))
        self.minute = min(59, max(0, minute))
    }

    public init(year: Int, month: Int, day: Int, hour: Int, minute: Int) {
        self.init(date: LocalDate(year: year, month: month, day: day), hour: hour, minute: minute)
    }

    public init(date: Date, calendar: Calendar = .current) {
        let parts = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        self.init(
            date: LocalDate(year: parts.year ?? 1970, month: parts.month ?? 1, day: parts.day ?? 1),
            hour: parts.hour ?? 0,
            minute: parts.minute ?? 0
        )
    }

    /// Minutes since midnight.
    public var minuteOfDay: Int { hour * 60 + minute }

    /// Minutes since 1970-01-01 00:00 (local, no time zone).
    public var epochMinute: Int { date.epochDay * 1440 + minuteOfDay }

    public init(epochMinute: Int) {
        let day = IntMath.floorDiv(epochMinute, 1440)
        let rest = IntMath.floorMod(epochMinute, 1440)
        self.init(date: LocalDate(epochDay: day), hour: rest / 60, minute: rest % 60)
    }

    public static func < (lhs: LocalDateTime, rhs: LocalDateTime) -> Bool {
        lhs.epochMinute < rhs.epochMinute
    }

    public func adding(minutes: Int) -> LocalDateTime {
        LocalDateTime(epochMinute: epochMinute + minutes)
    }
}

/// ISO 8601 timestamps like JavaScript's `toISOString()` (`2026-12-21T09:30:00.000Z`).
public enum ISOTimestamp {
    public static func string(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }

    /// Accepts timestamps with or without fractional seconds, and plain `YYYY-MM-DD` (read as UTC midnight).
    public static func date(_ text: String) -> Date? {
        let trimmed = text.trimmingCharacters(in: .whitespaces)
        if trimmed.isEmpty { return nil }
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let parsed = withFraction.date(from: trimmed) { return parsed }
        let plain = ISO8601DateFormatter()
        plain.formatOptions = [.withInternetDateTime]
        if let parsed = plain.date(from: trimmed) { return parsed }
        // No timezone designator: JavaScript reads this as local time, so do the same.
        for pattern in ["yyyy-MM-dd'T'HH:mm:ss.SSS", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm"] {
            let local = DateFormatter()
            local.locale = Locale(identifier: "en_US_POSIX")
            local.timeZone = TimeZone.current
            local.dateFormat = pattern
            if let parsed = local.date(from: trimmed) { return parsed }
        }
        if let day = LocalDate(isoString: trimmed), trimmed.count == 10 {
            return Date(timeIntervalSince1970: Double(day.epochDay) * 86400)
        }
        return nil
    }
}
