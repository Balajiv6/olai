import Foundation

/// The single JSON document that holds all user data. Same shape as the web/Capacitor app
/// (client/src/types/index.ts) so backups move freely between the two.
///
/// Sections the native app does not model yet (todos, notes, credentials, fitness, walks,
/// construction, ...) and any unknown future keys are kept verbatim in `extras`.
public struct AppData: Codable, Equatable, Sendable {
    public var income: [Income]
    public var totalIncome: Double
    public var expenses: [Expense]
    public var recurringExpenses: [RecurringExpenseRule]
    public var expensePeriods: [ExpensePeriod]
    public var activePeriodId: String
    public var savingsGoals: [SavingsGoal]
    public var savingsStatus: [SavingsStatus]
    public var indiaExpenses: [RegionExpense]
    public var homeLoan: HomeLoan
    public var emiSchedule: [EMIEntry]
    public var actualExpenses: [ActualExpense]
    public var budgetLimits: [BudgetLimit]
    public var budgetAlerts: [BudgetAlertRecord]
    public var settings: AppSettings
    public var extras: [String: JSONValue]

    public init(
        income: [Income] = [],
        totalIncome: Double = 0,
        expenses: [Expense] = [],
        recurringExpenses: [RecurringExpenseRule] = [],
        expensePeriods: [ExpensePeriod] = [],
        activePeriodId: String = "",
        savingsGoals: [SavingsGoal] = [],
        savingsStatus: [SavingsStatus] = [],
        indiaExpenses: [RegionExpense] = [],
        homeLoan: HomeLoan = HomeLoan(),
        emiSchedule: [EMIEntry] = [],
        actualExpenses: [ActualExpense] = [],
        budgetLimits: [BudgetLimit] = [],
        budgetAlerts: [BudgetAlertRecord] = [],
        settings: AppSettings = AppSettings(),
        extras: [String: JSONValue] = [:]
    ) {
        self.income = income
        self.totalIncome = totalIncome
        self.expenses = expenses
        self.recurringExpenses = recurringExpenses
        self.expensePeriods = expensePeriods
        self.activePeriodId = activePeriodId
        self.savingsGoals = savingsGoals
        self.savingsStatus = savingsStatus
        self.indiaExpenses = indiaExpenses
        self.homeLoan = homeLoan
        self.emiSchedule = emiSchedule
        self.actualExpenses = actualExpenses
        self.budgetLimits = budgetLimits
        self.budgetAlerts = budgetAlerts
        self.settings = settings
        self.extras = extras
    }

    /// A fresh document for a first launch.
    public static func empty() -> AppData {
        AppData(
            expensePeriods: [
                ExpensePeriod(id: "period1", name: "Period 1"),
                ExpensePeriod(id: "period2", name: "Period 2"),
            ],
            activePeriodId: "period1"
        )
    }

    /// Keys decoded into typed properties. Everything else goes to `extras`.
    static let knownKeys: Set<String> = [
        "income", "totalIncome", "expenses", "recurringExpenses", "expensePeriods",
        "activePeriodId", "savingsGoals", "savingsStatus", "indiaExpenses", "homeLoan",
        "emiSchedule", "actualExpenses", "budgetLimits", "budgetAlerts", "settings",
    ]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        income = c.lenientArray(DynamicKey("income"))
        expenses = c.lenientArray(DynamicKey("expenses"))
        recurringExpenses = c.lenientArray(DynamicKey("recurringExpenses"))
        expensePeriods = c.lenientArray(DynamicKey("expensePeriods"))
        activePeriodId = c.lenient(DynamicKey("activePeriodId"), default: "")
        savingsGoals = c.lenientArray(DynamicKey("savingsGoals"))
        savingsStatus = c.lenientArray(DynamicKey("savingsStatus"))
        indiaExpenses = c.lenientArray(DynamicKey("indiaExpenses"))
        homeLoan = c.lenient(DynamicKey("homeLoan"), default: HomeLoan())
        emiSchedule = c.lenientArray(DynamicKey("emiSchedule"))
        actualExpenses = c.lenientArray(DynamicKey("actualExpenses"))
        budgetLimits = c.lenientArray(DynamicKey("budgetLimits"))
        budgetAlerts = c.lenientArray(DynamicKey("budgetAlerts"))
        settings = c.lenient(DynamicKey("settings"), default: AppSettings())

        // totalIncome is derived and recomputed on load (docs/data-model.md section 4.6).
        let storedTotal = c.lenientDouble(DynamicKey("totalIncome"))
        totalIncome = income.isEmpty ? storedTotal : FinanceSummary.totalIncome(income)

        var carried: [String: JSONValue] = [:]
        for key in c.allKeys where !AppData.knownKeys.contains(key.stringValue) {
            if let value = try? c.decode(JSONValue.self, forKey: key) {
                carried[key.stringValue] = value
            }
        }
        extras = carried
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.encode(income, forKey: DynamicKey("income"))
        try c.encode(totalIncome, forKey: DynamicKey("totalIncome"))
        try c.encode(expenses, forKey: DynamicKey("expenses"))
        try c.encode(recurringExpenses, forKey: DynamicKey("recurringExpenses"))
        try c.encode(expensePeriods, forKey: DynamicKey("expensePeriods"))
        try c.encode(activePeriodId, forKey: DynamicKey("activePeriodId"))
        try c.encode(savingsGoals, forKey: DynamicKey("savingsGoals"))
        try c.encode(savingsStatus, forKey: DynamicKey("savingsStatus"))
        try c.encode(indiaExpenses, forKey: DynamicKey("indiaExpenses"))
        try c.encode(homeLoan, forKey: DynamicKey("homeLoan"))
        try c.encode(emiSchedule, forKey: DynamicKey("emiSchedule"))
        try c.encode(actualExpenses, forKey: DynamicKey("actualExpenses"))
        try c.encode(budgetLimits, forKey: DynamicKey("budgetLimits"))
        try c.encode(budgetAlerts, forKey: DynamicKey("budgetAlerts"))
        try c.encode(settings, forKey: DynamicKey("settings"))
        for (key, value) in extras where !AppData.knownKeys.contains(key) {
            try c.encode(value, forKey: DynamicKey(key))
        }
    }

    /// Refreshes derived fields before saving.
    public mutating func recomputeDerived() {
        totalIncome = FinanceSummary.totalIncome(income)
    }
}
