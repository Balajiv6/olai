import Foundation
import OlaiCore

/// Loan actions on the shared store. All maths is in `OlaiCore.Loans` / `EMICalculator`.
extension AppStore {
    var hasLoan: Bool { !data.emiSchedule.isEmpty }

    /// Currency of the loan: the base currency unless the loan's region is a later region.
    var loanFormatter: CurrencyFormatter {
        let settings = data.settings
        let base = settings.resolvedBaseCurrency
        let region = (data.homeLoan.loanRegion ?? "").trimmingCharacters(in: .whitespaces)
        guard !region.isEmpty, let secondary = settings.resolvedSecondaryCurrency else {
            return CurrencyFormatter(currencyCode: base)
        }
        let code = Loans.currencyCode(
            regions: settings.regions,
            loanRegion: region,
            baseCurrencyCode: base,
            secondaryCurrencyCode: secondary
        )
        return CurrencyFormatter(currencyCode: code)
    }

    /// Monthly rate used when a prepayment is edited (stored rate may be a fraction or a percentage).
    var loanMonthlyRate: Double {
        let loan = data.homeLoan
        let stored = loan.annualInterestRate > 0 ? loan.annualInterestRate : loan.interestRate
        return Loans.monthlyRate(of: stored)
    }

    func setLoanPaid(month: String, paid: Bool) {
        update { $0.emiSchedule = Loans.settingPaid($0.emiSchedule, month: month, paid: paid) }
    }

    /// Sets (or clears, with nil or 0) the prepayment of one month; the tail is recalculated by the Core.
    @discardableResult
    func setPrepayment(month: String, amount: Double?) -> Bool {
        guard let result = Loans.applyPartClosureEdit(
            data.emiSchedule,
            month: month,
            value: amount,
            monthlyRate: loanMonthlyRate
        ) else { return false }
        update { $0.emiSchedule = result.schedule }
        return true
    }

    /// Whether saving these inputs would change the stored schedule (name, region and closed-on never do).
    func loanScheduleWouldChange(parameters: EMIParameters) -> Bool {
        LoanScheduleRebuild.scheduleWouldChange(parameters: parameters, loan: data.homeLoan, previous: data.emiSchedule)
    }

    /// Saves calculator inputs as "my loan". The schedule is rebuilt only when an input that affects it changed,
    /// and then keeps the prepayments and paid instalments recorded on the old schedule (matched by month).
    func saveLoan(parameters: EMIParameters, regionName: String?) {
        let previous = data.emiSchedule
        let changed = LoanScheduleRebuild.scheduleWouldChange(parameters: parameters, loan: data.homeLoan, previous: previous)
        let schedule: [EMIEntry] = changed
            ? LoanScheduleRebuild.rebuild(parameters: parameters, previous: previous)
            : previous
        let emi = schedule.first?.emiAmount
        update { data in
            data.homeLoan.loanPrincipal = parameters.principal
            data.homeLoan.annualInterestRate = parameters.annualInterestRate
            data.homeLoan.loanStartDate = parameters.startDate
            data.homeLoan.loanTenureMonths = parameters.tenureMonths
            data.homeLoan.prepaymentAmount = parameters.prepaymentAmount
            data.homeLoan.useCalculatedEMI = true
            data.homeLoan.emiAmount = emi
            data.homeLoan.loanRegion = regionName
            data.emiSchedule = schedule
        }
    }

    /// Forces the loan to show as closed from that month (YYYY-MM), or clears the override with nil.
    func setLoanClosedOn(_ month: YearMonth?) {
        update { $0.homeLoan.closedOn = month?.planKey }
    }

    func setLoanName(_ name: String) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        update { $0.homeLoan.loanName = trimmed.isEmpty ? nil : trimmed }
    }
}
