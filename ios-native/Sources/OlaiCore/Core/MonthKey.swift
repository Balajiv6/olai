import Foundation

/// A calendar month. All stored month keys are produced here, with fixed English names, so
/// they never depend on the device locale.
///
/// Three key formats exist in the data and must never be mixed:
/// - EMI schedule:    "Jan 2026"      (`shortKey`)
/// - Actual expenses: "December 2026" (`longKey`)
/// - Plans/rules:     "2026-12"       (`planKey`)
public struct YearMonth: Hashable, Comparable, Sendable, Identifiable {
    public let year: Int
    /// 1...12
    public let month: Int

    public init(year: Int, month: Int) {
        self.year = year
        self.month = min(12, max(1, month))
    }

    public var id: String { planKey }

    public static let shortNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    public static let longNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ]

    public static func < (lhs: YearMonth, rhs: YearMonth) -> Bool {
        (lhs.year, lhs.month) < (rhs.year, rhs.month)
    }

    /// The month containing `date`.
    public init(date: Date, calendar: Calendar = .current) {
        let parts = calendar.dateComponents([.year, .month], from: date)
        self.init(year: parts.year ?? 0, month: parts.month ?? 1)
    }

    public static func current(now: Date = Date(), calendar: Calendar = .current) -> YearMonth {
        YearMonth(date: now, calendar: calendar)
    }

    // MARK: Keys

    /// "Jan 2026" (EMI schedule month key).
    public var shortKey: String { "\(YearMonth.shortNames[month - 1]) \(year)" }

    /// "December 2026" (actual-expense month key).
    public var longKey: String { "\(YearMonth.longNames[month - 1]) \(year)" }

    /// "2026-12" (plan month).
    public var planKey: String { String(format: "%04ld-%02ld", year, month) }

    // MARK: Parsing

    /// Parses "Jan 2026".
    public init?(shortKey: String) {
        let parts = shortKey.split(separator: " ")
        guard parts.count == 2,
              let index = YearMonth.shortNames.firstIndex(of: String(parts[0])),
              let year = Int(parts[1]) else { return nil }
        self.init(year: year, month: index + 1)
    }

    /// Parses "December 2026".
    public init?(longKey: String) {
        let parts = longKey.split(separator: " ")
        guard parts.count == 2,
              let index = YearMonth.longNames.firstIndex(of: String(parts[0])),
              let year = Int(parts[1]) else { return nil }
        self.init(year: year, month: index + 1)
    }

    /// Parses "2026-12". Longer ISO strings ("2026-12-01", "2026-12-01T00:00:00Z") are accepted
    /// and only their year and month are used (no timezone shifting).
    public init?(planKey: String) {
        let parts = planKey.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count >= 2,
              parts[0].count == 4,
              let year = Int(parts[0]),
              let month = Int(parts[1].prefix(2)),
              (1...12).contains(month) else { return nil }
        self.init(year: year, month: month)
    }

    /// Alias of `init?(planKey:)` for readability when the input is a full ISO date.
    public init?(isoDate: String) {
        self.init(planKey: isoDate)
    }

    // MARK: Arithmetic

    public func adding(months: Int) -> YearMonth {
        let index = year * 12 + (month - 1) + months
        let newYear = Int((Double(index) / 12).rounded(.down))
        let newMonth = index - newYear * 12 + 1
        return YearMonth(year: newYear, month: newMonth)
    }

    /// Whole months from `self` to `other` (positive when `other` is later).
    public func months(until other: YearMonth) -> Int {
        (other.year * 12 + other.month) - (year * 12 + month)
    }

    // MARK: Display

    /// First day of the month at 00:00 UTC in the Gregorian calendar.
    public var firstDay: Date {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar.date(from: DateComponents(year: year, month: month, day: 1)) ?? Date(timeIntervalSince1970: 0)
    }

    /// Localised month name for display only, e.g. "December 2026" or "décembre 2026".
    /// Never use this as a stored key.
    public func displayName(locale: Locale = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.locale = locale
        formatter.setLocalizedDateFormatFromTemplate("LLLL yyyy")
        return formatter.string(from: firstDay)
    }
}

/// Conversions between the three stored month-key formats.
public enum MonthKeys {
    /// "2026-12" -> "December 2026"
    public static func actualKey(fromPlanKey planKey: String) -> String? {
        YearMonth(planKey: planKey)?.longKey
    }

    /// "December 2026" -> "2026-12"
    public static func planKey(fromActualKey actualKey: String) -> String? {
        YearMonth(longKey: actualKey)?.planKey
    }

    /// "Jan 2026" -> "2026-01"
    public static func planKey(fromEMIKey emiKey: String) -> String? {
        YearMonth(shortKey: emiKey)?.planKey
    }
}
