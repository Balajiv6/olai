import Foundation

public struct MaterializeResult: Equatable, Sendable {
    public var actualExpenses: [ActualExpense]
    public var recurringExpenses: [RecurringExpenseRule]
    public var generatedCount: Int
    public var touchedRuleCount: Int
}

/// Port of client/src/utils/recurringExpenses.ts.
/// `targetMonth` is a plan month ("YYYY-MM"); generated actual expenses use "MMMM YYYY".
public enum RecurringExpenses {
    public static func shouldApply(_ rule: RecurringExpenseRule, targetMonth: String) -> Bool {
        if !rule.isActive || rule.frequency != "monthly" { return false }
        if rule.startMonth > targetMonth { return false }
        return true
    }

    public static func shouldGenerate(_ rule: RecurringExpenseRule, targetMonth: String) -> Bool {
        if !shouldApply(rule, targetMonth: targetMonth) { return false }
        if let last = rule.lastGeneratedMonth, !last.isEmpty, last >= targetMonth { return false }
        return true
    }

    /// Amounts of rules in the second region are divided by the rate so everything is in base currency.
    private static func normalizedAmount(_ rule: RecurringExpenseRule, region2Id: String, exchangeRate: Double) -> Double {
        guard rule.regionId == region2Id, exchangeRate > 0 else { return rule.amount }
        return rule.amount / exchangeRate
    }

    public static func applyToPlannedMap(
        _ basePlannedMap: [String: Double],
        rules: [RecurringExpenseRule],
        targetMonth: String,
        region2Id: String,
        exchangeRate: Double
    ) -> [String: Double] {
        var merged = basePlannedMap
        for rule in rules where shouldApply(rule, targetMonth: targetMonth) {
            merged[rule.name, default: 0] += normalizedAmount(rule, region2Id: region2Id, exchangeRate: exchangeRate)
        }
        return merged
    }

    public static func materialize(
        actualExpenses: [ActualExpense],
        rules: [RecurringExpenseRule],
        targetMonth: String,
        region2Id: String,
        exchangeRate: Double,
        now: Date = Date()
    ) -> MaterializeResult {
        let monthLabel = YearMonth(planKey: targetMonth)?.longKey ?? targetMonth
        var existingKeys = Set(actualExpenses.map { "\($0.name)::\($0.month)" })

        var generatedCount = 0
        var touchedRuleCount = 0
        var nextActual = actualExpenses
        let timestamp = Budgets.isoTimestamp(now)

        let nextRules = rules.map { rule -> RecurringExpenseRule in
            guard shouldGenerate(rule, targetMonth: targetMonth) else { return rule }

            let key = "\(rule.name)::\(monthLabel)"
            if !existingKeys.contains(key) {
                let amount = normalizedAmount(rule, region2Id: region2Id, exchangeRate: exchangeRate)
                nextActual.append(ActualExpense(
                    name: rule.name,
                    planned: Rounding.round2(amount),
                    actual: nil,
                    month: monthLabel
                ))
                existingKeys.insert(key)
                generatedCount += 1
            }

            if rule.lastGeneratedMonth != targetMonth {
                touchedRuleCount += 1
                var updated = rule
                updated.lastGeneratedMonth = targetMonth
                updated.updatedAt = timestamp
                return updated
            }
            return rule
        }

        return MaterializeResult(
            actualExpenses: nextActual,
            recurringExpenses: nextRules,
            generatedCount: generatedCount,
            touchedRuleCount: touchedRuleCount
        )
    }
}
