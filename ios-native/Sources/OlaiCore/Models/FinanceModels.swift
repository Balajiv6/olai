import Foundation

// Mirrors client/src/types/index.ts. Every field is decoded tolerantly.

public struct Benefit: Codable, Equatable, Hashable, Sendable {
    public var type: String
    public var amount: Double

    public init(type: String = "", amount: Double = 0) {
        self.type = type
        self.amount = amount
    }

    enum CodingKeys: String, CodingKey {
        case type, name, amount
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        // The web type uses `type`; the data-model doc mentions `name`. Accept both.
        let typeValue: String? = c.lenientOptional(.type)
        let nameValue: String? = c.lenientOptional(.name)
        type = typeValue ?? nameValue ?? ""
        amount = c.lenientDouble(.amount)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(type, forKey: .type)
        try c.encode(amount, forKey: .amount)
    }
}

public struct Income: Codable, Equatable, Sendable {
    public var name: String
    public var salary: Double
    public var benefits: [Benefit]
    /// Deprecated legacy field; only counted when `benefits` is empty.
    public var foodCard: Double?

    public init(name: String = "", salary: Double = 0, benefits: [Benefit] = [], foodCard: Double? = nil) {
        self.name = name
        self.salary = salary
        self.benefits = benefits
        self.foodCard = foodCard
    }

    enum CodingKeys: String, CodingKey {
        case name, salary, benefits, foodCard
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lenient(.name, default: "")
        salary = c.lenientDouble(.salary)
        benefits = c.lenientArray(.benefits)
        foodCard = c.lenientDoubleOptional(.foodCard)
    }

    /// Income = salary + sum(benefits); legacy foodCard only when there are no benefits.
    public var monthlyTotal: Double {
        if benefits.isEmpty {
            return salary + (foodCard ?? 0)
        }
        return salary + benefits.reduce(0) { $0 + $1.amount }
    }
}

public struct ExpensePeriod: Codable, Equatable, Hashable, Sendable {
    public var id: String
    public var name: String

    public init(id: String = "", name: String = "") {
        self.id = id
        self.name = name
    }

    enum CodingKeys: String, CodingKey {
        case id, name
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lenient(.id, default: "")
        name = c.lenient(.name, default: "")
    }
}

public struct Expense: Codable, Equatable, Sendable {
    public var name: String
    /// Keyed by ExpensePeriod.id.
    public var amounts: [String: Double]
    /// "salary", "foodCard" or "both".
    public var source: String
    /// Expense group (parent category) id; nil = not organised yet.
    public var groupId: String?

    public init(name: String = "", amounts: [String: Double] = [:], source: String = "salary", groupId: String? = nil) {
        self.name = name
        self.amounts = amounts
        self.source = source
        self.groupId = groupId
    }

    enum CodingKeys: String, CodingKey {
        case name, amounts, source, amountPeriod1, amountPeriod2, groupId
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lenient(.name, default: "")
        var decodedAmounts: [String: Double] = c.lenient(.amounts, default: [:])
        if decodedAmounts.isEmpty {
            // Migration 1: flat amountPeriod1/amountPeriod2 -> amounts keyed by period id.
            if let first = c.lenientDoubleOptional(.amountPeriod1) { decodedAmounts["period1"] = first }
            if let second = c.lenientDoubleOptional(.amountPeriod2) { decodedAmounts["period2"] = second }
        }
        amounts = decodedAmounts
        source = c.lenient(.source, default: "salary")
        groupId = c.lenientOptional(.groupId)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(amounts, forKey: .amounts)
        try c.encode(source, forKey: .source)
        try c.encodeIfPresent(groupId, forKey: .groupId)
    }
}

/// Region 2 recurring expense (`indiaExpenses` in the backup; the name is legacy).
public struct RegionExpense: Codable, Equatable, Sendable {
    public var name: String
    public var amount: Double
    public var source: String
    /// Expense group id (same name in region 1 => the first defined id wins).
    public var groupId: String?

    public init(name: String = "", amount: Double = 0, source: String = "salary", groupId: String? = nil) {
        self.name = name
        self.amount = amount
        self.source = source
        self.groupId = groupId
    }

    enum CodingKeys: String, CodingKey {
        case name, amount, source, groupId
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lenient(.name, default: "")
        amount = c.lenientDouble(.amount)
        source = c.lenient(.source, default: "salary")
        groupId = c.lenientOptional(.groupId)
    }
}

public struct RecurringExpenseRule: Codable, Equatable, Sendable {
    public var id: String
    public var name: String
    public var amount: Double
    public var source: String
    public var regionId: String
    public var frequency: String
    /// YYYY-MM
    public var startMonth: String
    public var isActive: Bool
    /// YYYY-MM
    public var lastGeneratedMonth: String?
    public var createdAt: String
    public var updatedAt: String

    public init(
        id: String = "",
        name: String = "",
        amount: Double = 0,
        source: String = "salary",
        regionId: String = "",
        frequency: String = "monthly",
        startMonth: String = "",
        isActive: Bool = true,
        lastGeneratedMonth: String? = nil,
        createdAt: String = "",
        updatedAt: String = ""
    ) {
        self.id = id
        self.name = name
        self.amount = amount
        self.source = source
        self.regionId = regionId
        self.frequency = frequency
        self.startMonth = startMonth
        self.isActive = isActive
        self.lastGeneratedMonth = lastGeneratedMonth
        self.createdAt = createdAt
        self.updatedAt = updatedAt
    }

    enum CodingKeys: String, CodingKey {
        case id, name, amount, source, regionId, frequency, startMonth, isActive
        case lastGeneratedMonth, createdAt, updatedAt
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lenient(.id, default: "")
        name = c.lenient(.name, default: "")
        amount = c.lenientDouble(.amount)
        source = c.lenient(.source, default: "salary")
        regionId = c.lenient(.regionId, default: "")
        frequency = c.lenient(.frequency, default: "monthly")
        startMonth = c.lenient(.startMonth, default: "")
        isActive = c.lenientBool(.isActive, default: true)
        lastGeneratedMonth = c.lenientOptional(.lastGeneratedMonth)
        createdAt = c.lenient(.createdAt, default: "")
        updatedAt = c.lenient(.updatedAt, default: "")
    }
}

public struct ActualExpense: Codable, Equatable, Sendable {
    public var name: String
    public var planned: Double
    /// nil means "not entered yet".
    public var actual: Double?
    /// "MMMM YYYY" in English, e.g. "December 2026".
    public var month: String

    public init(name: String = "", planned: Double = 0, actual: Double? = nil, month: String = "") {
        self.name = name
        self.planned = planned
        self.actual = actual
        self.month = month
    }

    enum CodingKeys: String, CodingKey {
        case name, planned, actual, month
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lenient(.name, default: "")
        planned = c.lenientDouble(.planned)
        actual = c.lenientDoubleOptional(.actual)
        month = c.lenient(.month, default: "")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(name, forKey: .name)
        try c.encode(planned, forKey: .planned)
        // The web app stores an explicit null for "not entered".
        try c.encode(actual, forKey: .actual)
        try c.encode(month, forKey: .month)
    }
}

public struct BudgetLimit: Codable, Equatable, Sendable {
    public var id: String
    public var category: String
    public var monthlyLimit: Double

    public init(id: String = "", category: String = "", monthlyLimit: Double = 0) {
        self.id = id
        self.category = category
        self.monthlyLimit = monthlyLimit
    }

    enum CodingKeys: String, CodingKey {
        case id, category, monthlyLimit
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lenient(.id, default: "")
        category = c.lenient(.category, default: "")
        monthlyLimit = c.lenientDouble(.monthlyLimit)
    }
}

public struct BudgetAlertRecord: Codable, Equatable, Sendable {
    public var budgetId: String
    public var category: String
    /// "MMMM YYYY"
    public var month: String
    /// 80 or 100
    public var threshold: Int
    public var triggeredAt: String

    public init(budgetId: String = "", category: String = "", month: String = "", threshold: Int = 80, triggeredAt: String = "") {
        self.budgetId = budgetId
        self.category = category
        self.month = month
        self.threshold = threshold
        self.triggeredAt = triggeredAt
    }

    enum CodingKeys: String, CodingKey {
        case budgetId, category, month, threshold, triggeredAt
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        budgetId = c.lenient(.budgetId, default: "")
        category = c.lenient(.category, default: "")
        month = c.lenient(.month, default: "")
        threshold = c.lenientInt(.threshold, default: 80)
        triggeredAt = c.lenient(.triggeredAt, default: "")
    }
}
