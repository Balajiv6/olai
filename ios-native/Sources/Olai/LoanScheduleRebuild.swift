import Foundation
import OlaiCore

/// Pure helpers for re-generating a saved loan schedule without losing what the user recorded on it.
enum LoanScheduleRebuild {
    /// Prepayments recorded on a schedule, keyed by EMI month ("Mon YYYY").
    static func partClosures(of schedule: [EMIEntry]) -> [PartClosure] {
        schedule.compactMap { entry -> PartClosure? in
            guard let amount = entry.partClosure, amount != 0 else { return nil }
            return PartClosure(month: entry.month, amount: amount)
        }
    }

    /// Generates the schedule for the new inputs, re-applying the previous prepayments and paid flags by month.
    /// Prepayments given in `parameters` win; otherwise those of `previous` are used.
    static func rebuild(parameters: EMIParameters, previous: [EMIEntry]) -> [EMIEntry] {
        var params = parameters
        if params.existingPartClosures.isEmpty {
            params.existingPartClosures = partClosures(of: previous)
        }
        var schedule = EMICalculator.generateSchedule(params)
        let paidMonths = Set(previous.filter { $0.paid }.map { $0.month })
        for index in schedule.indices where paidMonths.contains(schedule[index].month) {
            schedule[index].paid = true
        }
        return schedule
    }

    /// True when the inputs differ from the saved loan (or there is no saved schedule), so a rebuild is needed.
    /// Name, region and the closed-on override never change the schedule.
    static func scheduleWouldChange(parameters: EMIParameters, loan: HomeLoan, previous: [EMIEntry]) -> Bool {
        if previous.isEmpty { return true }
        let rateGap = abs(
            EMICalculator.normalizedRate(parameters.annualInterestRate)
                - EMICalculator.normalizedRate(loan.annualInterestRate)
        )
        let sameRate = rateGap < 1e-9
        let sameStart = YearMonth(isoDate: parameters.startDate) == YearMonth(isoDate: loan.loanStartDate)
        let samePrincipal = abs(parameters.principal - loan.loanPrincipal) < 0.005
        let samePrepaid = abs(parameters.prepaymentAmount - loan.prepaymentAmount) < 0.005
        let sameTenure = parameters.tenureMonths == loan.loanTenureMonths
        return !(sameRate && sameStart && samePrincipal && samePrepaid && sameTenure)
    }
}
