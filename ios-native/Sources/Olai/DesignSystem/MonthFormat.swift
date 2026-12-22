import Foundation
import OlaiCore

/// Display-only month and number formatting (localised). Stored keys always come from `YearMonth`
/// (`longKey`, `shortKey`, `planKey`), never from these.
enum MonthFormat {
    private static func format(_ month: YearMonth, template: String, locale: Locale) -> String {
        // `YearMonth.firstDay` is midnight UTC, so format in UTC to keep the month.
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        formatter.setLocalizedDateFormatFromTemplate(template)
        return formatter.string(from: month.firstDay)
    }

    /// "Dec"
    static func short(_ month: YearMonth, locale: Locale = .current) -> String {
        format(month, template: "LLL", locale: locale)
    }

    /// "Dec 2026"
    static func shortWithYear(_ month: YearMonth, locale: Locale = .current) -> String {
        format(month, template: "LLL yyyy", locale: locale)
    }

    /// "2-digit year" (for the January and first-tile suffix).
    static func yearSuffix(_ month: YearMonth, locale: Locale = .current) -> String {
        format(month, template: "yy", locale: locale)
    }

    /// "December 2026"
    static func long(_ month: YearMonth, locale: Locale = .current) -> String {
        month.displayName(locale: locale)
    }

    /// Compact amount without a currency symbol, for tight tiles: 1.2K.
    static func compact(_ value: Double, locale: Locale = .current) -> String {
        value.formatted(.number.locale(locale).notation(.compactName).precision(.fractionLength(0...1)))
    }
}
