import Foundation

public struct Region: Codable, Equatable, Hashable, Sendable {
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

/// Web-app account record. The native app never uses `pinHash` from a backup: its own lock
/// lives in the Keychain. The record is kept so an export is still a complete backup.
public struct UserAccount: Codable, Equatable, Sendable {
    public var name: String
    public var pinHash: String
    public var role: String
    public var biometricEnabled: Bool?

    public init(name: String = "", pinHash: String = "", role: String = "admin", biometricEnabled: Bool? = nil) {
        self.name = name
        self.pinHash = pinHash
        self.role = role
        self.biometricEnabled = biometricEnabled
    }

    enum CodingKeys: String, CodingKey {
        case name, pinHash, role, biometricEnabled
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lenient(.name, default: "")
        pinHash = c.lenient(.pinHash, default: "")
        role = c.lenient(.role, default: "admin")
        biometricEnabled = c.lenientOptional(.biometricEnabled)
    }
}

public struct ConfigDropdowns: Codable, Equatable, Sendable {
    public var expenseCategories: [String]
    public var todoCategories: [String]
    public var personalInfoTypes: [String]
    public var credentialTypes: [String]
    public var fitnessFields: [String]
    public var noteCategories: [String]
    public var benefitTypes: [String]
    public var familyMembers: [String]
    public var customCostCategories: JSONValue?
    public var costBuckets: JSONValue?

    public init(
        expenseCategories: [String] = [],
        todoCategories: [String] = [],
        personalInfoTypes: [String] = [],
        credentialTypes: [String] = [],
        fitnessFields: [String] = [],
        noteCategories: [String] = [],
        benefitTypes: [String] = [],
        familyMembers: [String] = [],
        customCostCategories: JSONValue? = nil,
        costBuckets: JSONValue? = nil
    ) {
        self.expenseCategories = expenseCategories
        self.todoCategories = todoCategories
        self.personalInfoTypes = personalInfoTypes
        self.credentialTypes = credentialTypes
        self.fitnessFields = fitnessFields
        self.noteCategories = noteCategories
        self.benefitTypes = benefitTypes
        self.familyMembers = familyMembers
        self.customCostCategories = customCostCategories
        self.costBuckets = costBuckets
    }

    enum CodingKeys: String, CodingKey {
        case expenseCategories, todoCategories, personalInfoTypes, credentialTypes
        case fitnessFields, noteCategories, benefitTypes, familyMembers
        case customCostCategories, costBuckets
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        expenseCategories = c.lenientArray(.expenseCategories)
        todoCategories = c.lenientArray(.todoCategories)
        personalInfoTypes = c.lenientArray(.personalInfoTypes)
        credentialTypes = c.lenientArray(.credentialTypes)
        fitnessFields = c.lenientArray(.fitnessFields)
        noteCategories = c.lenientArray(.noteCategories)
        benefitTypes = c.lenientArray(.benefitTypes)
        familyMembers = c.lenientArray(.familyMembers)
        customCostCategories = c.lenientOptional(.customCostCategories)
        costBuckets = c.lenientOptional(.costBuckets)
    }
}

public struct AppSettings: Codable, Equatable, Sendable {
    /// Legacy key name. It is the base-to-secondary rate: secondary = base x rate.
    public var eurToInrRate: Double
    public var displayCurrency: String
    public var baseCurrencyCode: String?
    public var secondaryCurrencyCode: String?
    public var regions: [Region]
    public var setupCompleted: Bool?
    public var locale: String?
    public var userName: String?
    public var nickname: String?
    public var email: String?
    public var phone: String?
    public var address: String?
    public var appName: String?
    public var users: [UserAccount]
    public var configDropdowns: ConfigDropdowns
    public var profilePictureFilename: String?
    public var profilePictureBase64: String?
    /// Expense groups; nil/empty = the default groups (`ExpenseGroups.resolve`).
    public var expenseGroups: [ExpenseGroup]?
    /// True once the Organise sheet was confirmed or dismissed for good.
    public var expenseGroupsMigrated: Bool?
    /// Default due day (1-28) for groups without their own; 10 when missing.
    public var expenseDueDay: Int?
    /// Fitness assistant preferences (targets, profile, meals, reminders).
    public var fitness: FitnessPrefs?
    /// Planner: archive completed items older than N days when the Planner opens (0, 7, 14, 30 or 90); nil or 0 = off.
    public var plannerAutoArchiveDays: Int?
    /// Unknown settings keys, carried through untouched.
    public var extras: [String: JSONValue]

    public init(
        eurToInrRate: Double = 1,
        displayCurrency: String = "",
        baseCurrencyCode: String? = nil,
        secondaryCurrencyCode: String? = nil,
        regions: [Region] = [],
        setupCompleted: Bool? = nil,
        locale: String? = nil,
        userName: String? = nil,
        nickname: String? = nil,
        email: String? = nil,
        phone: String? = nil,
        address: String? = nil,
        appName: String? = nil,
        users: [UserAccount] = [],
        configDropdowns: ConfigDropdowns = ConfigDropdowns(),
        profilePictureFilename: String? = nil,
        profilePictureBase64: String? = nil,
        expenseGroups: [ExpenseGroup]? = nil,
        expenseGroupsMigrated: Bool? = nil,
        expenseDueDay: Int? = nil,
        fitness: FitnessPrefs? = nil,
        plannerAutoArchiveDays: Int? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.eurToInrRate = eurToInrRate
        self.displayCurrency = displayCurrency
        self.baseCurrencyCode = baseCurrencyCode
        self.secondaryCurrencyCode = secondaryCurrencyCode
        self.regions = regions
        self.setupCompleted = setupCompleted
        self.locale = locale
        self.userName = userName
        self.nickname = nickname
        self.email = email
        self.phone = phone
        self.address = address
        self.appName = appName
        self.users = users
        self.configDropdowns = configDropdowns
        self.profilePictureFilename = profilePictureFilename
        self.profilePictureBase64 = profilePictureBase64
        self.expenseGroups = expenseGroups
        self.expenseGroupsMigrated = expenseGroupsMigrated
        self.expenseDueDay = expenseDueDay
        self.fitness = fitness
        self.plannerAutoArchiveDays = plannerAutoArchiveDays
        self.extras = extras
    }

    enum CodingKeys: String, CodingKey {
        case eurToInrRate, displayCurrency, baseCurrencyCode, secondaryCurrencyCode
        case regions, setupCompleted, locale, userName, nickname, email, phone
        case address, appName, users, configDropdowns
        case profilePictureFilename, profilePictureBase64
        case expenseGroups, expenseGroupsMigrated, expenseDueDay, fitness, plannerAutoArchiveDays
    }

    static let knownKeys: Set<String> = [
        "eurToInrRate", "displayCurrency", "baseCurrencyCode", "secondaryCurrencyCode", "regions",
        "setupCompleted", "locale", "userName", "nickname", "email", "phone", "address", "appName", "users",
        "configDropdowns", "profilePictureFilename", "profilePictureBase64", "expenseGroups",
        "expenseGroupsMigrated", "expenseDueDay", "fitness", "plannerAutoArchiveDays",
    ]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        eurToInrRate = c.lenientDouble(.eurToInrRate, default: 1)
        displayCurrency = c.lenient(.displayCurrency, default: "")
        baseCurrencyCode = c.lenientOptional(.baseCurrencyCode)
        secondaryCurrencyCode = c.lenientOptional(.secondaryCurrencyCode)
        regions = c.lenientArray(.regions)
        setupCompleted = c.lenientOptional(.setupCompleted)
        locale = c.lenientOptional(.locale)
        userName = c.lenientOptional(.userName)
        nickname = c.lenientOptional(.nickname)
        email = c.lenientOptional(.email)
        phone = c.lenientOptional(.phone)
        address = c.lenientOptional(.address)
        appName = c.lenientOptional(.appName)
        users = c.lenientArray(.users)
        configDropdowns = c.lenient(.configDropdowns, default: ConfigDropdowns())
        profilePictureFilename = c.lenientOptional(.profilePictureFilename)
        profilePictureBase64 = c.lenientOptional(.profilePictureBase64)
        expenseGroups = c.lenientOptional(.expenseGroups)
        expenseGroupsMigrated = c.lenientOptional(.expenseGroupsMigrated)
        if let day = c.lenientDoubleOptional(.expenseDueDay), day.isFinite, abs(day) < 1e6 {
            expenseDueDay = Int(day)
        } else {
            expenseDueDay = nil
        }
        fitness = c.lenientOptional(.fitness)
        if let days = c.lenientDoubleOptional(.plannerAutoArchiveDays), days.isFinite, abs(days) < 1e6 {
            plannerAutoArchiveDays = Int(days)
        } else {
            plannerAutoArchiveDays = nil
        }
        if let loose = try? decoder.container(keyedBy: DynamicKey.self) {
            extras = ExtrasCodec.read(loose, known: AppSettings.knownKeys)
        } else {
            extras = [:]
        }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(eurToInrRate, "eurToInrRate")
        try c.put(displayCurrency, "displayCurrency")
        try c.putIfPresent(baseCurrencyCode, "baseCurrencyCode")
        try c.putIfPresent(secondaryCurrencyCode, "secondaryCurrencyCode")
        try c.put(regions, "regions")
        try c.putIfPresent(setupCompleted, "setupCompleted")
        try c.putIfPresent(locale, "locale")
        try c.putIfPresent(userName, "userName")
        try c.putIfPresent(nickname, "nickname")
        try c.putIfPresent(email, "email")
        try c.putIfPresent(phone, "phone")
        try c.putIfPresent(address, "address")
        try c.putIfPresent(appName, "appName")
        try c.put(users, "users")
        try c.put(configDropdowns, "configDropdowns")
        try c.putIfPresent(profilePictureFilename, "profilePictureFilename")
        try c.putIfPresent(profilePictureBase64, "profilePictureBase64")
        try c.putIfPresent(expenseGroups, "expenseGroups")
        try c.putIfPresent(expenseGroupsMigrated, "expenseGroupsMigrated")
        try c.putIfPresent(expenseDueDay, "expenseDueDay")
        try c.putIfPresent(fitness, "fitness")
        try c.putIfPresent(plannerAutoArchiveDays, "plannerAutoArchiveDays")
        try ExtrasCodec.write(extras, known: AppSettings.knownKeys, to: &c)
    }

    /// The base currency code. Falls back to the device's currency; never a hardcoded code.
    /// Empty string when neither is known (the formatter then prints a plain number).
    public var resolvedBaseCurrency: String {
        if let code = baseCurrencyCode, !code.isEmpty {
            return code
        }
        return Locale.current.currencyCode ?? ""
    }

    public var resolvedSecondaryCurrency: String? {
        if let code = secondaryCurrencyCode, !code.isEmpty {
            return code
        }
        return nil
    }

    /// Name to greet the user with, if one is stored.
    public var greetingName: String? {
        for candidate in [nickname, userName] {
            if let value = candidate?.trimmingCharacters(in: .whitespaces), !value.isEmpty {
                return value
            }
        }
        return nil
    }
}
