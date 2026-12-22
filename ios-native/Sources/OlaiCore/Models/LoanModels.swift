import Foundation

public struct EMIEntry: Codable, Equatable, Sendable {
    /// Locale-independent English "Mon YYYY", e.g. "Jan 2026".
    public var month: String
    public var principalAmount: Double
    public var emiAmount: Double
    public var interestPaid: Double
    public var principlePaid: Double
    public var closingBalance: Double
    public var closingBalanceWithPayment: Double
    public var interestPaidSoFar: Double
    public var preclosureAmount: Double
    public var principalPaidSoFar: Double
    public var partClosure: Double?
    public var paid: Bool

    public init(
        month: String = "",
        principalAmount: Double = 0,
        emiAmount: Double = 0,
        interestPaid: Double = 0,
        principlePaid: Double = 0,
        closingBalance: Double = 0,
        closingBalanceWithPayment: Double = 0,
        interestPaidSoFar: Double = 0,
        preclosureAmount: Double = 0,
        principalPaidSoFar: Double = 0,
        partClosure: Double? = nil,
        paid: Bool = false
    ) {
        self.month = month
        self.principalAmount = principalAmount
        self.emiAmount = emiAmount
        self.interestPaid = interestPaid
        self.principlePaid = principlePaid
        self.closingBalance = closingBalance
        self.closingBalanceWithPayment = closingBalanceWithPayment
        self.interestPaidSoFar = interestPaidSoFar
        self.preclosureAmount = preclosureAmount
        self.principalPaidSoFar = principalPaidSoFar
        self.partClosure = partClosure
        self.paid = paid
    }

    enum CodingKeys: String, CodingKey {
        case month, principalAmount, emiAmount, interestPaid, principlePaid
        case closingBalance, closingBalanceWithPayment, interestPaidSoFar
        case preclosureAmount, principalPaidSoFar, partClosure, paid
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        month = c.lenient(.month, default: "")
        principalAmount = c.lenientDouble(.principalAmount)
        emiAmount = c.lenientDouble(.emiAmount)
        interestPaid = c.lenientDouble(.interestPaid)
        principlePaid = c.lenientDouble(.principlePaid)
        closingBalance = c.lenientDouble(.closingBalance)
        closingBalanceWithPayment = c.lenientDouble(.closingBalanceWithPayment, default: closingBalance)
        interestPaidSoFar = c.lenientDouble(.interestPaidSoFar)
        preclosureAmount = c.lenientDouble(.preclosureAmount)
        principalPaidSoFar = c.lenientDouble(.principalPaidSoFar)
        partClosure = c.lenientDoubleOptional(.partClosure)
        // Migration 5: `paid` defaults to false.
        paid = c.lenientBool(.paid)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(month, forKey: .month)
        try c.encode(principalAmount, forKey: .principalAmount)
        try c.encode(emiAmount, forKey: .emiAmount)
        try c.encode(interestPaid, forKey: .interestPaid)
        try c.encode(principlePaid, forKey: .principlePaid)
        try c.encode(closingBalance, forKey: .closingBalance)
        try c.encode(closingBalanceWithPayment, forKey: .closingBalanceWithPayment)
        try c.encode(interestPaidSoFar, forKey: .interestPaidSoFar)
        try c.encode(preclosureAmount, forKey: .preclosureAmount)
        try c.encode(principalPaidSoFar, forKey: .principalPaidSoFar)
        // The web app stores an explicit null when there is no part closure.
        try c.encode(partClosure, forKey: .partClosure)
        try c.encode(paid, forKey: .paid)
    }
}

/// The loan inputs. Property/construction details are carried through untouched as JSON.
public struct HomeLoan: Codable, Equatable, Sendable {
    public var loanType: String?
    public var loanName: String?
    public var loanPrincipal: Double
    /// Decimal (0.0935 = 9.35%). A value >= 1 is treated as a percentage by EMICalculator.
    public var annualInterestRate: Double
    public var loanStartDate: String
    public var useCalculatedEMI: Bool
    public var loanSanctioned: Double
    public var prepaymentAmount: Double
    public var interestRate: Double
    public var loanTenureMonths: Int
    public var loanRegion: String?
    /// Optional override (YYYY-MM): forces the loan to show as fully paid from that month.
    public var closedOn: String?
    public var emiAmount: Double?
    public var loanProfiles: JSONValue?
    public var propertyLoan: JSONValue?

    public init(
        loanType: String? = nil,
        loanName: String? = nil,
        loanPrincipal: Double = 0,
        annualInterestRate: Double = 0,
        loanStartDate: String = "",
        useCalculatedEMI: Bool = false,
        loanSanctioned: Double = 0,
        prepaymentAmount: Double = 0,
        interestRate: Double = 0,
        loanTenureMonths: Int = 0,
        loanRegion: String? = nil,
        closedOn: String? = nil,
        emiAmount: Double? = nil,
        loanProfiles: JSONValue? = nil,
        propertyLoan: JSONValue? = nil
    ) {
        self.loanType = loanType
        self.loanName = loanName
        self.loanPrincipal = loanPrincipal
        self.annualInterestRate = annualInterestRate
        self.loanStartDate = loanStartDate
        self.useCalculatedEMI = useCalculatedEMI
        self.loanSanctioned = loanSanctioned
        self.prepaymentAmount = prepaymentAmount
        self.interestRate = interestRate
        self.loanTenureMonths = loanTenureMonths
        self.loanRegion = loanRegion
        self.closedOn = closedOn
        self.emiAmount = emiAmount
        self.loanProfiles = loanProfiles
        self.propertyLoan = propertyLoan
    }

    enum CodingKeys: String, CodingKey {
        case loanType, loanName, loanPrincipal, annualInterestRate, loanStartDate
        case useCalculatedEMI, loanSanctioned, prepaymentAmount, interestRate
        case loanTenureMonths, loanRegion, closedOn, emiAmount, loanProfiles, propertyLoan
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        loanType = c.lenientOptional(.loanType)
        loanName = c.lenientOptional(.loanName)
        let sanctioned = c.lenientDouble(.loanSanctioned)
        let legacyRate = c.lenientDouble(.interestRate)
        loanSanctioned = sanctioned
        interestRate = legacyRate
        // Migration 7: older backups only have loanSanctioned / interestRate.
        loanPrincipal = c.lenientDoubleOptional(.loanPrincipal) ?? sanctioned
        annualInterestRate = c.lenientDoubleOptional(.annualInterestRate) ?? legacyRate
        loanStartDate = c.lenient(.loanStartDate, default: "")
        useCalculatedEMI = c.lenientBool(.useCalculatedEMI)
        prepaymentAmount = c.lenientDouble(.prepaymentAmount)
        loanTenureMonths = c.lenientInt(.loanTenureMonths)
        loanRegion = c.lenientOptional(.loanRegion)
        closedOn = c.lenientOptional(.closedOn)
        emiAmount = c.lenientDoubleOptional(.emiAmount)
        loanProfiles = c.lenientOptional(.loanProfiles)
        propertyLoan = c.lenientOptional(.propertyLoan)
    }
}
