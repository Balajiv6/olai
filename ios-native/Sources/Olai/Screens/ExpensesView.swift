import SwiftUI
import OlaiCore

/// Expenses v9: header with month pill, 12-month strip, merged hero + income, budget line, grouped category list.
@MainActor
struct ExpensesView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router

    @State private var sheet: ExpenseSheet?
    @State private var region: RegionFilter = .all
    @State private var attentionOnly = false
    @State private var incomeOpen = false
    /// Group to open, copied from the router once and then cleared there so it does not stick.
    @State private var focusGroupId: String?

    enum ExpenseSheet: Identifiable {
        case add
        case edit(String)
        case income
        case budgets
        case organise
        case groups

        var id: String {
            switch self {
            case .add: return "add"
            case .edit(let name): return "edit-\(name)"
            case .income: return "income"
            case .budgets: return "budgets"
            case .organise: return "organise"
            case .groups: return "groups"
            }
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: Spacing.md) {
                header
                monthPill
                MonthStrip(
                    points: store.monthSeries,
                    income: store.totalIncome,
                    selected: store.selectedMonth,
                    formatAmount: { store.currency.string(from: $0) },
                    onSelect: { store.selectMonth($0) }
                )
                ExpensesHero(
                    month: store.selectedMonth,
                    summary: store.selectedRowsSummary,
                    incomes: store.data.income,
                    currency: store.currency,
                    incomeOpen: $incomeOpen,
                    onEditIncome: { sheet = .income }
                )
                budgetLine
                ExpenseGroupList(
                    region: $region,
                    attentionOnly: $attentionOnly,
                    focusGroupId: focusGroupId,
                    onEdit: { sheet = .edit($0) },
                    onAdd: { sheet = .add },
                    onOrganise: { sheet = .organise }
                )
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.xxl)
        }
        .background(AppBackground())
        .glassTabBar()
        .overlay(alignment: .bottom) {
            if store.organiseUndo != nil {
                undoBanner
            }
        }
        .task(id: store.organiseUndo) {
            // The undo offer lasts 6 seconds.
            guard store.organiseUndo != nil else { return }
            try? await Task.sleep(for: .seconds(6))
            if !Task.isCancelled { store.organiseUndo = nil }
        }
        .onAppear { consumeRouter() }
        .onChange(of: router.pendingAddExpense) { _, _ in consumeRouter() }
        .onChange(of: router.expenseGroupFocus) { _, _ in consumeRouter() }
        .onDisappear { focusGroupId = nil }
        .sheet(item: $sheet) { item in
            switch item {
            case .add:
                ExpenseEditSheet(originalName: nil)
            case .edit(let name):
                ExpenseEditSheet(originalName: name)
            case .income:
                IncomeEditorSheet(incomes: store.data.income).ppSheet(detents: [.large])
            case .budgets:
                BudgetLimitsSheet(limits: store.data.budgetLimits).ppSheet(detents: [.large])
            case .organise:
                OrganiseSheet()
            case .groups:
                ExpenseGroupEditorView()
            }
        }
    }

    private func consumeRouter() {
        if let focus = router.expenseGroupFocus {
            focusGroupId = focus
            router.expenseGroupFocus = nil
        }
        if router.pendingAddExpense {
            router.pendingAddExpense = false
            sheet = .add
        }
    }

    // MARK: Header

    private var header: some View {
        GlassHeader(title: "Expenses") {
            HStack(spacing: Spacing.sm) {
                HeaderIconButton(systemImage: "banknote", label: "Add income") { sheet = .income }
                HeaderIconButton(systemImage: "plus", label: "Add expense", prominent: true) { sheet = .add }
                Menu {
                    Button { sheet = .budgets } label: { Label("Budget limits", systemImage: "chart.bar.fill") }
                    Button { sheet = .groups } label: { Label("Expense groups", systemImage: "square.grid.2x2.fill") }
                    Button { sheet = .organise } label: { Label("Organise expenses", systemImage: "wand.and.stars") }
                } label: {
                    Image(systemName: "ellipsis")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Theme.accentText)
                        .frame(width: 44, height: 44)
                        .background(Circle().fill(.ultraThinMaterial))
                        .overlay(Circle().strokeBorder(Theme.line, lineWidth: 1))
                }
                .accessibilityLabel(Text("More"))
            }
        }
    }

    private var monthPill: some View {
        let isLatest = store.selectedMonth >= store.latestSelectableMonth
        return HStack(spacing: Spacing.xs) {
            Button {
                Haptics.tap()
                store.stepMonth(by: -1)
            } label: {
                Image(systemName: "chevron.left").frame(width: 44, height: 44)
            }
            .accessibilityLabel(Text("Previous month"))

            Menu {
                ForEach(store.stripMonths.reversed(), id: \.id) { month in
                    Button(MonthFormat.long(month)) { store.selectMonth(month) }
                }
            } label: {
                Text(MonthFormat.long(store.selectedMonth))
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
                    .frame(minWidth: 140, minHeight: 44)
            }
            .accessibilityHint(Text("Choose a month"))

            Button {
                Haptics.tap()
                store.stepMonth(by: 1)
            } label: {
                Image(systemName: "chevron.right").frame(width: 44, height: 44)
            }
            .disabled(isLatest)
            .accessibilityLabel(Text("Next month"))

            if store.selectedMonth != store.currentMonth {
                Button("This month") {
                    Haptics.tap()
                    store.selectMonth(store.currentMonth)
                }
                .font(Typo.caption.weight(.semibold))
                .frame(minHeight: 44)
            }
        }
        .buttonStyle(.borderless)
        .padding(.horizontal, Spacing.sm)
        .background(Capsule().fill(Theme.brand.opacity(0.12)))
        .overlay(Capsule().strokeBorder(Theme.brand.opacity(0.3), lineWidth: 1))
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Budget line

    @ViewBuilder
    private var budgetLine: some View {
        let summaries = store.budgetSummaries
        if !summaries.isEmpty {
            let totals = Budgets.totals(for: summaries)
            let over = totals.remainingAmount < 0
            VStack(alignment: .leading, spacing: Spacing.xs) {
                Label("Budget limits", systemImage: "chart.bar.fill")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                HStack(spacing: Spacing.sm) {
                    StatChip(label: L10n.tr("Tracked"), value: store.currency.string(from: totals.totalBudget), systemImage: "target")
                    StatChip(label: L10n.tr("Spent"), value: store.currency.string(from: totals.totalActual), systemImage: "creditcard.fill", tint: Theme.warning)
                    StatChip(
                        label: over ? L10n.tr("Over budget") : L10n.tr("Remaining"),
                        value: store.currency.string(from: abs(totals.remainingAmount)),
                        systemImage: over ? "exclamationmark.triangle.fill" : "checkmark.circle.fill",
                        tint: over ? Theme.danger : Theme.success
                    )
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: Undo

    private var undoBanner: some View {
        HStack(spacing: Spacing.md) {
            Image(systemName: "checkmark.circle.fill")
                .foregroundStyle(Theme.success)
                .accessibilityHidden(true)
            Text("Groups applied")
                .font(Typo.body.weight(.semibold))
                .foregroundStyle(Theme.textPrimary)
            Spacer(minLength: Spacing.sm)
            Button("Undo") {
                Haptics.tap()
                store.undoOrganise()
            }
            .font(Typo.body.weight(.bold))
            .frame(minWidth: 44, minHeight: 44)
        }
        .padding(.horizontal, Spacing.lg)
        .background(.regularMaterial, in: Capsule())
        .overlay(Capsule().strokeBorder(Theme.line, lineWidth: 1))
        .padding(.horizontal, Spacing.lg)
        .padding(.bottom, Spacing.lg)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}
