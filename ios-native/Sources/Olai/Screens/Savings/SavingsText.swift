import Foundation
import OlaiCore

/// Words for the savings status vocabulary (same for months, goals and rows):
/// On plan / Ahead by X / Behind by X / X to go / Planned / Completed / No plan yet.
enum SavingsText {
    /// Long form, for chips, sheets and VoiceOver.
    static func long(_ status: PlanStatus, format: (Double) -> String) -> String {
        switch status.kind {
        case .onPlan: return L10n.tr("On plan")
        case .ahead: return L10n.fmt("Ahead by %@", format(abs(status.diff)))
        case .behind: return L10n.fmt("Behind by %@", format(abs(status.diff)))
        case .toGo: return L10n.fmt("%@ to go", format(abs(status.diff)))
        case .planned: return L10n.tr("Planned")
        case .completed: return L10n.tr("Completed")
        case .none: return L10n.tr("No plan yet")
        }
    }

    /// Short caption for a month jar. `compact` formats a number without a currency symbol.
    static func caption(_ status: PlanStatus, compact: (Double) -> String) -> (symbol: String, text: String) {
        switch status.kind {
        case .onPlan: return ("checkmark.circle.fill", L10n.tr("On plan"))
        case .ahead: return ("arrow.up", "+" + compact(abs(status.diff)))
        case .behind: return ("exclamationmark.triangle.fill", "-" + compact(abs(status.diff)))
        case .toGo: return ("clock", L10n.fmt("%@ left", compact(abs(status.diff))))
        case .planned: return ("calendar", L10n.tr("Planned"))
        case .completed: return ("checkmark.seal.fill", L10n.tr("Completed"))
        case .none: return ("", "")
        }
    }

    /// Outlook of a goal as a chip text.
    static func outlook(_ outlook: GoalOutlook, format: (Double) -> String) -> String {
        switch outlook {
        case .achieved:
            return L10n.tr("Achieved")
        case .by(let month, _):
            let name = YearMonth(isoDate: month).map { MonthFormat.shortWithYear($0) } ?? month
            return L10n.fmt("By %@", name)
        case .noPlan:
            return L10n.tr("No monthly plan yet")
        case .short(let shortfall):
            return L10n.fmt("Short by %@", format(shortfall))
        }
    }
}
