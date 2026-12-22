import SwiftUI
import UIKit
import OlaiCore

// Shared helpers of the Loans, Planner and Fitness screens: translated text, date text, an undo banner,
// a section title and a small PDF table writer. Strings live in Resources/<lang>.lproj/Screens.strings.

/// Translated text from the `Screens` string table. The key itself is the fallback.
func tr(_ key: String) -> String {
    Bundle.main.localizedString(forKey: key, value: key, table: "Screens")
}

/// Translated text with `String(format:)` arguments (`%@`, `%ld`, `%f`).
func trf(_ key: String, _ args: CVarArg...) -> String {
    String(format: tr(key), locale: Locale.current, arguments: args)
}

/// Date and time text for display only. Stored values stay ISO (`YYYY-MM-DD`, `HH:mm`).
enum ScreenDates {
    static func today(now: Date = Date()) -> LocalDate {
        LocalDate(date: now)
    }

    /// Local noon of a calendar day, so the day survives any time zone.
    static func date(from day: LocalDate) -> Date {
        Calendar.current.date(from: DateComponents(year: day.year, month: day.month, day: day.day, hour: 12)) ?? Date()
    }

    static func date(fromISODay iso: String?) -> Date? {
        guard let iso, let day = LocalDate(isoString: iso) else { return nil }
        return date(from: day)
    }

    static func isoDay(_ date: Date) -> String {
        LocalDate(date: date).isoString
    }

    /// "HH:mm" -> minutes, nil when malformed.
    static func minutes(_ hhmm: String?) -> Int? {
        FitnessHub.hhmmToMinutes(hhmm)
    }

    static func hhmm(_ date: Date) -> String {
        let parts = Calendar.current.dateComponents([.hour, .minute], from: date)
        return String(format: "%02ld:%02ld", parts.hour ?? 0, parts.minute ?? 0)
    }

    /// A Date today at the given "HH:mm" (used by time pickers).
    static func date(fromHHMM text: String?, fallback: String = "09:00") -> Date {
        let total = minutes(text) ?? minutes(fallback) ?? 540
        return Calendar.current.date(bySettingHour: total / 60, minute: total % 60, second: 0, of: Date()) ?? Date()
    }

    static func dayText(_ iso: String?, style: DateFormatter.Style = .medium) -> String {
        guard let date = date(fromISODay: iso) else { return "" }
        let formatter = DateFormatter()
        formatter.locale = Locale.current
        formatter.dateStyle = style
        formatter.timeStyle = .none
        return formatter.string(from: date)
    }

    static func weekdayText(_ iso: String?) -> String {
        guard let date = date(fromISODay: iso) else { return "" }
        let formatter = DateFormatter()
        formatter.locale = Locale.current
        formatter.setLocalizedDateFormatFromTemplate("EEEE d MMMM")
        return formatter.string(from: date)
    }

    static func shortWeekday(_ iso: String) -> String {
        guard let date = date(fromISODay: iso) else { return "" }
        let formatter = DateFormatter()
        formatter.locale = Locale.current
        formatter.setLocalizedDateFormatFromTemplate("EEEEE")
        return formatter.string(from: date)
    }

    static func dayNumber(_ iso: String) -> String {
        guard let day = LocalDate(isoString: iso) else { return "" }
        return String(day.day)
    }

    static func timeText(_ hhmm: String?) -> String {
        guard let hhmm, minutes(hhmm) != nil else { return "" }
        let formatter = DateFormatter()
        formatter.locale = Locale.current
        formatter.dateStyle = .none
        formatter.timeStyle = .short
        return formatter.string(from: date(fromHHMM: hhmm))
    }

    /// Month text of a stored English short key ("Jan 2026"), localised for display.
    static func monthText(shortKey: String) -> String {
        YearMonth(shortKey: shortKey)?.displayName() ?? shortKey
    }

    static func timestampText(_ stamp: String?) -> String {
        guard let stamp, let when = ISOTimestamp.date(stamp) else { return "" }
        let formatter = DateFormatter()
        formatter.locale = Locale.current
        formatter.dateStyle = .medium
        formatter.timeStyle = .none
        return formatter.string(from: when)
    }
}

/// Headline used above a block inside a card.
struct ScreenSectionTitle: View {
    let text: String

    init(_ text: String) {
        self.text = text
    }

    var body: some View {
        Text(text)
            .font(Typo.headline)
            .foregroundStyle(Theme.textPrimary)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A transient message with one Undo action, shown at the bottom of a screen.
struct UndoBanner: View {
    let message: String
    let onUndo: () -> Void
    let onDismiss: () -> Void

    var body: some View {
        HStack(spacing: Spacing.md) {
            Text(message)
                .font(Typo.body)
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(2)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(tr("common.undo")) {
                Haptics.tap()
                onUndo()
            }
            .font(Typo.headline)
            .foregroundStyle(Theme.accentText)
            .frame(minWidth: 44, minHeight: 44)
            Button(action: onDismiss) {
                Image(systemName: "xmark")
                    .font(.footnote.weight(.bold))
                    .foregroundStyle(Theme.textSecondary)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(Text(tr("common.close")))
        }
        .padding(.leading, Spacing.lg)
        .padding(.trailing, Spacing.xs)
        .background(Theme.sheet, in: RoundedRectangle(cornerRadius: Radius.lg, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Radius.lg, style: .continuous).strokeBorder(Theme.line, lineWidth: 1))
        .shadow(color: Color.black.opacity(0.25), radius: 12, x: 0, y: 6)
        .padding(.horizontal, Spacing.lg)
        .padding(.bottom, Spacing.sm)
        .accessibilityElement(children: .contain)
    }
}

/// A slim determinate bar (text always sits next to it, so it is never the only signal).
struct ScreenBar: View {
    var fraction: Double
    var tint: Color = Theme.brand
    var height: CGFloat = 8

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(tint.opacity(0.18))
                Capsule()
                    .fill(tint)
                    .frame(width: max(0, min(1, fraction)) * proxy.size.width)
            }
        }
        .frame(height: height)
        .accessibilityHidden(true)
    }
}

/// Writes a simple paginated table to a temporary PDF so it can be shared with `ShareLink`.
enum SimplePDF {
    static func table(title: String, subtitle: String?, headers: [String], rows: [[String]], fileName: String) -> URL? {
        guard !headers.isEmpty else { return nil }
        let pageRect = CGRect(x: 0, y: 0, width: 595, height: 842)
        let margin: CGFloat = 36
        let columnWidth = (pageRect.width - margin * 2) / CGFloat(headers.count)
        let titleFont = UIFont.boldSystemFont(ofSize: 18)
        let headFont = UIFont.boldSystemFont(ofSize: 9)
        let bodyFont = UIFont.systemFont(ofSize: 9)
        let rowHeight: CGFloat = 16

        func draw(_ text: String, x: CGFloat, y: CGFloat, font: UIFont, width: CGFloat) {
            let style = NSMutableParagraphStyle()
            style.lineBreakMode = .byTruncatingTail
            let attributes: [NSAttributedString.Key: Any] = [.font: font, .paragraphStyle: style, .foregroundColor: UIColor.black]
            (text as NSString).draw(in: CGRect(x: x, y: y, width: width - 4, height: rowHeight), withAttributes: attributes)
        }

        let renderer = UIGraphicsPDFRenderer(bounds: pageRect)
        let data = renderer.pdfData { context in
            var y: CGFloat = margin
            var started = false

            func newPage() {
                context.beginPage()
                started = true
                y = margin
                if headers.count > 0 {
                    for (index, header) in headers.enumerated() {
                        draw(header, x: margin + CGFloat(index) * columnWidth, y: y, font: headFont, width: columnWidth)
                    }
                    y += rowHeight + 4
                }
            }

            context.beginPage()
            started = true
            (title as NSString).draw(at: CGPoint(x: margin, y: y), withAttributes: [.font: titleFont, .foregroundColor: UIColor.black])
            y += 28
            if let subtitle {
                (subtitle as NSString).draw(at: CGPoint(x: margin, y: y), withAttributes: [.font: bodyFont, .foregroundColor: UIColor.darkGray])
                y += 20
            }
            for (index, header) in headers.enumerated() {
                draw(header, x: margin + CGFloat(index) * columnWidth, y: y, font: headFont, width: columnWidth)
            }
            y += rowHeight + 4

            for row in rows {
                if y + rowHeight > pageRect.height - margin {
                    newPage()
                }
                for (index, cell) in row.enumerated() where index < headers.count {
                    draw(cell, x: margin + CGFloat(index) * columnWidth, y: y, font: bodyFont, width: columnWidth)
                }
                y += rowHeight
            }
            _ = started
        }

        let url = FileManager.default.temporaryDirectory.appendingPathComponent(fileName)
        do {
            try data.write(to: url, options: .atomic)
            return url
        } catch {
            return nil
        }
    }
}
