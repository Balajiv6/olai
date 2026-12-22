import Foundation

public struct MonthlyAllocation: Codable, Equatable, Sendable {
    /// Plan months are stored as an ISO date whose first 7 characters are YYYY-MM.
    public var month: String
    public var amount: Double

    public init(month: String = "", amount: Double = 0) {
        self.month = month
        self.amount = amount
    }

    enum CodingKeys: String, CodingKey {
        case month, amount
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        month = c.lenient(.month, default: "")
        amount = c.lenientDouble(.amount)
    }
}

public struct SavingsGoal: Codable, Equatable, Sendable {
    public var id: String
    public var title: String
    public var targetAmount: Double
    public var priority: Int
    public var isAchieved: Bool
    public var remainingAmount: Double
    public var amountSavedSoFar: Double
    public var currency: String
    public var monthlyPlan: [MonthlyAllocation]
    public var actualPlan: [MonthlyAllocation]

    public init(
        id: String = "",
        title: String = "",
        targetAmount: Double = 0,
        priority: Int = 0,
        isAchieved: Bool = false,
        remainingAmount: Double = 0,
        amountSavedSoFar: Double = 0,
        currency: String = "",
        monthlyPlan: [MonthlyAllocation] = [],
        actualPlan: [MonthlyAllocation] = []
    ) {
        self.id = id
        self.title = title
        self.targetAmount = targetAmount
        self.priority = priority
        self.isAchieved = isAchieved
        self.remainingAmount = remainingAmount
        self.amountSavedSoFar = amountSavedSoFar
        self.currency = currency
        self.monthlyPlan = monthlyPlan
        self.actualPlan = actualPlan
    }

    enum CodingKeys: String, CodingKey {
        case id, title, targetAmount, priority, isAchieved, remainingAmount
        case amountSavedSoFar, currency, monthlyPlan, actualPlan
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lenient(.id, default: "")
        title = c.lenient(.title, default: "")
        targetAmount = c.lenientDouble(.targetAmount)
        priority = c.lenientInt(.priority)
        isAchieved = c.lenientBool(.isAchieved)
        remainingAmount = c.lenientDouble(.remainingAmount)
        amountSavedSoFar = c.lenientDouble(.amountSavedSoFar)
        currency = c.lenient(.currency, default: "")
        monthlyPlan = c.lenientArray(.monthlyPlan)
        actualPlan = c.lenientArray(.actualPlan)
    }
}

public struct SavingsStatus: Codable, Equatable, Sendable {
    public var month: String
    public var amountSaved: Double
    public var isOnTrack: Bool
    public var expectedAmount: Double

    public init(month: String = "", amountSaved: Double = 0, isOnTrack: Bool = false, expectedAmount: Double = 0) {
        self.month = month
        self.amountSaved = amountSaved
        self.isOnTrack = isOnTrack
        self.expectedAmount = expectedAmount
    }

    enum CodingKeys: String, CodingKey {
        case month, amountSaved, isOnTrack, expectedAmount
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        month = c.lenient(.month, default: "")
        amountSaved = c.lenientDouble(.amountSaved)
        isOnTrack = c.lenientBool(.isOnTrack)
        expectedAmount = c.lenientDouble(.expectedAmount)
    }
}
