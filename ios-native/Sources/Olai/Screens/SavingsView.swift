import SwiftUI
import OlaiCore

/// Savings v10: "what do I save every month, did I, and where does each goal stand?"
/// Header, hero (this month), 16-month "month jars" plan grid, goal vessels.
@MainActor
struct SavingsView: View {
    @Environment(AppStore.self) private var store

    @State private var sheet: SavingsSheet?
    /// Pager offset of the plan grid, in months (steps of 12).
    @State private var shift = 0

    enum SavingsSheet: Identifiable {
        case newGoal
        case goal(String)
        case month(String)
        case quickSave

        var id: String {
            switch self {
            case .newGoal: return "new"
            case .goal(let id): return "goal-\(id)"
            case .month(let ym): return "month-\(ym)"
            case .quickSave: return "quick"
            }
        }
    }

    private var goals: [SavingsGoal] {
        store.data.savingsGoals.sorted { $0.priority < $1.priority }
    }

    private var toBase: (Double, String) -> Double {
        let converter = store.converter
        return { amount, code in converter.toBase(amount, currency: code) }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: Spacing.md) {
                header

                if goals.isEmpty {
                    EmptyStateView(
                        title: "No savings goals",
                        message: "Create a goal, plan how much to put aside each month and watch the jars fill up.",
                        systemImage: "target"
                    )
                } else {
                    hero
                    planGrid
                    goalCards
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.xxl)
        }
        .background(AppBackground())
        .glassTabBar()
        .sheet(item: $sheet) { item in
            switch item {
            case .newGoal:
                NewGoalSheet()
            case .goal(let id):
                GoalDetailSheet(goalID: id)
            case .month(let ym):
                MonthSheet(ym: ym)
            case .quickSave:
                QuickSaveSheet(onPlanMonth: { sheet = .month(store.today.yearMonth.planKey) })
            }
        }
    }

    // MARK: Header

    private var header: some View {
        GlassHeader(title: "Savings goals", subtitle: MonthFormat.long(store.currentMonth)) {
            HStack(spacing: Spacing.sm) {
                HeaderIconButton(systemImage: "target", label: "Add goal") { sheet = .newGoal }
                HeaderIconButton(systemImage: "banknote", label: "I saved this month", prominent: true) {
                    sheet = .quickSave
                }
            }
        }
    }

    // MARK: Hero

    @ViewBuilder
    private var hero: some View {
        let model = SavingsPlan.savingsHeroModel(store.data.savingsGoals, today: store.today, toBase: toBase)
        let current = model.current
        let savings = SavingsPlan.monthSavings(store.data, rate: store.converter.rate, month: store.currentMonth)
        let capWarn = savings.planned > 0 && savings.planned > savings.leftForSavings
        let currency = store.currency

        VStack(alignment: .leading, spacing: Spacing.md) {
            HStack(spacing: Spacing.sm) {
                Text("This month")
                    .font(Typo.caption.weight(.semibold))
                    .foregroundStyle(Theme.textSecondary)
                if capWarn {
                    Chip(
                        text: L10n.fmt("Plan is %@ more than what is left after expenses", currency.string(from: savings.planned - max(0, savings.leftForSavings))),
                        systemImage: "exclamationmark.triangle.fill",
                        tone: Theme.warning
                    )
                }
            }

            if model.hasPlan {
                Button {
                    sheet = .month(current.ym)
                } label: {
                    VStack(alignment: .leading, spacing: Spacing.xs) {
                        Text("Saved this month")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                        CountUpText(value: current.actual, currency: currency)
                            .font(Typo.heroValue)
                            .foregroundStyle(Theme.textPrimary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                        Text(L10n.fmt("of %@ planned", currency.string(from: current.planned)))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                        statusPill(current.status, currency: currency)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityHint(Text("Opens this month"))
            } else {
                VStack(alignment: .leading, spacing: Spacing.sm) {
                    Text("Plan your first month")
                        .font(Typo.title)
                        .foregroundStyle(Theme.textPrimary)
                    Button("Plan a month") { sheet = .month(current.ym) }
                        .buttonStyle(.secondary)
                }
            }

            Divider().overlay(Theme.line)

            HStack(alignment: .top, spacing: 0) {
                Button {
                    sheet = .month(model.next.ym)
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(L10n.fmt("Next month - %@", YearMonth(planKey: model.next.ym).map { MonthFormat.shortWithYear($0) } ?? model.next.ym))
                            .font(.caption)
                            .foregroundStyle(Theme.textSecondary)
                        Text(L10n.fmt("%@ planned", currency.string(from: model.next.planned)))
                            .font(.system(.subheadline, design: .rounded).weight(.bold))
                            .monospacedDigit()
                            .foregroundStyle(Theme.textPrimary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)

                Rectangle().fill(Theme.line).frame(width: 1, height: 40)

                VStack(alignment: .leading, spacing: 2) {
                    Text("Total saved")
                        .font(.caption)
                        .foregroundStyle(Theme.textSecondary)
                    Text(currency.string(from: model.totalSaved))
                        .font(.system(.subheadline, design: .rounded).weight(.bold))
                        .monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text(L10n.fmt("of %@ target", currency.string(from: model.totalTarget)))
                        .font(.caption2)
                        .foregroundStyle(Theme.textMuted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.leading, Spacing.md)
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard()
    }

    private func statusPill(_ status: PlanStatus, currency: CurrencyFormatter) -> some View {
        let text = SavingsText.long(status, format: { currency.string(from: $0) })
        switch status.kind {
        case .behind:
            return Chip(text: text, systemImage: "exclamationmark.triangle.fill", tone: Theme.danger)
        case .onPlan, .ahead, .completed:
            return Chip(text: text, systemImage: "checkmark.circle.fill", tone: Theme.success)
        case .toGo:
            return Chip(text: text, systemImage: "clock", tone: Theme.brand)
        case .planned, .none:
            return Chip(text: text, systemImage: "calendar", tone: Theme.textMuted)
        }
    }

    // MARK: Plan grid

    private var planGrid: some View {
        let cells = SavingsPlan.buildMonthPlanGrid(store.data.savingsGoals, today: store.today, shift: shift, toBase: toBase)
        let currency = store.currency
        let first = cells.first.flatMap { YearMonth(planKey: $0.ym) }
        let last = cells.last.flatMap { YearMonth(planKey: $0.ym) }
        let range: String
        if let first, let last {
            range = "\(MonthFormat.shortWithYear(first)) - \(MonthFormat.shortWithYear(last))"
        } else {
            range = ""
        }
        let bounds = entryBounds()
        let currentIdx = ExpenseMonths.monthIndex(store.currentMonth)
        let startIdx = currentIdx + shift - 3
        let endIdx = startIdx + 15

        return MonthPlanGrid(
            cells: cells,
            rangeLabel: range,
            canGoEarlier: startIdx > bounds.earliest - 12,
            canGoLater: endIdx < bounds.latest + 12,
            showToday: !cells.contains { $0.relation == .current },
            amountsNote: L10n.fmt("Amounts in %@, tap a month", store.settings.resolvedBaseCurrency),
            spoken: { cell in
                let name = YearMonth(planKey: cell.ym).map { MonthFormat.long($0) } ?? cell.ym
                return L10n.fmt(
                    "%@: planned %@, saved %@, %@",
                    name,
                    currency.string(from: cell.planned),
                    currency.string(from: cell.actual),
                    SavingsText.long(cell.status, format: { currency.string(from: $0) })
                )
            },
            onSelect: { cell in sheet = .month(cell.ym) },
            onEarlier: { withAnimation(.smooth(duration: 0.2)) { shift -= 12 } },
            onLater: { withAnimation(.smooth(duration: 0.2)) { shift += 12 } },
            onToday: { withAnimation(.smooth(duration: 0.2)) { shift = 0 } }
        )
    }

    /// Month indexes of the earliest and latest planned or saved month (current month when there are none).
    private func entryBounds() -> (earliest: Int, latest: Int) {
        let current = ExpenseMonths.monthIndex(store.currentMonth)
        var earliest = current
        var latest = current
        for goal in store.data.savingsGoals {
            for row in goal.monthlyPlan + goal.actualPlan {
                if let month = YearMonth(isoDate: row.month) {
                    let index = ExpenseMonths.monthIndex(month)
                    earliest = min(earliest, index)
                    latest = max(latest, index)
                }
            }
        }
        return (earliest, latest)
    }

    // MARK: Goals

    private var goalCards: some View {
        let currentYm = store.currentMonth.planKey
        let lines = SavingsPlan.monthGoalLines(store.data.savingsGoals, ym: currentYm, today: store.today)
        return LazyVGrid(columns: [GridItem(.flexible(), spacing: Spacing.md), GridItem(.flexible(), spacing: Spacing.md)], spacing: Spacing.md) {
            ForEach(goals, id: \.id) { goal in
                Button { sheet = .goal(goal.id) } label: {
                    GoalCard(goal: goal, line: lines.first(where: { $0.goalId == goal.id }))
                }
                .buttonStyle(.pressableCard)
                .accessibilityHint(Text("Double tap for details"))
            }
        }
    }
}

// MARK: - Goal card

/// A goal as a water jar or pouch, with its outlook and this month's line.
private struct GoalCard: View {
    @Environment(AppStore.self) private var store
    let goal: SavingsGoal
    let line: GoalMonthLine?

    var body: some View {
        let formatter = goalFormatter(goal, store: store)
        let kind: VesselKind = goal.priority % 2 == 0 ? .jar : .pouch
        VStack(spacing: Spacing.sm) {
            GoalVessel(goal: goal, store: store, kind: kind)
            Chip(
                text: SavingsText.outlook(SavingsPlan.goalOutlook(goal), format: { formatter.string(from: $0) }),
                systemImage: goal.isAchieved ? "checkmark.seal.fill" : "flag.fill",
                tone: goal.isAchieved ? Theme.success : Theme.brand
            )
            if let line, line.planned > 0 || line.actual > 0 {
                HStack(spacing: 4) {
                    Text(L10n.fmt("This month %@ / %@", formatter.string(from: line.actual), formatter.string(from: line.planned)))
                        .font(.caption)
                        .monospacedDigit()
                        .foregroundStyle(Theme.textSecondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
            }
        }
        .padding(.vertical, Spacing.sm)
        .frame(maxWidth: .infinity)
        .glassCard(padding: Spacing.sm)
    }
}

/// Formatter for a goal in its own currency (the base currency when the goal has none).
@MainActor
func goalFormatter(_ goal: SavingsGoal, store: AppStore) -> CurrencyFormatter {
    CurrencyFormatter(currencyCode: goal.currency.isEmpty ? store.settings.resolvedBaseCurrency : goal.currency)
}

/// A savings goal as a water-filled jar.
struct GoalVessel: View {
    let goal: SavingsGoal
    let store: AppStore
    var kind: VesselKind = .jar

    var body: some View {
        let formatter = CurrencyFormatter(currencyCode: goal.currency.isEmpty ? store.settings.resolvedBaseCurrency : goal.currency)
        let saved = SavingsCalculator.savedSoFar(goal)
        WaterVessel(
            title: goal.title,
            fraction: Visuals.fillFraction(saved: saved, target: goal.targetAmount),
            kind: kind,
            amountText: "\(formatter.string(from: saved)) / \(formatter.string(from: goal.targetAmount))"
        )
    }
}
