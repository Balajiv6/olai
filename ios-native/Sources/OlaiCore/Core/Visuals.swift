import Foundation

/// Pure helpers behind the charts and vessels. Mirrors client/src/utils/visuals.ts.
public enum Visuals {
    /// Non-finite values become 0; everything else is limited to 0...1.
    public static func clamp01(_ value: Double) -> Double {
        value.isFinite ? min(1, max(0, value)) : 0
    }

    /// Share (0-1) of a target that has been reached.
    public static func fillFraction(saved: Double, target: Double) -> Double {
        target > 0 ? clamp01(saved / target) : 0
    }

    /// The marks drawn on a vessel (25, 50, 75 and 100 percent).
    public static let vesselMarks: [Double] = [0.25, 0.5, 0.75, 1.0]

    /// Whole percent for display and VoiceOver ("60"). JS `Math.round` semantics.
    public static func percentValue(_ fraction: Double) -> Int {
        Int(Rounding.jsRound(clamp01(fraction) * 100))
    }

    /// The highest mark (0, 25, 50, 75 or 100) that the fill has reached.
    public static func reachedMark(_ fraction: Double) -> Int {
        let percent = clamp01(fraction) * 100
        let reached = vesselMarks.map { Int($0 * 100) }.filter { Double($0) <= percent }.max()
        return reached ?? 0
    }

    /// Angle in degrees (-90 at min, +90 at max) of a dial needle for a value on [min, max].
    public static func dialAngle(value: Double, min lower: Double, max upper: Double) -> Double {
        let t = upper > lower ? clamp01((value - lower) / (upper - lower)) : 0
        return -90 + t * 180
    }

    // MARK: Spend breakdown and waterfall

    public struct SpendItem: Equatable, Sendable {
        public var name: String
        public var amount: Double

        public init(name: String, amount: Double) {
            self.name = name
            self.amount = amount
        }
    }

    /// Merges duplicate names, drops non-positive amounts, keeps the biggest `maxItems`
    /// and folds the rest into `otherLabel`.
    public static func buildSpendBreakdown(_ items: [SpendItem], maxItems: Int = 5, otherLabel: String = "Other") -> [SpendItem] {
        var order: [String] = []
        var merged: [String: Double] = [:]
        for item in items where item.amount > 0 {
            if merged[item.name] == nil { order.append(item.name) }
            merged[item.name, default: 0] += item.amount
        }
        // Stable for equal amounts: first seen wins.
        let sorted = order.enumerated()
            .map { (index: $0.offset, item: SpendItem(name: $0.element, amount: merged[$0.element] ?? 0)) }
            .sorted { $0.item.amount != $1.item.amount ? $0.item.amount > $1.item.amount : $0.index < $1.index }
            .map { $0.item }
        if sorted.count <= maxItems { return sorted }
        let head = Array(sorted.prefix(maxItems))
        let rest = sorted.dropFirst(maxItems).reduce(0) { $0 + $1.amount }
        return head + [SpendItem(name: otherLabel, amount: rest)]
    }

    public struct WaterfallStep: Equatable, Sendable {
        public enum Kind: Sendable { case total, delta }
        public var label: String
        public var value: Double
        public var kind: Kind

        public init(label: String, value: Double, kind: Kind) {
            self.label = label
            self.value = value
            self.kind = kind
        }
    }

    /// Income, then each spend step (negative), then what is left. "Left" is negative when overspent.
    public static func buildWaterfall(income: Double, spend: [SpendItem], incomeLabel: String, leftLabel: String) -> [WaterfallStep] {
        let spent = spend.reduce(0) { $0 + $1.amount }
        var steps = [WaterfallStep(label: incomeLabel, value: income, kind: .total)]
        steps += spend.map { WaterfallStep(label: $0.name, value: -$0.amount, kind: .delta) }
        steps.append(WaterfallStep(label: leftLabel, value: income - spent, kind: .total))
        return steps
    }

    /// Start and end (running totals) of each waterfall bar, ready to draw as floating bars.
    public static func waterfallSpans(_ steps: [WaterfallStep]) -> [(start: Double, end: Double)] {
        var running = 0.0
        return steps.map { step in
            switch step.kind {
            case .total:
                running = step.value
                return (0, step.value)
            case .delta:
                let start = running
                running += step.value
                return (start, running)
            }
        }
    }

    // MARK: Loan flow

    /// Principal repaid up to and including `now`, using the English "Mon YYYY" month keys of the schedule.
    public static func loanPaidFraction(_ schedule: [EMIEntry], now: Date = Date(), calendar: Calendar = .current) -> Double {
        guard let total = schedule.first?.principalAmount, total > 0 else { return 0 }
        let current = YearMonth(date: now, calendar: calendar)
        var paid = 0.0
        for entry in schedule {
            guard let month = YearMonth(shortKey: entry.month) else { continue }
            if month <= current { paid = entry.principalPaidSoFar }
        }
        return fillFraction(saved: paid, target: total)
    }

    // MARK: Accessibility text

    /// "Holiday, 60 percent saved".
    public static func vesselSummary(title: String, fraction: Double) -> String {
        "\(title), \(percentValue(fraction)) percent saved"
    }
}
