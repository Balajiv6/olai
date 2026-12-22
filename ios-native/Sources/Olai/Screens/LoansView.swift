import SwiftUI
import OlaiCore

/// Loans v11 (design spec 17 and 20.B): the home pays the bank (home left, bank right), "How each payment
/// changed" with prepayment pins, "Property and loan" facts, and sheets for prepayments, past transactions, the
/// EMI schedule and the loan editor. All maths comes from `OlaiCore.Loans`.
@MainActor
struct LoansView: View {
    @Environment(AppStore.self) private var store

    private enum Sheet: String, Identifiable {
        case edit
        case schedule
        case prepayments
        case past

        var id: String { rawValue }
    }

    @State private var sheet: Sheet?
    @State private var scheduleOnlyPrepayments = false

    private static let celebratedKey = "olai.loan.celebrated"

    private var snapshot: LoanSnapshot? {
        LoanSnapshot(data: store.data, now: ScreenDates.today())
    }

    var body: some View {
        ScrollView {
            VStack(spacing: Spacing.lg) {
                header
                if let snapshot {
                    loanContent(snapshot)
                } else {
                    emptyContent
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.xxl)
        }
        .background(AppBackground())
        .sheet(item: $sheet) { which in
            sheetContent(which)
        }
        .glassTabBar()
    }

    // MARK: Content

    @ViewBuilder
    private var emptyContent: some View {
        EmptyStateView(
            verbatimTitle: tr("loans.emptyTitle"),
            verbatimMessage: tr("loans.emptyDesc"),
            systemImage: "building.columns"
        )
        Button(tr("loans.setupLoan")) { sheet = .edit }
            .buttonStyle(.primary)
    }

    @ViewBuilder
    private func loanContent(_ snapshot: LoanSnapshot) -> some View {
        let formatter = store.loanFormatter

        statusPill(snapshot)

        LoanHeroCard(
            snapshot: snapshot,
            formatter: formatter,
            celebrate: shouldCelebrate,
            onCelebrated: markCelebrated
        )

        LoanSplitChartCard(
            snapshot: snapshot,
            formatter: formatter,
            onViewPrepayments: { sheet = .prepayments }
        )

        LoanSummaryCard(
            snapshot: snapshot,
            formatter: formatter,
            onEdit: { sheet = .edit },
            onViewPrepayments: { sheet = .prepayments }
        )
    }

    private func statusPill(_ snapshot: LoanSnapshot) -> some View {
        let text: String
        if snapshot.isClosed {
            text = trf("loans.pillClosed", snapshot.name, ScreenDates.monthText(shortKey: snapshot.closedMonth))
        } else {
            text = trf("loans.pillActive", snapshot.name, snapshot.monthsPaid, snapshot.schedule.count)
        }
        return HStack {
            Chip(
                text: text,
                systemImage: snapshot.isClosed ? "checkmark.circle.fill" : "clock",
                tone: snapshot.isClosed ? Theme.success : Theme.brand
            )
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.updatesFrequently)
    }

    // MARK: Header

    /// Title and actions live in the page (the shell already provides the only navigation bar).
    private var header: some View {
        GlassHeader(verbatimTitle: tr("loans.title")) {
            HStack(spacing: Spacing.sm) {
                if store.hasLoan {
                    HeaderIconButton(systemImage: "clock.arrow.circlepath", verbatimLabel: tr("loans.pastTx")) {
                        sheet = .past
                    }
                    HeaderIconButton(systemImage: "tablecells", verbatimLabel: tr("loans.viewSchedule")) {
                        scheduleOnlyPrepayments = false
                        sheet = .schedule
                    }
                    Menu {
                        Button {
                            sheet = .prepayments
                        } label: {
                            Label(tr("loans.prepayTitle"), systemImage: "flag")
                        }
                        Button {
                            sheet = .edit
                        } label: {
                            Label(tr("loans.editLoan"), systemImage: "pencil")
                        }
                    } label: {
                        HeaderIconLabel(systemImage: "ellipsis")
                    }
                    .accessibilityLabel(Text(verbatim: tr("loans.more")))
                } else {
                    HeaderIconButton(systemImage: "plus", verbatimLabel: tr("loans.setupLoan"), prominent: true) {
                        sheet = .edit
                    }
                }
            }
        }
    }

    // MARK: Sheets

    @ViewBuilder
    private func sheetContent(_ which: Sheet) -> some View {
        let formatter = store.loanFormatter
        switch which {
        case .edit:
            LoanEditSheet()
                .ppSheet(detents: [.large])
        case .schedule:
            LoanScheduleSheet(formatter: formatter, onlyPrepayments: scheduleOnlyPrepayments)
                .ppSheet(detents: [.large])
        case .prepayments:
            if let snapshot {
                PrepaymentsSheet(
                    snapshot: snapshot,
                    formatter: formatter,
                    upfront: store.data.homeLoan.prepaymentAmount,
                    onOpenSchedule: {
                        scheduleOnlyPrepayments = true
                        reopen(.schedule)
                    }
                )
                .ppSheet(detents: [.large])
            }
        case .past:
            PastTransactionsSheet(
                transactions: PastTransactions.parse(store.data.extras["constructionTransactions"]),
                formatter: formatter,
                onViewPrepayments: { reopen(.prepayments) }
            )
            .ppSheet(detents: [.large])
        }
    }

    /// Closes the open sheet and presents another one once the first has gone.
    private func reopen(_ next: Sheet) {
        sheet = nil
        Task {
            try? await Task.sleep(nanoseconds: 450_000_000)
            sheet = next
        }
    }

    // MARK: Celebration (once per loan, device-local like the web flag)

    private var shouldCelebrate: Bool {
        let key = Loans.celebrationKey(store.data.homeLoan)
        let raw = UserDefaults.standard.string(forKey: Self.celebratedKey)
        return !Loans.hasCelebrated(raw, key: key)
    }

    private func markCelebrated() {
        let key = Loans.celebrationKey(store.data.homeLoan)
        let raw = UserDefaults.standard.string(forKey: Self.celebratedKey)
        UserDefaults.standard.set(Loans.markCelebrated(raw, key: key), forKey: Self.celebratedKey)
    }
}
