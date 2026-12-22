import SwiftUI
import OlaiCore

// MARK: - New goal

@MainActor
struct NewGoalSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var title = ""
    @State private var target: Double?
    @State private var currency = ""

    var body: some View {
        ResponsiveSheet(title: "New goal", detents: [.medium, .large]) {
            Form {
                Section("Goal") {
                    TextField("Title", text: $title)
                        .textInputAutocapitalization(.sentences)
                    TextField("Target amount", value: $target, format: .number)
                        .keyboardType(.decimalPad)
                    TextField("Currency code", text: $currency, prompt: Text(store.settings.resolvedBaseCurrency))
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                }
                Section {
                    Button("Create") { create() }
                        .buttonStyle(.primary)
                        .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty || (target ?? 0) <= 0)
                        .listRowBackground(Color.clear)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
        }
    }

    private func create() {
        let code = currency.trimmingCharacters(in: .whitespaces).uppercased()
        let goal = SavingsCalculator.recomputed(SavingsGoal(
            id: "goal_\(Int(store.now.timeIntervalSince1970 * 1000))",
            title: title.trimmingCharacters(in: .whitespaces),
            targetAmount: target ?? 0,
            priority: store.data.savingsGoals.count,
            currency: code.isEmpty ? store.settings.resolvedBaseCurrency : code
        ))
        store.update { $0.savingsGoals.append(goal) }
        Haptics.success()
        dismiss()
    }
}

// MARK: - Month sheet (tap a jar)

/// All goals for one month. Past and current months: planned and saved. Future months: planned only.
/// Edits are staged and written with Save.
@MainActor
struct MonthSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let ym: String

    private struct LineDraft: Identifiable {
        let id: String
        let title: String
        let currency: String
        let achieved: Bool
        var planned: Double?
        var saved: Double?
        let originalPlanned: Double
        let originalSaved: Double
    }

    @State private var drafts: [LineDraft] = []
    @State private var seeded = false

    private var relation: PlanRelation {
        SavingsPlan.relation(ofYm: ym, today: store.today)
    }

    private var monthName: String {
        YearMonth(planKey: ym).map { MonthFormat.long($0) } ?? ym
    }

    private func formatter(_ currency: String) -> CurrencyFormatter {
        CurrencyFormatter(currencyCode: currency.isEmpty ? store.settings.resolvedBaseCurrency : currency)
    }

    var body: some View {
        let converter = store.converter
        let plannedTotal = drafts.reduce(0.0) { $0 + converter.toBase($1.planned ?? 0, currency: $1.currency) }
        let savedTotal = drafts.reduce(0.0) { $0 + converter.toBase($1.saved ?? 0, currency: $1.currency) }
        let status = SavingsPlan.planStatus(planned: plannedTotal, actual: savedTotal, relation: relation)
        let base = store.currency

        ResponsiveSheet(title: LocalizedStringKey(monthName), detents: [.large]) {
            List {
                Section {
                    HStack(alignment: .top, spacing: 0) {
                        summaryCell("Planned", base.string(from: plannedTotal))
                        if relation != .future {
                            summaryCell("Saved", base.string(from: savedTotal))
                        }
                        summaryCell("Difference", SavingsText.long(status, format: { base.string(from: $0) }))
                    }
                }
                .listRowBackground(Theme.card.opacity(0.85))

                Section {
                    ForEach($drafts) { $draft in
                        VStack(alignment: .leading, spacing: Spacing.sm) {
                            HStack {
                                Text(draft.title)
                                    .font(Typo.headline)
                                    .foregroundStyle(Theme.textPrimary)
                                    .lineLimit(1)
                                Spacer(minLength: Spacing.sm)
                                if draft.achieved {
                                    Chip(text: L10n.tr("Completed"), systemImage: "checkmark.seal.fill", tone: Theme.success)
                                }
                            }
                            HStack(spacing: Spacing.md) {
                                labeledField("Planned", value: $draft.planned)
                                if relation != .future {
                                    labeledField("Saved", value: $draft.saved)
                                }
                            }
                            .disabled(draft.achieved)
                            if relation != .future, !draft.achieved,
                               (draft.planned ?? 0) > 0, (draft.saved ?? 0) < (draft.planned ?? 0) {
                                Button("Saved in full") {
                                    draft.saved = draft.planned
                                    Haptics.tap()
                                }
                                .font(Typo.caption.weight(.semibold))
                                .frame(minHeight: 44, alignment: .leading)
                            }
                        }
                        .padding(.vertical, Spacing.xs)
                        .opacity(draft.achieved ? 0.6 : 1)
                    }
                } header: {
                    Text("Amounts in each goal's currency")
                }
                .listRowBackground(Theme.card.opacity(0.85))

                Section {
                    if relation != .future {
                        Button("Mark all as saved") {
                            for index in drafts.indices where !drafts[index].achieved && (drafts[index].planned ?? 0) > 0 {
                                drafts[index].saved = drafts[index].planned
                            }
                            Haptics.tap()
                        }
                        .buttonStyle(.secondary)
                        .listRowBackground(Color.clear)
                    }
                    Button("Save") { save() }
                        .buttonStyle(.primary)
                        .listRowBackground(Color.clear)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .onAppear { seed() }
        }
    }

    private func summaryCell(_ title: LocalizedStringKey, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(Theme.textSecondary)
            Text(value)
                .font(.system(.subheadline, design: .rounded).weight(.bold))
                .monospacedDigit()
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func labeledField(_ title: LocalizedStringKey, value: Binding<Double?>) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(Theme.textSecondary)
            TextField(title, value: value, format: .number)
                .keyboardType(.decimalPad)
                .padding(.horizontal, Spacing.sm)
                .frame(minHeight: 44)
                .background(RoundedRectangle(cornerRadius: Radius.sm, style: .continuous).fill(Theme.line.opacity(0.5)))
        }
    }

    private func seed() {
        guard !seeded else { return }
        seeded = true
        let lines = SavingsPlan.monthGoalLines(store.data.savingsGoals, ym: ym, today: store.today)
        drafts = lines.map { line in
            LineDraft(
                id: line.goalId,
                title: line.title,
                currency: line.currency,
                achieved: line.achieved,
                planned: line.planned > 0 ? line.planned : nil,
                saved: line.actual > 0 ? line.actual : nil,
                originalPlanned: line.planned,
                originalSaved: line.actual
            )
        }
    }

    private func save() {
        let relation = self.relation
        let ym = self.ym
        let changes = drafts
        store.update { data in
            for draft in changes {
                guard let index = data.savingsGoals.firstIndex(where: { $0.id == draft.id }) else { continue }
                var goal = data.savingsGoals[index]
                let planned = draft.planned ?? 0
                let saved = draft.saved ?? 0
                if planned != draft.originalPlanned {
                    goal = SavingsPlan.setGoalPlannedYm(goal, ym: ym, amount: planned)
                }
                if relation != .future, saved != draft.originalSaved {
                    goal = SavingsPlan.setGoalActualYm(goal, ym: ym, amount: saved)
                }
                data.savingsGoals[index] = goal
            }
        }
        Haptics.success()
        dismiss()
    }
}

// MARK: - "I saved this month"

/// One row per goal with a plan this month, prefilled with the remaining planned amount.
/// Saving is additive: logging twice in a month adds up.
@MainActor
struct QuickSaveSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let onPlanMonth: () -> Void

    private struct RowDraft: Identifiable {
        let id: String
        let title: String
        let currency: String
        let planned: Double
        let saved: Double
        var amount: Double?
        var checked: Bool
    }

    @State private var planned: [RowDraft] = []
    @State private var unplanned: [RowDraft] = []
    @State private var seeded = false

    private var currentYm: String { store.currentMonth.planKey }

    private func formatter(_ currency: String) -> CurrencyFormatter {
        CurrencyFormatter(currencyCode: currency.isEmpty ? store.settings.resolvedBaseCurrency : currency)
    }

    private var total: Double {
        let converter = store.converter
        return (planned + unplanned)
            .filter { $0.checked }
            .reduce(0.0) { $0 + converter.toBase($1.amount ?? 0, currency: $1.currency) }
    }

    var body: some View {
        ResponsiveSheet(title: "Log this month's saving", detents: [.medium, .large]) {
            List {
                if planned.isEmpty && unplanned.isEmpty {
                    Section {
                        Text("Nothing is planned for this month.")
                            .foregroundStyle(Theme.textSecondary)
                        Button("Plan a month") { onPlanMonth() }
                            .buttonStyle(.secondary)
                    }
                    .listRowBackground(Theme.card.opacity(0.85))
                } else {
                    Section {
                        ForEach($planned) { $row in
                            rowView($row)
                        }
                    }
                    .listRowBackground(Theme.card.opacity(0.85))

                    if !unplanned.isEmpty {
                        Section("Not planned this month") {
                            ForEach($unplanned) { $row in
                                rowView($row)
                            }
                        }
                        .listRowBackground(Theme.card.opacity(0.85))
                    }

                    Section {
                        Button(L10n.fmt("Save %@", store.currency.string(from: total))) { save() }
                            .buttonStyle(.primary)
                            .disabled(total <= 0)
                            .listRowBackground(Color.clear)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .onAppear { seed() }
        }
    }

    private func rowView(_ row: Binding<RowDraft>) -> some View {
        let draft = row.wrappedValue
        let fmt = formatter(draft.currency)
        return HStack(spacing: Spacing.md) {
            Toggle("", isOn: row.checked)
                .labelsHidden()
                .accessibilityLabel(Text(draft.title))
            VStack(alignment: .leading, spacing: 2) {
                Text(draft.title)
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                Text(L10n.fmt("%@ planned, %@ saved", fmt.string(from: draft.planned), fmt.string(from: draft.saved)))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            Spacer(minLength: Spacing.sm)
            TextField("Amount", value: row.amount, format: .number)
                .keyboardType(.decimalPad)
                .multilineTextAlignment(.trailing)
                .frame(width: 90, minHeight: 44)
                .onChange(of: row.wrappedValue.amount) { _, newValue in
                    if (newValue ?? 0) > 0 { row.wrappedValue.checked = true }
                }
        }
    }

    private func seed() {
        guard !seeded else { return }
        seeded = true
        let lines = SavingsPlan.monthGoalLines(store.data.savingsGoals, ym: currentYm, today: store.today)
            .filter { !$0.achieved }
        planned = lines.filter { $0.planned > 0 }.map { line in
            RowDraft(
                id: line.goalId, title: line.title, currency: line.currency,
                planned: line.planned, saved: line.actual,
                amount: line.remaining > 0 ? line.remaining : nil,
                checked: line.remaining > 0
            )
        }
        unplanned = lines.filter { $0.planned <= 0 }.map { line in
            RowDraft(
                id: line.goalId, title: line.title, currency: line.currency,
                planned: 0, saved: line.actual, amount: nil, checked: false
            )
        }
    }

    private func save() {
        let entries = (planned + unplanned)
            .filter { $0.checked && ($0.amount ?? 0) > 0 }
            .map { QuickSaveEntry(goalId: $0.id, amount: $0.amount ?? 0) }
        guard !entries.isEmpty else { return }
        let ym = currentYm
        store.update { data in
            data.savingsGoals = SavingsPlan.applyQuickSave(data.savingsGoals, ym: ym, entries: entries)
        }
        Haptics.success()
        dismiss()
    }
}

// MARK: - Goal detail

@MainActor
struct GoalDetailSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let goalID: String

    @State private var title = ""
    @State private var target: Double?
    @State private var seeded = false
    @State private var confirmDelete = false
    @State private var editMonth: String?

    private var goal: SavingsGoal? {
        store.data.savingsGoals.first { $0.id == goalID }
    }

    var body: some View {
        ResponsiveSheet(title: LocalizedStringKey(goal?.title ?? ""), detents: [.large]) {
            Group {
                if let goal {
                    content(for: goal)
                } else {
                    EmptyStateView(title: "Goal not found", message: "It may have been deleted.", systemImage: "questionmark.circle")
                        .padding()
                }
            }
            .background(AppBackground())
        }
        .sheet(item: Binding<MonthTarget?>(
            get: { editMonth.map { MonthTarget(ym: $0) } },
            set: { editMonth = $0?.ym }
        )) { item in
            GoalMonthEditSheet(goalID: goalID, ym: item.ym)
        }
    }

    private struct MonthTarget: Identifiable {
        let ym: String
        var id: String { ym }
    }

    @ViewBuilder
    private func content(for goal: SavingsGoal) -> some View {
        let formatter = goalFormatter(goal, store: store)
        let saved = SavingsCalculator.savedSoFar(goal)
        let cells = SavingsPlan.goalMonthCells(goal, today: store.today)

        List {
            Section {
                HStack {
                    Spacer()
                    WaterVessel(
                        title: goal.title,
                        fraction: SavingsCalculator.progress(goal),
                        kind: .jar,
                        height: 150
                    )
                    Spacer()
                }
                Chip(
                    text: SavingsText.outlook(SavingsPlan.goalOutlook(goal), format: { formatter.string(from: $0) }),
                    systemImage: goal.isAchieved ? "checkmark.seal.fill" : "flag.fill",
                    tone: goal.isAchieved ? Theme.success : Theme.brand
                )
                LabeledContent("Saved", value: formatter.string(from: saved))
                LabeledContent("Target", value: formatter.string(from: goal.targetAmount))
                LabeledContent("Remaining", value: formatter.string(from: max(0, goal.targetAmount - saved)))
            }
            .listRowBackground(Theme.card.opacity(0.85))

            Section {
                if cells.isEmpty {
                    Text("No months planned yet. Add a month to start.")
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 76), spacing: Spacing.sm)], spacing: Spacing.sm) {
                        ForEach(cells) { cell in
                            Button { editMonth = cell.ym } label: {
                                MonthJarTile(cell: cell, spoken: spoken(cell, formatter: formatter))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .listRowInsets(EdgeInsets(top: Spacing.sm, leading: Spacing.sm, bottom: Spacing.sm, trailing: Spacing.sm))
                }
                Menu {
                    ForEach(upcomingMonths(), id: \.id) { month in
                        Button(MonthFormat.long(month)) { editMonth = month.planKey }
                    }
                } label: {
                    Label("Add month", systemImage: "plus.circle.fill")
                        .frame(minHeight: 44, alignment: .leading)
                }
            } header: {
                Text("Monthly plan")
            }
            .listRowBackground(Theme.card.opacity(0.85))

            Section("Edit goal") {
                TextField("Title", text: $title)
                TextField("Target amount", value: $target, format: .number)
                    .keyboardType(.decimalPad)
                Button("Save changes") { saveEdits() }
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty || (target ?? 0) <= 0)
            }
            .listRowBackground(Theme.card.opacity(0.85))

            Section {
                Button("Delete goal", role: .destructive) { confirmDelete = true }
                    .frame(minHeight: 44)
            }
            .listRowBackground(Theme.card.opacity(0.85))
        }
        .scrollContentBackground(.hidden)
        .onAppear {
            if !seeded {
                seeded = true
                title = goal.title
                target = goal.targetAmount
            }
        }
        .confirmationDialog("Delete this goal?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                store.update { data in
                    data.savingsGoals.removeAll { $0.id == goalID }
                }
                dismiss()
            }
        }
    }

    private func spoken(_ cell: MonthCell, formatter: CurrencyFormatter) -> String {
        let name = YearMonth(planKey: cell.ym).map { MonthFormat.long($0) } ?? cell.ym
        return L10n.fmt(
            "%@: planned %@, saved %@, %@",
            name,
            formatter.string(from: cell.planned),
            formatter.string(from: cell.actual),
            SavingsText.long(cell.status, format: { formatter.string(from: $0) })
        )
    }

    private func upcomingMonths() -> [YearMonth] {
        (0..<24).map { store.currentMonth.adding(months: $0) }
    }

    private func saveEdits() {
        let newTitle = title.trimmingCharacters(in: .whitespaces)
        let newTarget = target ?? 0
        store.update { data in
            guard let index = data.savingsGoals.firstIndex(where: { $0.id == goalID }) else { return }
            var goal = data.savingsGoals[index]
            goal.title = newTitle
            goal.targetAmount = newTarget
            data.savingsGoals[index] = SavingsCalculator.recomputed(goal)
        }
        Haptics.success()
    }
}

/// Planned and saved amount of one goal for one month.
@MainActor
struct GoalMonthEditSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let goalID: String
    let ym: String

    @State private var planned: Double?
    @State private var saved: Double?
    @State private var seeded = false

    private var relation: PlanRelation { SavingsPlan.relation(ofYm: ym, today: store.today) }

    var body: some View {
        let name = YearMonth(planKey: ym).map { MonthFormat.long($0) } ?? ym
        ResponsiveSheet(title: LocalizedStringKey(name), detents: [.medium]) {
            Form {
                Section {
                    TextField("Planned amount", value: $planned, format: .number)
                        .keyboardType(.decimalPad)
                    if relation != .future {
                        TextField("Saved amount", value: $saved, format: .number)
                            .keyboardType(.decimalPad)
                    }
                }
                Section {
                    Button("Save") { save() }
                        .buttonStyle(.primary)
                        .listRowBackground(Color.clear)
                    Button("Remove this month", role: .destructive) { remove() }
                        .frame(minHeight: 44)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .onAppear { seed() }
        }
    }

    private func seed() {
        guard !seeded, let goal = store.data.savingsGoals.first(where: { $0.id == goalID }) else { return }
        seeded = true
        let planKey = ym
        let plannedNow = SavingsCalculator.plannedAmount(goal, planMonth: planKey)
        let savedNow = SavingsCalculator.actualAmount(goal, planMonth: planKey)
        planned = plannedNow > 0 ? plannedNow : nil
        saved = savedNow > 0 ? savedNow : nil
    }

    private func save() {
        let plannedAmount = planned ?? 0
        let savedAmount = saved ?? 0
        let ym = self.ym
        let future = relation == .future
        store.update { data in
            guard let index = data.savingsGoals.firstIndex(where: { $0.id == goalID }) else { return }
            var goal = SavingsPlan.setGoalPlannedYm(data.savingsGoals[index], ym: ym, amount: plannedAmount)
            if !future {
                goal = SavingsPlan.setGoalActualYm(goal, ym: ym, amount: savedAmount)
            }
            data.savingsGoals[index] = goal
        }
        Haptics.success()
        dismiss()
    }

    private func remove() {
        let ym = self.ym
        store.update { data in
            guard let index = data.savingsGoals.firstIndex(where: { $0.id == goalID }) else { return }
            var goal = data.savingsGoals[index]
            for row in goal.monthlyPlan + goal.actualPlan where YearMonth(planKey: row.month)?.planKey == ym {
                goal = SavingsPlan.removeGoalMonth(goal, month: row.month)
            }
            data.savingsGoals[index] = SavingsCalculator.recomputed(goal)
        }
        dismiss()
    }
}
