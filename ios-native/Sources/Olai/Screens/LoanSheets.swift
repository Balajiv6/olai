import SwiftUI
import OlaiCore

// Loans v11 sheets: Prepayments, Past transactions, EMI schedule (with prepayment rows and the "Only
// prepayments" filter) and the loan editor / calculator.

// MARK: - Prepayments

struct PrepaymentsSheet: View {
    let snapshot: LoanSnapshot
    let formatter: CurrencyFormatter
    let upfront: Double
    let onOpenSchedule: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var pdfURL: URL?

    private var totals: PrepaymentTotals { snapshot.prepayTotals }

    private func timeText(_ months: Int) -> String {
        trf("loans.tenureValue", months / 12, months % 12)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Spacing.md) {
                    Text(trf("loans.prepaySub", totals.count, formatter.string(from: totals.total)))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)

                    if snapshot.prepayRows.isEmpty {
                        EmptyStateView(
                            verbatimTitle: tr("loans.prepayEmpty"),
                            verbatimMessage: tr("loans.prepayEmptyDesc"),
                            systemImage: "flag"
                        )
                    } else {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: Spacing.md)], spacing: Spacing.md) {
                            ScreenStat(title: tr("loans.prepayTotal"), value: formatter.string(from: totals.total), systemImage: "flag.fill", tint: Theme.success)
                            if snapshot.summary.interestSaved > 0 {
                                ScreenStat(title: tr("loans.prepaySaved"), value: formatter.string(from: snapshot.summary.interestSaved), systemImage: "percent", tint: Theme.warning)
                            }
                            if snapshot.summary.monthsSaved > 0 {
                                ScreenStat(title: tr("loans.prepayTime"), value: timeText(snapshot.summary.monthsSaved), systemImage: "clock", tint: Theme.brand)
                            }
                        }

                        if upfront > 0 {
                            Text(trf("loans.prepayUpfront", formatter.string(from: upfront)))
                                .font(Typo.caption)
                                .foregroundStyle(Theme.textSecondary)
                        }

                        ForEach(snapshot.prepayRows) { row in
                            rowCard(row)
                        }

                        Text(tr("loans.prepayNote"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)

                        Button(tr("loans.prepayToSchedule")) {
                            dismiss()
                            onOpenSchedule()
                        }
                        .buttonStyle(.secondary)
                    }
                }
                .padding(Spacing.lg)
            }
            .background(AppBackground())
            .navigationTitle(tr("loans.prepayTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                SheetCloseToolbar { dismiss() }
                ToolbarItem(placement: .confirmationAction) {
                    if let pdfURL {
                        ShareLink(item: pdfURL) {
                            Label(tr("loans.downloadPdf"), systemImage: "square.and.arrow.up")
                        }
                    }
                }
            }
            .task { buildPDF() }
        }
    }

    private func rowCard(_ row: PrepaymentRow) -> some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            HStack {
                Text(ScreenDates.monthText(shortKey: row.month))
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
                Spacer(minLength: Spacing.sm)
                Chip(
                    text: row.status == .made ? tr("loans.prepayMade") : tr("loans.prepayPlanned"),
                    systemImage: row.status == .made ? "checkmark.circle.fill" : "clock",
                    tone: row.status == .made ? Theme.success : Theme.warning
                )
            }
            Text(formatter.string(from: row.amount))
                .font(Typo.heroValue)
                .foregroundStyle(Theme.textPrimary)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            Text(trf("loans.prepayBalance", formatter.string(from: row.balanceBefore), formatter.string(from: row.balanceAfter)))
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
            Text(trf("loans.prepayRowSaved", formatter.string(from: row.interestSaved), row.monthsSaved))
                .font(Typo.caption)
                .foregroundStyle(Theme.textMuted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard()
        .accessibilityElement(children: .combine)
    }

    private func buildPDF() {
        let rows: [[String]] = snapshot.prepayRows.map { row in
            [
                ScreenDates.monthText(shortKey: row.month),
                formatter.string(from: row.amount),
                row.status == .made ? tr("loans.prepayMade") : tr("loans.prepayPlanned"),
                formatter.string(from: row.balanceBefore),
                formatter.string(from: row.balanceAfter),
                formatter.string(from: row.interestSaved),
                "\(row.monthsSaved)",
            ]
        }
        pdfURL = SimplePDF.table(
            title: tr("loans.prepayTitle"),
            subtitle: trf("loans.prepaySub", totals.count, formatter.string(from: totals.total)),
            headers: [
                tr("loans.prepayColDate"), tr("loans.prepayColAmount"), tr("loans.prepayColStatus"),
                tr("loans.prepayColBefore"), tr("loans.prepayColAfter"), tr("loans.prepayColInterest"), tr("loans.prepayColMonths"),
            ],
            rows: rows,
            fileName: "Loan_Prepayments.pdf"
        )
    }
}

// MARK: - Past transactions

struct PastTransactionsSheet: View {
    let transactions: [PastTransaction]
    let formatter: CurrencyFormatter
    let onViewPrepayments: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var mode: PastTxMode = .year
    @State private var pdfURL: URL?

    private var groups: [PastTxGroup] {
        PastTransactions.group(transactions, mode: mode, noDateLabel: tr("loans.noDate"), noTypeLabel: tr("loans.noType"))
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker(tr("loans.pastTitle"), selection: $mode) {
                    Text(tr("loans.byYear")).tag(PastTxMode.year)
                    Text(tr("loans.byType")).tag(PastTxMode.type)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, Spacing.lg)
                .padding(.vertical, Spacing.sm)

                if transactions.isEmpty {
                    ScrollView {
                        EmptyStateView(
                            verbatimTitle: tr("loans.pastTitle"),
                            verbatimMessage: tr("loans.pastEmpty"),
                            systemImage: "clock.arrow.circlepath"
                        )
                        .padding(Spacing.lg)
                    }
                } else {
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: Spacing.md, pinnedViews: [.sectionHeaders]) {
                            ForEach(groups) { group in
                                Section {
                                    VStack(spacing: 0) {
                                        ForEach(group.items) { tx in
                                            row(tx)
                                            if tx.id != group.items.last?.id { Divider() }
                                        }
                                    }
                                    .glassCard(padding: Spacing.md)
                                } header: {
                                    groupHeader(group)
                                }
                            }
                            Text(tr("loans.pastNote"))
                                .font(Typo.caption)
                                .foregroundStyle(Theme.textMuted)
                            Button(tr("loans.viewPrepay")) {
                                onViewPrepayments()
                            }
                            .font(Typo.caption.weight(.semibold))
                            .frame(minHeight: 44)
                        }
                        .padding(.horizontal, Spacing.lg)
                        .padding(.bottom, Spacing.lg)
                    }

                    HStack {
                        Text(tr("loans.grandTotal"))
                            .font(Typo.headline)
                        Spacer()
                        Text(formatter.string(from: PastTransactions.total(transactions)))
                            .font(Typo.headline)
                            .monospacedDigit()
                    }
                    .foregroundStyle(Theme.textPrimary)
                    .padding(.horizontal, Spacing.lg)
                    .padding(.vertical, Spacing.md)
                    .background(.ultraThinMaterial)
                }
            }
            .background(AppBackground())
            .navigationTitle(tr("loans.pastTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                SheetCloseToolbar { dismiss() }
                ToolbarItem(placement: .confirmationAction) {
                    if let pdfURL {
                        ShareLink(item: pdfURL) {
                            Label(tr("loans.downloadPdf"), systemImage: "square.and.arrow.up")
                        }
                    }
                }
            }
            .task(id: mode) { buildPDF() }
        }
    }

    private func groupHeader(_ group: PastTxGroup) -> some View {
        HStack {
            Text(group.label)
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: Spacing.sm)
            Text("\(group.count) / \(formatter.string(from: group.total))")
                .font(Typo.caption)
                .monospacedDigit()
                .foregroundStyle(Theme.textSecondary)
        }
        .padding(.vertical, Spacing.sm)
        .padding(.horizontal, Spacing.xs)
        .background(.ultraThinMaterial)
    }

    private func row(_ tx: PastTransaction) -> some View {
        HStack(alignment: .center, spacing: Spacing.md) {
            VStack(alignment: .leading, spacing: 2) {
                Text(tx.type.isEmpty ? tr("loans.noType") : tx.type)
                    .font(Typo.body)
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(2)
                Text(tx.isoDay.map { ScreenDates.dayText($0) } ?? tr("loans.noDate"))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                if !tx.status.isEmpty {
                    Chip(text: tx.status, systemImage: nil, tone: Theme.brand)
                }
            }
            Spacer(minLength: Spacing.sm)
            Text(formatter.string(from: tx.amount))
                .font(Typo.headline)
                .monospacedDigit()
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
        .frame(minHeight: 56)
        .accessibilityElement(children: .combine)
    }

    private func buildPDF() {
        var rows: [[String]] = []
        for group in groups {
            for tx in group.items {
                rows.append([
                    tx.isoDay.map { ScreenDates.dayText($0) } ?? tr("loans.noDate"),
                    tx.type,
                    tx.status,
                    formatter.string(from: tx.amount),
                ])
            }
            rows.append([group.label, "", "\(group.count)", formatter.string(from: group.total)])
        }
        pdfURL = SimplePDF.table(
            title: tr("loans.pastTitle"),
            subtitle: trf("loans.pastSub", transactions.count, formatter.string(from: PastTransactions.total(transactions))),
            headers: [tr("loans.colDate"), tr("loans.colType"), tr("loans.prepayColStatus"), tr("loans.prepayColAmount")],
            rows: rows,
            fileName: "Loan_Transactions.pdf"
        )
    }
}

// MARK: - EMI schedule

struct LoanScheduleSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let formatter: CurrencyFormatter

    @State private var onlyPrepayments: Bool
    @State private var editMonth: String?
    @State private var editText = ""
    @State private var showEdit = false
    @State private var pdfURL: URL?

    init(formatter: CurrencyFormatter, onlyPrepayments: Bool) {
        self.formatter = formatter
        _onlyPrepayments = State(initialValue: onlyPrepayments)
    }

    private var rows: [LoanScheduleRow] {
        let all = Loans.scheduleRows(store.data.emiSchedule, now: ScreenDates.today())
        return onlyPrepayments ? all.filter { $0.kind == .prepay } : all
    }

    private var prepayCount: Int {
        store.data.emiSchedule.filter { ($0.partClosure ?? 0) > 0 }.count
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                HStack(spacing: Spacing.md) {
                    if prepayCount > 0 {
                        Chip(text: trf("loans.prepayCountChip", prepayCount), systemImage: "flag.fill", tone: Theme.success)
                        Toggle(tr("loans.schedOnly"), isOn: $onlyPrepayments)
                            .font(Typo.caption)
                    } else {
                        Text(tr("loans.autoCalc"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }
                .padding(.horizontal, Spacing.lg)
                .padding(.vertical, Spacing.sm)

                ScrollView {
                    LazyVStack(spacing: 0) {
                        ForEach(rows) { row in
                            scheduleRow(row)
                            Divider()
                        }
                    }
                    .padding(.horizontal, Spacing.lg)
                    .padding(.bottom, Spacing.xl)
                }
            }
            .background(AppBackground())
            .navigationTitle(tr("loans.scheduleTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                SheetCloseToolbar { dismiss() }
                ToolbarItem(placement: .confirmationAction) {
                    if let pdfURL {
                        ShareLink(item: pdfURL) {
                            Label(tr("loans.downloadPdf"), systemImage: "square.and.arrow.up")
                        }
                    }
                }
            }
            .alert(tr("loans.prepayEditTitle"), isPresented: $showEdit) {
                TextField(tr("loans.amount"), text: $editText)
                    .keyboardType(.decimalPad)
                Button(tr("common.save")) { applyEdit() }
                Button(tr("common.cancel"), role: .cancel) {}
            } message: {
                Text(tr("loans.prepayEditHint"))
            }
            .task { buildPDF() }
        }
    }

    @ViewBuilder
    private func scheduleRow(_ row: LoanScheduleRow) -> some View {
        if row.kind == .prepay {
            HStack(spacing: Spacing.md) {
                Image(systemName: row.status == .planned ? "flag" : "flag.fill")
                    .foregroundStyle(Theme.success)
                    .frame(width: 44, height: 44)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.status == .planned ? tr("loans.schedPlannedTag") : tr("loans.schedPrepayTag"))
                        .font(Typo.headline)
                        .foregroundStyle(Theme.textPrimary)
                    Text(ScreenDates.monthText(shortKey: row.entry.month))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
                Spacer(minLength: Spacing.sm)
                VStack(alignment: .trailing, spacing: 2) {
                    Button {
                        startEdit(month: row.entry.month, current: row.entry.partClosure)
                    } label: {
                        Text(formatter.string(from: row.entry.partClosure ?? 0))
                            .font(Typo.headline)
                            .monospacedDigit()
                            .frame(minHeight: 44)
                    }
                    .accessibilityLabel(Text(trf("loans.schedPrepayAria", ScreenDates.monthText(shortKey: row.entry.month), formatter.string(from: row.entry.partClosure ?? 0))))
                    Text(trf("loans.balanceLine", formatter.string(from: row.closing)))
                        .font(.caption2)
                        .foregroundStyle(Theme.textSecondary)
                }
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            }
            .padding(.vertical, Spacing.xs)
            .background(Theme.success.opacity(0.10))
        } else {
            HStack(spacing: Spacing.md) {
                Button {
                    Haptics.tap()
                    store.setLoanPaid(month: row.entry.month, paid: !row.entry.paid)
                } label: {
                    Image(systemName: row.entry.paid ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(row.entry.paid ? Theme.success : Theme.textMuted)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(row.entry.paid ? tr("loans.paid") : tr("loans.notPaid")))
                .accessibilityHint(Text(tr("loans.doubleTapChange")))

                VStack(alignment: .leading, spacing: 2) {
                    Text(ScreenDates.monthText(shortKey: row.entry.month))
                        .font(Typo.headline)
                        .foregroundStyle(Theme.textPrimary)
                    Text(trf("loans.interestPrincipal", formatter.string(from: row.entry.interestPaid), formatter.string(from: row.entry.principlePaid)))
                        .font(.caption2)
                        .foregroundStyle(Theme.textSecondary)
                        .lineLimit(2)
                    Button {
                        startEdit(month: row.entry.month, current: row.entry.partClosure)
                    } label: {
                        Label(tr("loans.addPrepayment"), systemImage: "flag")
                            .font(.caption2.weight(.semibold))
                            .frame(minHeight: 32)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(Theme.accentText)
                }

                Spacer(minLength: Spacing.sm)

                VStack(alignment: .trailing, spacing: 2) {
                    Text(formatter.string(from: row.entry.emiAmount))
                        .font(Typo.headline)
                        .monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                    Text(trf("loans.balanceLine", formatter.string(from: row.closing)))
                        .font(.caption2)
                        .foregroundStyle(Theme.textSecondary)
                }
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            }
        }
    }

    private func startEdit(month: String, current: Double?) {
        editMonth = month
        if let current, current > 0 {
            editText = String(format: "%.2f", current)
        } else {
            editText = ""
        }
        showEdit = true
    }

    private func applyEdit() {
        guard let month = editMonth else { return }
        let cleaned = editText.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)
        let value: Double? = cleaned.isEmpty ? nil : Double(cleaned)
        if !cleaned.isEmpty && value == nil { return }
        if store.setPrepayment(month: month, amount: value) {
            Haptics.success()
            buildPDF()
        }
    }

    private func buildPDF() {
        let pdfRows = Loans.scheduleRowsForPdf(store.data.emiSchedule, now: ScreenDates.today(), step: 6)
        let cells: [[String]] = pdfRows.map { row in
            let prepay = row.kind == .prepay
            return [
                prepay ? tr("loans.schedPrepayTag") : ScreenDates.monthText(shortKey: row.entry.month),
                prepay ? "-" : formatter.string(from: row.entry.emiAmount),
                prepay ? "-" : formatter.string(from: row.entry.interestPaid),
                prepay ? "-" : formatter.string(from: row.entry.principlePaid),
                prepay ? formatter.string(from: row.entry.partClosure ?? 0) : "-",
                formatter.string(from: row.closing),
                prepay ? "" : (row.entry.paid ? tr("loans.paid") : ""),
            ]
        }
        pdfURL = SimplePDF.table(
            title: tr("loans.scheduleTitle"),
            subtitle: nil,
            headers: [
                tr("loans.colMonth"), tr("loans.colEmi"), tr("loans.interest"), tr("loans.principal"),
                tr("loans.prepayment"), tr("loans.colBalance"), tr("loans.paid"),
            ],
            rows: cells,
            fileName: "Loan_Schedule.pdf"
        )
    }
}

// MARK: - Loan editor / calculator

struct LoanEditSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var principal: Double?
    @State private var ratePercent: Double?
    @State private var tenureMonths: Int?
    @State private var startDate = Date()
    @State private var prepayment: Double?
    @State private var regionName: String?
    @State private var forceClosed = false
    @State private var closedDate = Date()
    @State private var didLoad = false
    @State private var confirmReplace = false

    private var parameters: EMIParameters? {
        guard let principal, principal > 0,
              let ratePercent, ratePercent >= 0,
              let tenureMonths, tenureMonths > 0 else { return nil }
        return EMIParameters(
            principal: principal,
            annualInterestRate: ratePercent / 100,
            tenureMonths: tenureMonths,
            // Only the year and month of the first instalment matter.
            startDate: YearMonth(date: startDate).planKey + "-01",
            prepaymentAmount: prepayment ?? 0
        )
    }

    private var formatter: CurrencyFormatter {
        var code = store.settings.resolvedBaseCurrency
        if let regionName, store.settings.regions.count > 1,
           store.settings.regions[0].name != regionName,
           let secondary = store.settings.resolvedSecondaryCurrency {
            code = secondary
        }
        return CurrencyFormatter(currencyCode: code)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: Spacing.lg) {
                    VStack(alignment: .leading, spacing: Spacing.md) {
                        ScreenSectionTitle(tr("loans.loanDetails"))
                        FieldBox(title: tr("loans.loanName")) {
                            TextField(tr("loans.defaultName"), text: $name)
                        }
                        FieldBox(title: tr("loans.loanAmount")) {
                            TextField("0", value: $principal, format: .number)
                                .keyboardType(.decimalPad)
                        }
                        FieldBox(title: tr("loans.ratePerYear")) {
                            TextField("0", value: $ratePercent, format: .number)
                                .keyboardType(.decimalPad)
                        }
                        FieldBox(title: tr("loans.tenureMonths")) {
                            TextField("0", value: $tenureMonths, format: .number)
                                .keyboardType(.numberPad)
                        }
                        FieldBox(title: tr("loans.alreadyPrepaid")) {
                            TextField("0", value: $prepayment, format: .number)
                                .keyboardType(.decimalPad)
                        }
                        DatePicker(tr("loans.firstInstalment"), selection: $startDate, displayedComponents: .date)
                            .font(Typo.body)
                        if store.settings.regions.count > 1 {
                            Picker(tr("loans.loanIn"), selection: $regionName) {
                                Text(tr("loans.notSet")).tag(String?.none)
                                ForEach(store.settings.regions, id: \.id) { region in
                                    Text(region.name).tag(Optional(region.name))
                                }
                            }
                        }
                    }
                    .glassCard()

                    VStack(alignment: .leading, spacing: Spacing.md) {
                        Toggle(tr("loans.forceClosed"), isOn: $forceClosed)
                            .font(Typo.body)
                        if forceClosed {
                            DatePicker(tr("loans.closedMonth"), selection: $closedDate, displayedComponents: .date)
                                .font(Typo.body)
                        }
                        Text(tr("loans.forceClosedHint"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                    }
                    .glassCard()

                    preview
                }
                .padding(Spacing.lg)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(AppBackground())
            .navigationTitle(tr("loans.editTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.cancel")) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.save")) { saveTapped() }
                        .disabled(parameters == nil)
                }
            }
            .confirmationDialog(tr("loans.replaceTitle"), isPresented: $confirmReplace, titleVisibility: .visible) {
                Button(tr("loans.replace"), role: .destructive) { performSave() }
            } message: {
                Text(tr("loans.replaceMessage"))
            }
            .task { loadOnce() }
        }
    }

    @ViewBuilder
    private var preview: some View {
        if let parameters {
            let schedule = EMICalculator.generateSchedule(parameters)
            let financed = parameters.principal - parameters.prepaymentAmount
            let emi = EMICalculator.calculateEMI(
                principal: financed,
                annualInterestRate: parameters.annualInterestRate,
                tenureMonths: parameters.tenureMonths
            )
            let interest = schedule.last?.interestPaidSoFar ?? 0
            VStack(spacing: Spacing.md) {
                ScreenStat(title: tr("loans.monthlyEmi"), value: formatter.withFractionDigits(2).string(from: emi), systemImage: "calendar", tint: Theme.brand)
                HStack(spacing: Spacing.md) {
                    ScreenStat(title: tr("loans.totalInterest"), value: formatter.string(from: interest), systemImage: "percent", tint: Theme.warning)
                    ScreenStat(title: tr("loans.totalPayable"), value: formatter.string(from: financed + interest), systemImage: "sum", tint: Theme.brand)
                }
            }
        } else {
            EmptyStateView(
                verbatimTitle: tr("loans.enterDetails"),
                verbatimMessage: tr("loans.enterDetailsDesc"),
                systemImage: "function"
            )
        }
    }

    private func loadOnce() {
        guard !didLoad else { return }
        didLoad = true
        let loan = store.data.homeLoan
        name = loan.loanName ?? ""
        if loan.loanPrincipal > 0 { principal = loan.loanPrincipal }
        if loan.annualInterestRate > 0 {
            ratePercent = EMICalculator.displayPercent(forStoredRate: loan.annualInterestRate)
        }
        if loan.loanTenureMonths > 0 { tenureMonths = loan.loanTenureMonths }
        if loan.prepaymentAmount > 0 { prepayment = loan.prepaymentAmount }
        if let start = YearMonth(isoDate: loan.loanStartDate),
           let date = Calendar.current.date(from: DateComponents(year: start.year, month: start.month, day: 1, hour: 12)) {
            startDate = date
        }
        regionName = loan.loanRegion
        if let closed = Loans.parseClosedOn(loan.closedOn),
           let date = Calendar.current.date(from: DateComponents(year: closed.year, month: closed.month, day: 1, hour: 12)) {
            forceClosed = true
            closedDate = date
        }
    }

    private func saveTapped() {
        // Name, region and closed-on never touch the schedule. Ask only when a recalculation would rebuild
        // a schedule that already has paid instalments or prepayments on it.
        let schedule = store.data.emiSchedule
        let hasRecordedData = schedule.contains(where: { $0.paid || ($0.partClosure ?? 0) != 0 })
        if let parameters, hasRecordedData, store.loanScheduleWouldChange(parameters: parameters) {
            confirmReplace = true
        } else {
            performSave()
        }
    }

    private func performSave() {
        guard let parameters else { return }
        store.saveLoan(parameters: parameters, regionName: regionName)
        store.setLoanName(name)
        store.setLoanClosedOn(forceClosed ? YearMonth(date: closedDate) : nil)
        Haptics.success()
        dismiss()
    }
}
