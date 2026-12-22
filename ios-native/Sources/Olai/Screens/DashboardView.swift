import SwiftUI
import OlaiCore

/// Dashboard v7: "what do I act on today?" Attention rows first (only when something applies), then four
/// daily-track tiles: Steps, To-Do, Budget, Goals. Budget and Goals move to the front when off track.
@MainActor
struct DashboardView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router

    private enum TileKind: Hashable {
        case steps, todo, budget, goals
    }

    private let columns = [GridItem(.flexible(), spacing: Spacing.md), GridItem(.flexible(), spacing: Spacing.md)]

    var body: some View {
        let model = DashboardModel.build(
            data: store.data,
            today: store.today,
            month: store.currentMonth,
            groupName: { store.groupName($0) },
            todos: store.todos,
            walkSessions: store.walkSessions,
            fitnessLog: store.fitnessLog
        )

        ScrollView {
            VStack(spacing: Spacing.lg) {
                if let message = store.errorMessage {
                    Label(message, systemImage: "exclamationmark.triangle.fill")
                        .font(Typo.caption)
                        .foregroundStyle(Theme.warning)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .glassCard(padding: Spacing.md)
                }

                header

                if model.hasAttention {
                    SectionLabel("Needs attention")
                    VStack(spacing: Spacing.sm) {
                        ForEach(model.attention) { item in
                            AttentionRow(item: item) { open(item) }
                        }
                    }
                } else {
                    AllClearRow()
                }

                SectionLabel("Today")
                LazyVGrid(columns: columns, spacing: Spacing.md) {
                    ForEach(order(model), id: \.self) { kind in
                        tile(kind, model: model)
                    }
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.xxl)
        }
        .background(AppBackground())
        .glassTabBar()
    }

    // MARK: Header

    private var header: some View {
        let title: LocalizedStringKey
        if let name = store.settings.greetingName {
            title = LocalizedStringKey(L10n.fmt("Hello, %@", name))
        } else {
            title = "Dashboard"
        }
        return GlassHeader(
            title: title,
            subtitle: store.now.formatted(date: .complete, time: .omitted)
        ) {
            HeaderIconButton(systemImage: "plus", label: "Quick add", prominent: true) {
                router.showQuickAdd = true
            }
        }
    }

    // MARK: Tiles

    private func order(_ model: DashboardModel) -> [TileKind] {
        var kinds: [TileKind] = [.steps, .todo, .budget, .goals]
        // Off-track tiles promote themselves to the front (budget first), the rest keep their order.
        var promoted: [TileKind] = []
        if model.isBudgetOver { promoted.append(.budget) }
        if model.goalsNeedAttention { promoted.append(.goals) }
        kinds.removeAll { promoted.contains($0) }
        return promoted + kinds
    }

    @ViewBuilder
    private func tile(_ kind: TileKind, model: DashboardModel) -> some View {
        switch kind {
        case .steps:
            StepsTile(model: model) { router.open(.fitness) }
        case .todo:
            TodoTile(items: model.inAction) { router.open(.planner) }
        case .budget:
            BudgetTile(model: model) {
                router.openFinance(.expenses)
            } onChip: { chip in
                if chip.kind == .group {
                    router.expenseGroupFocus = String(chip.key.dropFirst("group:".count))
                }
                router.openFinance(.expenses)
            }
        case .goals:
            GoalsTile(model: model, store: store) { router.openFinance(.savings) }
        }
    }

    private func open(_ item: AttentionItem) {
        switch item.target {
        case .loans:
            router.openFinance(.loans)
        case .plannerAppointments:
            router.open(.planner)
        }
    }
}

// MARK: - Attention

private struct AttentionRow: View {
    let item: AttentionItem
    let action: () -> Void

    private var tone: Color { item.tone == .bad ? Theme.danger : Theme.warning }

    private var icon: String {
        switch item.kind {
        case .emiOverdue, .emiSoon: return "building.columns.fill"
        case .todoOverdue: return "calendar.badge.exclamationmark"
        }
    }

    private var toneWord: String {
        item.tone == .bad ? L10n.tr("Overdue") : L10n.tr("Due soon")
    }

    private var message: String {
        let days = item.params["days"] ?? 0
        let count = item.params["count"] ?? 0
        switch item.kind {
        case .emiOverdue: return L10n.fmt("EMI overdue by %d days", days)
        case .todoOverdue: return L10n.fmt("%d overdue appointments", count)
        case .emiSoon:
            return days == 0 ? L10n.tr("EMI is due today") : L10n.fmt("EMI due in %d days", days)
        }
    }

    var body: some View {
        Button {
            action()
        } label: {
            HStack(spacing: Spacing.md) {
                Image(systemName: icon)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(tone)
                    .frame(width: 40, height: 40)
                    .background(RoundedRectangle(cornerRadius: Radius.md, style: .continuous).fill(tone.opacity(0.16)))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(toneWord)
                        .font(Typo.caption.weight(.bold))
                        .foregroundStyle(tone)
                    Text(message)
                        .font(Typo.body.weight(.semibold))
                        .foregroundStyle(Theme.textPrimary)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: Spacing.sm)
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(Theme.textMuted)
                    .accessibilityHidden(true)
            }
            .padding(.vertical, Spacing.xs)
            .frame(maxWidth: .infinity, alignment: .leading)
            .glassCard(padding: Spacing.md)
            .overlay(alignment: .leading) {
                Capsule().fill(tone).frame(width: 3).padding(.vertical, Spacing.md)
            }
        }
        .buttonStyle(.pressableCard)
        .accessibilityElement(children: .combine)
    }
}

private struct AllClearRow: View {
    var body: some View {
        HStack(spacing: Spacing.md) {
            Image(systemName: "checkmark.seal.fill")
                .font(.title3)
                .foregroundStyle(Theme.success)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("All clear")
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
                Text("Nothing is overdue or due soon.")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Spacing.md)
        .background(RoundedRectangle(cornerRadius: Radius.card, style: .continuous).fill(Theme.success.opacity(0.12)))
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Tile chrome

private struct DashTile<Content: View>: View {
    let title: LocalizedStringKey
    var tone: Color?
    let content: Content

    init(title: LocalizedStringKey, tone: Color? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.tone = tone
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Text(title)
                .font(Typo.caption.weight(.semibold))
                .foregroundStyle(Theme.textSecondary)
                .lineLimit(1)
            content
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, minHeight: 128, alignment: .topLeading)
        .glassCard(padding: Spacing.md)
        .overlay {
            if let tone {
                RoundedRectangle(cornerRadius: Radius.card, style: .continuous)
                    .strokeBorder(tone.opacity(0.7), lineWidth: 1.5)
            }
        }
    }
}

// MARK: - Steps

private struct StepsTile: View {
    let model: DashboardModel
    let openFitness: () -> Void

    var body: some View {
        DashTile(title: "Steps") {
            HStack(spacing: Spacing.md) {
                MiniRing(fraction: model.stepsProgress.fraction)
                VStack(alignment: .leading, spacing: 2) {
                    Text(Int(model.steps), format: .number)
                        .font(Typo.statValue)
                        .monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                    if model.steps <= 0 {
                        Text("No steps yet today")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    } else {
                        Text(L10n.fmt("of %@ steps", Int(model.stepGoal).formatted()))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }
            }
            if model.stepsProgress.reached {
                Chip(text: L10n.tr("Goal reached"), systemImage: "checkmark.circle.fill", tone: Theme.success)
            } else if model.steps <= 0 {
                Button("Start a walk") { openFitness() }
                    .font(Typo.caption.weight(.semibold))
                    .frame(minHeight: 44, alignment: .leading)
            }
        }
        .accessibilityElement(children: .contain)
    }
}

// MARK: - To-Do

private struct TodoTile: View {
    let items: [TodoItem]
    let open: () -> Void

    var body: some View {
        Button(action: open) {
            DashTile(title: "To-Do") {
                if items.isEmpty {
                    Label("Nothing in action", systemImage: "checkmark.circle.fill")
                        .font(Typo.body.weight(.semibold))
                        .foregroundStyle(Theme.textPrimary)
                        .labelStyle(.titleAndIcon)
                        .symbolRenderingMode(.hierarchical)
                } else {
                    Text(L10n.fmt("%d in action", items.count))
                        .font(Typo.statValue)
                        .foregroundStyle(Theme.textPrimary)
                    HStack(spacing: 4) {
                        ForEach(0..<min(items.count, 4), id: \.self) { _ in
                            Circle().fill(Theme.brand).frame(width: 8, height: 8)
                        }
                    }
                    .accessibilityHidden(true)
                    if let first = items.first {
                        Text(first.name)
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                            .lineLimit(1)
                    }
                    if items.count > 1 {
                        Text(L10n.fmt("+%d more", items.count - 1))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                    }
                }
            }
        }
        .buttonStyle(.pressableCard)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Budget

private struct BudgetTile: View {
    let model: DashboardModel
    let open: () -> Void
    let onChip: (OverBudgetChip) -> Void

    private var state: MoneyBagState {
        switch model.budgetStatus {
        case .under: return .under
        case .over: return .over
        case .none: return .none
        }
    }

    private var headline: String {
        switch model.budgetStatus {
        case .under: return L10n.tr("Under budget")
        case .over: return L10n.tr("Over budget")
        case .none: return L10n.tr("No budget set")
        }
    }

    var body: some View {
        DashTile(title: "Budget", tone: model.isBudgetOver ? Theme.danger : nil) {
            HStack(alignment: .top, spacing: Spacing.sm) {
                MoneyBag(state: state, size: 52, label: headline)
                VStack(alignment: .leading, spacing: 2) {
                    Text(headline)
                        .font(Typo.body.weight(.bold))
                        .foregroundStyle(model.isBudgetOver ? Theme.danger : Theme.textPrimary)
                        .fixedSize(horizontal: false, vertical: true)
                    switch model.budgetStatus {
                    case .under:
                        Text("All categories within limit")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    case .none:
                        Text("Set budgets in Expenses")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    case .over:
                        EmptyView()
                    }
                }
            }
            if model.isBudgetOver {
                chips
            }
        }
        .contentShape(Rectangle())
        .onTapGesture { open() }
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isButton)
    }

    private var chips: some View {
        let shown = Array(model.overBudgetChips.prefix(3))
        let extra = model.overBudgetChips.count - shown.count
        return VStack(alignment: .leading, spacing: Spacing.xs) {
            ForEach(shown) { chip in
                Button {
                    onChip(chip)
                } label: {
                    Chip(
                        text: "\(chip.label) \(Int(chip.percent.rounded()))%",
                        systemImage: "exclamationmark.triangle.fill",
                        tone: Theme.danger
                    )
                }
                .buttonStyle(.plain)
            }
            if extra > 0 {
                Text(L10n.fmt("+%d more", extra))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textMuted)
            }
        }
    }
}

// MARK: - Goals

private struct GoalsTile: View {
    let model: DashboardModel
    let store: AppStore
    let open: () -> Void

    private var headline: String {
        if model.totalGoalCount == 0 { return L10n.tr("Add a goal") }
        if model.openGoalCount == 0 { return L10n.tr("All goals reached") }
        return model.goalsNeedAttention ? L10n.tr("Needs attention") : L10n.tr("On track")
    }

    private var focusGoal: SavingsGoal? { model.tileGoals.first }

    var body: some View {
        Button(action: open) {
            DashTile(title: "Goals", tone: model.goalsNeedAttention ? Theme.warning : nil) {
                HStack(alignment: .top, spacing: Spacing.sm) {
                    MiniJar(
                        fraction: focusGoal.map { Visuals.fillFraction(saved: SavingsCalculator.savedSoFar($0), target: $0.targetAmount) } ?? 0,
                        size: 52
                    )
                    Text(headline)
                        .font(Typo.body.weight(.bold))
                        .foregroundStyle(model.goalsNeedAttention ? Theme.warning : Theme.textPrimary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if model.goalsNeedAttention {
                    let names = model.attentionGoals.prefix(2)
                    ForEach(Array(names), id: \.id) { goal in
                        Chip(text: goal.title, systemImage: "exclamationmark.circle.fill", tone: Theme.warning)
                    }
                    if model.attentionGoals.count > 2 {
                        Text(L10n.fmt("+%d more", model.attentionGoals.count - 2))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                    }
                } else if model.openGoalCount > 0 {
                    Text("Every goal is on its plan")
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
            }
        }
        .buttonStyle(.pressableCard)
        .accessibilityElement(children: .combine)
    }
}
