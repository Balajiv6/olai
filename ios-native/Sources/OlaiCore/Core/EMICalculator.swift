import Foundation

public struct PartClosure: Equatable, Sendable {
    /// EMI month key, e.g. "Mar 2026".
    public var month: String
    public var amount: Double

    public init(month: String, amount: Double) {
        self.month = month
        self.amount = amount
    }
}

public struct EMIParameters: Equatable, Sendable {
    public var principal: Double
    /// Decimal (0.0935) or percentage (9.35); a value >= 1 is treated as a percentage.
    public var annualInterestRate: Double
    public var tenureMonths: Int
    /// ISO date; only its year and month are used.
    public var startDate: String
    public var prepaymentAmount: Double
    public var existingPartClosures: [PartClosure]

    public init(
        principal: Double,
        annualInterestRate: Double,
        tenureMonths: Int,
        startDate: String,
        prepaymentAmount: Double = 0,
        existingPartClosures: [PartClosure] = []
    ) {
        self.principal = principal
        self.annualInterestRate = annualInterestRate
        self.tenureMonths = tenureMonths
        self.startDate = startDate
        self.prepaymentAmount = prepaymentAmount
        self.existingPartClosures = existingPartClosures
    }
}

public struct EMIResult: Equatable, Sendable {
    public var emi: Double
    public var totalPayment: Double
    public var totalInterest: Double
}

public struct EMIScheduleStats: Equatable, Sendable {
    public var totalEMIs: Int
    public var paidEMIs: Int
    public var remainingEMIs: Int
    public var totalInterest: Double
    public var interestPaidSoFar: Double
    public var remainingInterest: Double
    public var currentBalance: Double
    public var totalPartClosures: Double
}

/// Reducing-balance EMI maths. A line-by-line port of client/src/utils/emiCalculator.ts.
///
/// EMI = P * r * (1+r)^n / ((1+r)^n - 1), r = annual rate / 12.
public enum EMICalculator {
    /// Interest rates are stored as decimals (0.0935 = 9.35%); a value >= 1 is a percentage.
    public static func normalizedRate(_ annualInterestRate: Double) -> Double {
        annualInterestRate >= 1 ? annualInterestRate / 100 : annualInterestRate
    }

    /// Percentage to show in a form for a stored rate (0.0935 -> 9.35, 9.35 -> 9.35).
    public static func displayPercent(forStoredRate rate: Double) -> Double {
        rate >= 1 ? rate : rate * 100
    }

    /// Monthly EMI rounded to 2 decimals. Returns principal / tenure for a zero rate.
    public static func calculateEMI(principal: Double, annualInterestRate: Double, tenureMonths: Int) -> Double {
        if principal <= 0 || tenureMonths <= 0 { return 0 }
        if annualInterestRate <= 0 { return principal / Double(tenureMonths) }

        let r = normalizedRate(annualInterestRate) / 12
        let growth = pow(1 + r, Double(tenureMonths))
        let emi = (principal * r * growth) / (growth - 1)
        return Rounding.round2(emi)
    }

    /// EMI, total payment and total interest, each rounded to a whole number.
    public static func calculateSummary(principal: Double, annualInterestRate: Double, tenureMonths: Int) -> EMIResult {
        let emi = calculateEMI(principal: principal, annualInterestRate: annualInterestRate, tenureMonths: tenureMonths)
        let totalPayment = emi * Double(tenureMonths)
        let totalInterest = totalPayment - principal
        return EMIResult(
            emi: Rounding.jsRound(emi),
            totalPayment: Rounding.jsRound(totalPayment),
            totalInterest: Rounding.jsRound(totalInterest)
        )
    }

    /// Full month-by-month schedule.
    ///
    /// - interest = round2(opening * r)
    /// - principal = min(emi - interest, opening); the last scheduled instalment repays the whole balance
    /// - closing = max(0, round2(opening - principal - partClosure))
    ///
    /// `fallbackStart` is used only when `startDate` cannot be parsed.
    public static func generateSchedule(_ params: EMIParameters, fallbackStart: YearMonth = .current()) -> [EMIEntry] {
        let financed = params.principal - params.prepaymentAmount
        guard params.principal > 0, params.tenureMonths > 0, financed > 0 else { return [] }

        let r = normalizedRate(params.annualInterestRate) / 12
        let emi = calculateEMI(principal: financed, annualInterestRate: params.annualInterestRate, tenureMonths: params.tenureMonths)
        let start = YearMonth(isoDate: params.startDate) ?? fallbackStart

        var partClosureByMonth: [String: Double] = [:]
        for closure in params.existingPartClosures {
            partClosureByMonth[closure.month] = closure.amount
        }

        var schedule: [EMIEntry] = []
        schedule.reserveCapacity(params.tenureMonths)

        var opening = financed
        var interestPaidSoFar = 0.0
        var principalPaidSoFar = params.prepaymentAmount

        for index in 0..<params.tenureMonths {
            let monthKey = start.adding(months: index).shortKey
            let interest = Rounding.round2(opening * r)

            // Never repay more than is outstanding; the last instalment clears any rounding residue.
            let isLastScheduled = index == params.tenureMonths - 1
            let principalForMonth = isLastScheduled
                ? opening
                : Rounding.round2(min(emi - interest, opening))

            let closure = partClosureByMonth[monthKey] ?? 0
            let partClosure: Double? = closure != 0 ? closure : nil

            let closing = max(0, Rounding.round2(opening - principalForMonth - closure))

            interestPaidSoFar = Rounding.round2(interestPaidSoFar + interest)
            principalPaidSoFar = Rounding.round2(principalPaidSoFar + principalForMonth + closure)

            schedule.append(EMIEntry(
                month: monthKey,
                principalAmount: opening,
                emiAmount: Rounding.round2(min(emi, principalForMonth + interest)),
                interestPaid: interest,
                principlePaid: principalForMonth,
                closingBalance: closing,
                closingBalanceWithPayment: closing,
                interestPaidSoFar: interestPaidSoFar,
                preclosureAmount: Rounding.round2(closing * 1.02),
                principalPaidSoFar: principalPaidSoFar,
                partClosure: partClosure,
                paid: false
            ))

            opening = closing
            if opening <= 0 { break }
        }

        return schedule
    }

    /// Applies a part closure in `partClosureMonth`; the EMI stays the same so the tenure shrinks.
    /// Returns `currentSchedule` unchanged when the month is not in the schedule.
    public static func recalculateAfterPartClosure(
        schedule currentSchedule: [EMIEntry],
        partClosureMonth: String,
        partClosureAmount: Double,
        annualInterestRate: Double
    ) -> [EMIEntry] {
        guard let closureIndex = currentSchedule.firstIndex(where: { $0.month == partClosureMonth }),
              let closureMonth = YearMonth(shortKey: partClosureMonth) else {
            return currentSchedule
        }

        let r = normalizedRate(annualInterestRate) / 12
        let emi = currentSchedule.first?.emiAmount ?? 0

        var newSchedule = Array(currentSchedule[0...closureIndex])

        var closureEntry = newSchedule[closureIndex]
        let closureInterest = Rounding.round2(closureEntry.principalAmount * r)
        let closurePrinciple = Rounding.round2(emi - closureInterest)
        let closureClosing = Rounding.round2(closureEntry.principalAmount - closurePrinciple - partClosureAmount)
        closureEntry.partClosure = partClosureAmount
        closureEntry.interestPaid = closureInterest
        closureEntry.principlePaid = closurePrinciple
        closureEntry.closingBalance = max(0, closureClosing)
        closureEntry.closingBalanceWithPayment = max(0, closureClosing)
        var principalPaidSoFar = Rounding.round2(closureEntry.principalPaidSoFar + partClosureAmount)
        closureEntry.principalPaidSoFar = principalPaidSoFar
        newSchedule[closureIndex] = closureEntry

        var opening = closureEntry.closingBalance
        var interestPaidSoFar = closureEntry.interestPaidSoFar

        var monthIndex = 1
        while opening > 0 {
            let monthKey = closureMonth.adding(months: monthIndex).shortKey

            let interest = Rounding.round2(opening * r)
            let principalForMonth = Rounding.round2(min(emi - interest, opening))
            let closing = Rounding.round2(opening - principalForMonth)

            interestPaidSoFar = Rounding.round2(interestPaidSoFar + interest)
            principalPaidSoFar = Rounding.round2(principalPaidSoFar + principalForMonth)

            let clamped = max(0, closing)
            newSchedule.append(EMIEntry(
                month: monthKey,
                principalAmount: opening,
                emiAmount: opening + interest < emi ? Rounding.round2(opening + interest) : emi,
                interestPaid: interest,
                principlePaid: principalForMonth,
                closingBalance: clamped,
                closingBalanceWithPayment: clamped,
                interestPaidSoFar: interestPaidSoFar,
                preclosureAmount: Rounding.round2(clamped * 1.02),
                principalPaidSoFar: principalPaidSoFar,
                partClosure: nil,
                paid: false
            ))

            opening = clamped
            monthIndex += 1

            // Safety limit to prevent infinite loops (e.g. an EMI below the monthly interest).
            if monthIndex > 600 { break }
        }

        return newSchedule
    }

    /// Months needed to clear `currentBalance` at `emi` per month: n = -log(1 - P*r/EMI) / log(1+r).
    public static func remainingTenure(currentBalance: Double, emi: Double, annualInterestRate: Double) -> Int {
        if currentBalance <= 0 || emi <= 0 { return 0 }

        let r = normalizedRate(annualInterestRate) / 12
        if r <= 0 {
            let months = (currentBalance / emi).rounded(.up)
            return months.isFinite && months < 1e9 ? Int(months) : 0
        }

        let term = 1 - (currentBalance * r) / emi
        if term <= 0 { return 0 }

        let months = (-log(term) / log(1 + r)).rounded(.up)
        return months.isFinite && months < 1e9 ? Int(months) : 0
    }

    /// Interest saved by a part closure with the tenure kept fixed: the amount would otherwise
    /// have been repaid as its own reducing-balance loan, so savings = (its EMI x months) - amount.
    public static func interestSavings(partClosureAmount: Double, remainingMonths: Int, annualInterestRate: Double) -> Double {
        if partClosureAmount <= 0 || remainingMonths <= 0 { return 0 }

        let r = normalizedRate(annualInterestRate) / 12
        if r <= 0 { return 0 }

        let growth = pow(1 + r, Double(remainingMonths))
        let shareEmi = (partClosureAmount * r * growth) / (growth - 1)
        let savings = shareEmi * Double(remainingMonths) - partClosureAmount
        return Rounding.round2(savings)
    }

    public static func stats(for schedule: [EMIEntry]) -> EMIScheduleStats {
        guard let lastEntry = schedule.last else {
            return EMIScheduleStats(
                totalEMIs: 0, paidEMIs: 0, remainingEMIs: 0, totalInterest: 0,
                interestPaidSoFar: 0, remainingInterest: 0, currentBalance: 0, totalPartClosures: 0
            )
        }

        let paidEMIs = schedule.filter { $0.paid }.count
        let currentEntry = schedule.last(where: { $0.paid }) ?? schedule[0]

        let totalInterest = lastEntry.interestPaidSoFar
        let interestPaidSoFar = currentEntry.interestPaidSoFar
        let totalPartClosures = schedule.reduce(0) { $0 + ($1.partClosure ?? 0) }

        return EMIScheduleStats(
            totalEMIs: schedule.count,
            paidEMIs: paidEMIs,
            remainingEMIs: schedule.count - paidEMIs,
            totalInterest: totalInterest,
            interestPaidSoFar: interestPaidSoFar,
            remainingInterest: totalInterest - interestPaidSoFar,
            currentBalance: currentEntry.closingBalance,
            totalPartClosures: totalPartClosures
        )
    }
}
