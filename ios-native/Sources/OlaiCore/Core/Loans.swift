import Foundation

// Port of client/src/utils/loans.ts. Month keys are English "Mon YYYY" (never locale formatted) and are
// read with `YearMonth(shortKey:)`. `now` is always a parameter (a `LocalDate`).

public enum LoanState: String, Sendable {
    case none
    case active
    case closed
}

/// Principal repaid up to `now`, what is left, the EMI and the last month.
public struct LoanProgress: Equatable, Sendable {
    public var paid: Double
    public var remaining: Double
    public var emi: Double
    public var endLabel: String
}

public struct LoanFlowParams: Equatable, Sendable {
    public var pct: Double
    public var coins: Int
    public var dur: Double
}

public struct EmiEditResult: Equatable, Sendable {
    public var schedule: [EMIEntry]
    public var recalculated: Bool
}

public struct PartClosureSummary: Equatable, Sendable {
    public var month: String
    public var amount: Double
    /// Balance after the EMI, before the prepayment (principalAmount - principlePaid).
    public var openingBalance: Double
    public var closingBalance: Double
}

public struct EmiSummary: Equatable, Sendable {
    public var actualTotalPayment: Double
    public var actualTotalInterest: Double
    public var totalPartClosures: Double
    public var actualEndDate: String
    public var originalEndDate: String
    public var monthsSaved: Int
    public var yearsSaved: Int
    public var remainingMonthsSaved: Int
    public var partClosureEntries: [PartClosureSummary]
}

public struct PrepayEntry: Equatable, Sendable {
    public var month: String
    public var amount: Double
}

public struct LoanSummaryData: Equatable, Sendable {
    public var propertyCost: Double
    public var loanAmount: Double
    public var ownMoney: Double
    /// Share of the property cost covered by the loan (0...1); 0 when the cost is unknown.
    public var loanShare: Double
    /// Annual rate as a fraction (0.0935).
    public var rate: Double
    public var tenureMonths: Int
    public var actualMonths: Int
    public var emi: Double
    public var startMonth: String
    public var endMonth: String
    public var interestTotal: Double
    public var totalPayment: Double
    public var prepayTotal: Double
    public var prepayEntries: [PrepayEntry]
    /// Registration + construction extra costs paid on top of the loan.
    public var extraCosts: Double
    public var monthsSaved: Int
    public var interestSaved: Double
}

public struct SplitPoint: Equatable, Identifiable, Sendable {
    public var label: String
    public var principal: Double
    public var interest: Double
    public var prepay: Double
    public var total: Double

    public var id: String { label }
}

public enum SplitGranularity: String, Sendable {
    case year
    case month
}

public enum PrepaymentStatus: String, Sendable {
    case made
    case planned
}

public struct PrepaymentRow: Equatable, Identifiable, Sendable {
    public var month: String
    public var scheduleIndex: Int
    public var amount: Double
    /// Balance after the EMI, before the prepayment.
    public var balanceBefore: Double
    public var balanceAfter: Double
    public var status: PrepaymentStatus
    /// Estimates for this prepayment alone.
    public var interestSaved: Double
    public var monthsSaved: Int

    public var id: String { month + "#" + String(scheduleIndex) }
}

public struct PrepaymentTotals: Equatable, Sendable {
    public var count: Int
    public var total: Double
    public var made: Double
    public var planned: Double
}

/// A pin for the split chart.
public struct PrepayMarker: Equatable, Sendable {
    public var month: String
    public var amount: Double
    public var status: PrepaymentStatus
    public var seriesIndex: Int
}

public enum LoanScheduleRowKind: String, Sendable {
    case emi
    case prepay
}

public struct LoanScheduleRow: Equatable, Identifiable, Sendable {
    public var key: String
    public var kind: LoanScheduleRowKind
    public var entry: EMIEntry
    public var opening: Double
    public var closing: Double
    public var status: PrepaymentStatus?

    public var id: String { key }
}

public enum Loans {
    /// A loan counts as repaid when less than this is left (rounding residue).
    static let closedEpsilon = 0.5
    /// Hard stop when regenerating a tail (50 years), so a bad EMI that never amortises cannot loop forever.
    static let maxTailRows = 600
    static let maxSimMonths = 1200

    private static func round2(_ n: Double) -> Double { Rounding.round2(n) }

    /// Currency code of a loan: the base currency when its region is the first region, otherwise the secondary one.
    public static func currencyCode(
        regions: [Region],
        loanRegion: String?,
        baseCurrencyCode: String,
        secondaryCurrencyCode: String
    ) -> String {
        let index = regions.firstIndex(where: { $0.name == (loanRegion ?? "") })
        return index == 0 ? baseCurrencyCode : secondaryCurrencyCode
    }

    /// Monthly rate from a stored annual rate. Values above 1 are percentages (9.35 means 9.35%), values <= 1 are
    /// already decimals (0.0935). So a stored rate of exactly 1 is read as 100% a year, never as 1%.
    public static func monthlyRate(of rate: Double) -> Double {
        let annual = rate > 1 ? rate / 100 : rate
        return annual / 12
    }

    // MARK: Editing the schedule

    /// Sets the `paid` flag of one row.
    public static func settingPaid(_ schedule: [EMIEntry], month: String, paid: Bool) -> [EMIEntry] {
        var updated = schedule
        if let index = updated.firstIndex(where: { $0.month == month }) {
            updated[index].paid = paid
        }
        return updated
    }

    /// Applies a manual part-closure edit of one schedule row. That month and every later month are recalculated
    /// (closing balance = opening - principal paid - part closure). The tail is rebuilt from the EMI and rate, so
    /// it is trimmed once the loan clears and extended again (new rows) when a closure is reduced or removed.
    /// Returns nil when `month` is not in the schedule.
    public static func applyPartClosureEdit(
        _ schedule: [EMIEntry],
        month: String,
        value: Double?,
        monthlyRate: Double
    ) -> EmiEditResult? {
        guard let globalIndex = schedule.firstIndex(where: { $0.month == month }) else { return nil }
        var updated = schedule

        let newPartClosure = value ?? 0
        let oldPartClosure = updated[globalIndex].partClosure ?? 0
        let r = monthlyRate
        let emi = updated[globalIndex].emiAmount
        let currentEntry = updated[globalIndex]

        let interest = round2(r * currentEntry.principalAmount)
        let principlePaid = round2(emi - interest)
        let newClosingBalance = round2(currentEntry.principalAmount - principlePaid - newPartClosure)

        var edited = updated[globalIndex]
        edited.partClosure = newPartClosure
        edited.interestPaid = interest
        edited.principlePaid = principlePaid
        edited.closingBalance = max(0, newClosingBalance)
        edited.closingBalanceWithPayment = max(0, newClosingBalance)
        edited.principalPaidSoFar = round2(currentEntry.principalPaidSoFar - oldPartClosure - currentEntry.principlePaid + principlePaid + newPartClosure)
        edited.preclosureAmount = round2(max(0, newClosingBalance) * 1.02)
        updated[globalIndex] = edited

        var principal = max(0, newClosingBalance)
        var interestPaidSoFar = updated[globalIndex].interestPaidSoFar
        var principalPaidSoFar = updated[globalIndex].principalPaidSoFar
        var lastRow = updated[globalIndex]
        var i = globalIndex + 1

        while principal > 0 && i - globalIndex <= maxTailRows {
            let existing: EMIEntry? = i < updated.count ? updated[i] : nil
            let existingPartClosure = existing?.partClosure ?? 0
            let interestForMonth = round2(r * principal)
            if emi - interestForMonth <= 0 { break } // the EMI never amortises; keep what exists rather than loop
            var principalForMonth = round2(min(emi - interestForMonth, principal))
            var closingBalance = round2(principal - principalForMonth - existingPartClosure)
            // A rounding residue (under one currency unit) is absorbed by this instalment instead of adding a row.
            if closingBalance > 0 && closingBalance < 1 {
                principalForMonth = round2(principalForMonth + closingBalance)
                closingBalance = 0
            }

            interestPaidSoFar = round2(interestPaidSoFar + interestForMonth)
            principalPaidSoFar = round2(principalPaidSoFar + principalForMonth + existingPartClosure)

            var row: EMIEntry
            if let found = existing {
                row = found
            } else {
                guard let last = YearMonth(shortKey: lastRow.month) else { break }
                row = EMIEntry(month: last.adding(months: 1).shortKey, partClosure: nil, paid: false)
            }
            row.principalAmount = principal
            row.emiAmount = principal + interestForMonth < emi ? round2(principal + interestForMonth) : emi
            row.interestPaid = interestForMonth
            row.principlePaid = principalForMonth
            row.closingBalance = max(0, closingBalance)
            row.closingBalanceWithPayment = max(0, closingBalance)
            row.interestPaidSoFar = interestPaidSoFar
            row.principalPaidSoFar = principalPaidSoFar
            row.preclosureAmount = round2(max(0, closingBalance) * 1.02)

            if i < updated.count {
                updated[i] = row
            } else {
                updated.append(row)
            }
            lastRow = row
            principal = max(0, closingBalance)
            i += 1
        }

        // The loan is cleared: rows after that month are not needed (they are regenerated if a closure is reverted).
        var clearedAt = -1
        var j = globalIndex
        while j < updated.count {
            if updated[j].closingBalance <= 0 {
                clearedAt = j
                break
            }
            j += 1
        }
        if clearedAt != -1 && clearedAt < updated.count - 1 {
            updated.removeSubrange((clearedAt + 1)...)
        }
        return EmiEditResult(schedule: updated, recalculated: true)
    }

    // MARK: State and progress

    /// `YYYY-MM` (as stored in `homeLoan.closedOn`) -> that month, or nil when malformed.
    public static func parseClosedOn(_ closedOn: String?) -> YearMonth? {
        let text = (closedOn ?? "").trimmingCharacters(in: .whitespaces)
        let chars = Array(text)
        guard chars.count == 7, chars[4] == "-" else { return nil }
        guard let year = Int(String(chars[0..<4])), let month = Int(String(chars[5..<7])) else { return nil }
        guard String(chars[0..<4]).allSatisfy({ $0.isASCII && $0.isNumber }), String(chars[5..<7]).allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
        guard month >= 1, month <= 12 else { return nil }
        return YearMonth(year: year, month: month)
    }

    private static func isReached(_ monthKey: String, now: LocalDate) -> Bool {
        guard let month = YearMonth(shortKey: monthKey) else { return false }
        return month <= now.yearMonth
    }

    /// Principal repaid up to `now`, what is left, the EMI and the last month; nil for an empty schedule.
    public static func progress(_ schedule: [EMIEntry], now: LocalDate) -> LoanProgress? {
        guard let first = schedule.first, let last = schedule.last else { return nil }
        let total = first.principalAmount
        let done = schedule.filter { isReached($0.month, now: now) }
        let paid = min(total, done.last?.principalPaidSoFar ?? 0)
        return LoanProgress(paid: paid, remaining: max(0, total - paid), emi: first.emiAmount, endLabel: last.month)
    }

    /// none = no schedule. closed when the user forced it with a valid `closedOn` (YYYY-MM), nothing is left to
    /// repay, every instalment is ticked paid, or the last instalment clears the balance and its month has been
    /// reached.
    public static func loanState(_ schedule: [EMIEntry], now: LocalDate, closedOn: String? = nil) -> LoanState {
        guard let last = schedule.last else { return .none }
        if parseClosedOn(closedOn) != nil { return .closed }
        if let p = progress(schedule, now: now), p.remaining <= closedEpsilon { return .closed }
        if schedule.allSatisfy({ $0.paid }) { return .closed }
        if last.closingBalance <= closedEpsilon && isReached(last.month, now: now) { return .closed }
        return .active
    }

    /// Paid/remaining principal for the hero scene; a closed loan is always fully paid (also when forced by `closedOn`).
    public static func flowAmounts(_ schedule: [EMIEntry], now: LocalDate, state: LoanState) -> LoanProgress? {
        guard var p = progress(schedule, now: now) else { return nil }
        if state == .closed {
            let total = p.paid + p.remaining
            p.paid = total
            p.remaining = 0
        }
        return p
    }

    /// Instalments whose month has been reached (this month included).
    public static func monthsElapsed(_ schedule: [EMIEntry], now: LocalDate) -> Int {
        schedule.filter { isReached($0.month, now: now) }.count
    }

    /// Month shown as "closed": the forced `closedOn` (YYYY-MM) when valid, otherwise the last instalment month.
    public static func closedMonthLabel(_ schedule: [EMIEntry], closedOn: String?) -> String {
        if let forced = parseClosedOn(closedOn) { return forced.shortKey }
        return schedule.last?.month ?? ""
    }

    /// Scene tuning: more repaid means a steadier, faster stream of coins. Closed loans get a one-shot burst of 6.
    public static func flowParams(paid: Double, remaining: Double, closed: Bool) -> LoanFlowParams {
        if closed { return LoanFlowParams(pct: 1, coins: 6, dur: 1.6) }
        let total = paid + remaining
        let pct = total > 0 ? Visuals.clamp01(paid / total) : 0
        return LoanFlowParams(
            pct: pct,
            coins: 2 + Int((pct * 4).rounded(.up)),
            dur: Rounding.jsRound((4.5 - 2.1 * pct) * 10) / 10
        )
    }

    // MARK: Celebration (once per loan)

    /// JavaScript's number-to-string for the common cases (integers without a trailing ".0").
    static func jsNumberString(_ value: Double) -> String {
        if value.isFinite && value == value.rounded() && abs(value) < 1e15 {
            return String(Int64(value))
        }
        return String(value)
    }

    /// Identifies one loan for the once-only celebration, so a later loan celebrates again.
    public static func celebrationKey(_ loan: HomeLoan?) -> String {
        guard let l = loan else { return "||0" }
        var amount = l.loanPrincipal
        if amount == 0 { amount = l.loanSanctioned }
        return (l.loanName ?? "") + "|" + l.loanStartDate + "|" + jsNumberString(amount)
    }

    private static func parseKeys(_ raw: String?) -> [String] {
        guard let raw = raw, let data = raw.data(using: .utf8) else { return [] }
        guard let object = try? JSONSerialization.jsonObject(with: data, options: []) else { return [] }
        guard let array = object as? [Any] else { return [] }
        return array.compactMap { $0 as? String }
    }

    public static func hasCelebrated(_ raw: String?, key: String) -> Bool {
        parseKeys(raw).contains(key)
    }

    /// Returns the new stored value (JSON array of keys) with `key` added once.
    public static func markCelebrated(_ raw: String?, key: String) -> String {
        var keys = parseKeys(raw)
        if !keys.contains(key) { keys.append(key) }
        guard let data = try? JSONSerialization.data(withJSONObject: keys, options: []),
              let text = String(data: data, encoding: .utf8) else { return "[]" }
        return text
    }

    // MARK: Summary

    /// Totals of a schedule, counting prepayments (part closures) as payments. `originalTenureMonths` is the planned
    /// tenure. `startDate` is an ISO date; only its year and month are used.
    public static func emiSummaryOf(_ schedule: [EMIEntry], originalTenureMonths: Int, startDate: String) -> EmiSummary {
        guard let last = schedule.last else {
            return EmiSummary(
                actualTotalPayment: 0, actualTotalInterest: 0, totalPartClosures: 0, actualEndDate: "", originalEndDate: "",
                monthsSaved: 0, yearsSaved: 0, remainingMonthsSaved: 0, partClosureEntries: []
            )
        }
        var payment = 0.0
        var interest = 0.0
        var prepaid = 0.0
        var entries: [PartClosureSummary] = []
        for e in schedule {
            payment += e.emiAmount
            interest += e.interestPaid
            if let closure = e.partClosure, closure > 0 {
                prepaid += closure
                payment += closure
                entries.append(PartClosureSummary(
                    month: e.month,
                    amount: closure,
                    openingBalance: round2(e.principalAmount - e.principlePaid),
                    closingBalance: e.closingBalance
                ))
            }
        }
        var originalEnd = ""
        if let start = YearMonth(planKey: startDate) {
            originalEnd = start.adding(months: originalTenureMonths).shortKey
        }
        let monthsSaved = max(0, originalTenureMonths - schedule.count)
        return EmiSummary(
            actualTotalPayment: round2(payment),
            actualTotalInterest: round2(interest),
            totalPartClosures: round2(prepaid),
            actualEndDate: last.month,
            originalEndDate: originalEnd,
            monthsSaved: monthsSaved,
            yearsSaved: monthsSaved / 12,
            remainingMonthsSaved: monthsSaved % 12,
            partClosureEntries: entries
        )
    }

    private static func number(_ value: JSONValue?, key: String) -> Double? {
        guard let value = value, case .object(let object) = value, let entry = object[key] else { return nil }
        switch entry {
        case .number(let n): return n
        case .string(let s): return Double(s.trimmingCharacters(in: .whitespaces))
        default: return nil
        }
    }

    /// Sum of the `amount` of every construction transaction (`constructionTransactions` in the backup, passed as
    /// raw JSON). Non-numeric amounts count as 0.
    public static func transactionsTotal(_ transactions: JSONValue?) -> Double {
        guard let value = transactions, case .array(let items) = value else { return 0 }
        var total = 0.0
        for item in items {
            total += number(item, key: "amount") ?? 0
        }
        return total
    }

    /// Everything the merged "Loan summary" card and the chart insight need. `transactionsTotal` is the sum of the
    /// construction transactions' amounts (see `transactionsTotal(_:)`).
    public static func loanSummary(homeLoan: HomeLoan, schedule: [EMIEntry], transactionsTotal txCost: Double) -> LoanSummaryData {
        let projectCost = max(0, number(homeLoan.propertyLoan, key: "totalProjectCost") ?? 0)
        let propertyCost = txCost > 0 ? txCost : projectCost
        var loanAmount = homeLoan.loanPrincipal
        if loanAmount == 0 { loanAmount = homeLoan.loanSanctioned }
        let tenureMonths = homeLoan.loanTenureMonths
        var rawRate = homeLoan.annualInterestRate
        if rawRate == 0 { rawRate = homeLoan.interestRate }
        let rate = monthlyRate(of: rawRate) * 12
        let sum = emiSummaryOf(schedule, originalTenureMonths: tenureMonths, startDate: homeLoan.loanStartDate)
        let calculated = tenureMonths > 0 && loanAmount > 0
            ? EMICalculator.calculateEMI(principal: loanAmount, annualInterestRate: rate, tenureMonths: tenureMonths)
            : 0
        let interestSaved = calculated > 0
            ? max(0, round2(calculated * Double(tenureMonths) - loanAmount - sum.actualTotalInterest))
            : 0
        let emi = homeLoan.emiAmount ?? number(homeLoan.propertyLoan, key: "emiInRupees") ?? schedule.first?.emiAmount ?? 0
        let extra = (number(homeLoan.propertyLoan, key: "extraCostRegistration") ?? 0)
            + (number(homeLoan.propertyLoan, key: "extraCostConstruction") ?? 0)
        return LoanSummaryData(
            propertyCost: propertyCost,
            loanAmount: loanAmount,
            ownMoney: max(0, propertyCost - loanAmount),
            loanShare: propertyCost > 0 ? Visuals.clamp01(loanAmount / propertyCost) : 0,
            rate: rate,
            tenureMonths: tenureMonths,
            actualMonths: schedule.count,
            emi: emi,
            startMonth: schedule.first?.month ?? "",
            endMonth: sum.actualEndDate,
            interestTotal: sum.actualTotalInterest,
            totalPayment: sum.actualTotalPayment,
            prepayTotal: sum.totalPartClosures,
            prepayEntries: sum.partClosureEntries.map { PrepayEntry(month: $0.month, amount: $0.amount) },
            extraCosts: extra,
            monthsSaved: sum.monthsSaved,
            interestSaved: interestSaved
        )
    }

    // MARK: Split chart

    private static func yearLabel(_ month: String) -> String {
        let tokens = month.split(whereSeparator: { $0 == " " || $0 == "\t" || $0 == "\n" })
        return tokens.last.map { String($0) } ?? ""
    }

    /// Where the money went per year (or per month). `principlePaid` in a schedule row never contains that row's
    /// `partClosure`, so the three bands never double count.
    public static func splitSeries(_ schedule: [EMIEntry], granularity: SplitGranularity) -> [SplitPoint] {
        var order: [String] = []
        var principal: [String: Double] = [:]
        var interest: [String: Double] = [:]
        var prepay: [String: Double] = [:]
        for e in schedule {
            let label = granularity == .year ? yearLabel(e.month) : e.month
            if principal[label] == nil { order.append(label) }
            principal[label, default: 0] += e.principlePaid
            interest[label, default: 0] += e.interestPaid
            prepay[label, default: 0] += e.partClosure ?? 0
        }
        return order.map { label -> SplitPoint in
            let p = round2(principal[label] ?? 0)
            let i = round2(interest[label] ?? 0)
            let x = round2(prepay[label] ?? 0)
            return SplitPoint(label: label, principal: p, interest: i, prepay: x, total: round2(p + i + x))
        }
    }

    /// Years when the loan spans at least two calendar years, otherwise months (never a single dot).
    public static func splitGranularity(_ schedule: [EMIEntry]) -> SplitGranularity {
        splitSeries(schedule, granularity: .year).count >= 2 ? .year : .month
    }

    /// Share of the whole outflow that went to principal (incl. prepayments) and to interest, in whole percent.
    public static func splitShares(_ series: [SplitPoint]) -> (principalPct: Int, interestPct: Int) {
        let total = series.reduce(0) { $0 + $1.total }
        if total <= 0 { return (0, 0) }
        let interest = series.reduce(0) { $0 + $1.interest }
        let interestPct = Int(Rounding.jsRound(interest / total * 100))
        return (100 - interestPct, interestPct)
    }

    // MARK: Prepayments (design spec 20.C)

    /// Months and interest to clear `balance` at monthly rate `r` with a fixed `emi`. Never-amortising loans give zeros.
    public static func simulateRemaining(balance: Double, monthlyRate r: Double, emi: Double) -> (months: Int, interest: Double) {
        if !(balance > 0) || !(emi > 0) { return (0, 0) }
        if emi <= balance * r { return (0, 0) }
        var b = balance
        var months = 0
        var interest = 0.0
        while b > 0.005 && months < maxSimMonths {
            let i = b * r
            interest += i
            b = b + i - emi
            months += 1
        }
        return (months, round2(interest))
    }

    /// One row per schedule entry with a prepayment, in schedule order. `annualRate` is a fraction (0.0935) or a
    /// percentage (9.35).
    public static func prepaymentRows(_ schedule: [EMIEntry], now: LocalDate, annualRate: Double) -> [PrepaymentRow] {
        let r = monthlyRate(of: annualRate)
        var rows: [PrepaymentRow] = []
        for (scheduleIndex, e) in schedule.enumerated() {
            guard let closure = e.partClosure, closure > 0 else { continue }
            let balanceBefore = round2(e.principalAmount - e.principlePaid)
            let before = simulateRemaining(balance: balanceBefore, monthlyRate: r, emi: e.emiAmount)
            let after = simulateRemaining(balance: e.closingBalance, monthlyRate: r, emi: e.emiAmount)
            rows.append(PrepaymentRow(
                month: e.month,
                scheduleIndex: scheduleIndex,
                amount: closure,
                balanceBefore: balanceBefore,
                balanceAfter: e.closingBalance,
                status: isReached(e.month, now: now) ? .made : .planned,
                interestSaved: max(0, round2(before.interest - after.interest)),
                monthsSaved: max(0, before.months - after.months)
            ))
        }
        return rows
    }

    public static func prepaymentTotals(_ rows: [PrepaymentRow]) -> PrepaymentTotals {
        func sum(_ status: PrepaymentStatus?) -> Double {
            round2(rows.filter { status == nil || $0.status == status }.reduce(0) { $0 + $1.amount })
        }
        return PrepaymentTotals(count: rows.count, total: sum(nil), made: sum(.made), planned: sum(.planned))
    }

    /// Pins for the split chart: the bucket whose label is the year (last token) or the month key. Rows without a
    /// bucket are skipped.
    public static func prepaymentMarkers(_ rows: [PrepaymentRow], series: [SplitPoint], granularity: SplitGranularity) -> [PrepayMarker] {
        var out: [PrepayMarker] = []
        for row in rows {
            let label = granularity == .year ? yearLabel(row.month) : row.month
            if let index = series.firstIndex(where: { $0.label == label }) {
                out.append(PrepayMarker(month: row.month, amount: row.amount, status: row.status, seriesIndex: index))
            }
        }
        return out
    }

    /// Table rows: every month yields an EMI row, and a month with a prepayment yields a second row right under it.
    public static func scheduleRows(_ schedule: [EMIEntry], now: LocalDate) -> [LoanScheduleRow] {
        var out: [LoanScheduleRow] = []
        for e in schedule {
            let hasPrepay = (e.partClosure ?? 0) > 0
            let afterEmi = round2(e.principalAmount - e.principlePaid)
            out.append(LoanScheduleRow(
                key: e.month,
                kind: .emi,
                entry: e,
                opening: e.principalAmount,
                closing: hasPrepay ? afterEmi : e.closingBalance,
                status: nil
            ))
            if hasPrepay {
                out.append(LoanScheduleRow(
                    key: e.month + "#prepay",
                    kind: .prepay,
                    entry: e,
                    opening: afterEmi,
                    closing: e.closingBalance,
                    status: isReached(e.month, now: now) ? .made : .planned
                ))
            }
        }
        return out
    }

    /// PDF sampling: every `step`-th month, the last one, and every month with a prepayment, expanded like `scheduleRows`.
    public static func scheduleRowsForPdf(_ schedule: [EMIEntry], now: LocalDate, step: Int) -> [LoanScheduleRow] {
        var keep = Set<String>()
        for (i, e) in schedule.enumerated() {
            if step > 0 && i % step == 0 { keep.insert(e.month) }
            if i == schedule.count - 1 { keep.insert(e.month) }
            if (e.partClosure ?? 0) > 0 { keep.insert(e.month) }
        }
        return scheduleRows(schedule, now: now).filter { keep.contains($0.entry.month) }
    }
}
