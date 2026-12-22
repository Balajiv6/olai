import SwiftUI
import OlaiCore

// MARK: - Add / edit one expense

/// Name, group, planned amount (base currency, and the secondary currency when one is set) and the actual of the
/// selected month. Saving writes the planned expense lists, the group id and the "MMMM YYYY" actual together.
@MainActor
struct ExpenseEditSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let originalName: String?
    let onSaved: () -> Void

    @State private var name: String
    @State private var planned: Double?
    @State private var plannedRegion2: Double?
    @State private var actual: Double?
    @State private var groupId: String = ExpenseGroups.otherGroupId
    @State private var groupTouched = false
    @State private var seeded = false
    @State private var confirmDelete = false

    init(originalName: String?, onSaved: @escaping () -> Void = {}) {
        self.originalName = originalName
        self.onSaved = onSaved
        _name = State(initialValue: originalName ?? "")
    }

    private var isEditing: Bool { originalName != nil }

    private var cleanName: String { name.trimmingCharacters(in: .whitespaces) }

    private var isDuplicate: Bool {
        store.isDuplicateExpenseName(name, original: originalName)
    }

    private var canSave: Bool {
        !cleanName.isEmpty && !isDuplicate && (planned ?? 0) >= 0
    }

    private var title: LocalizedStringKey {
        isEditing ? LocalizedStringKey("Edit expense") : LocalizedStringKey("New expense")
    }

    var body: some View {
        let groups = store.expenseGroups
        ResponsiveSheet(title: title, detents: [.large]) {
            Form {
                Section {
                    TextField("Name", text: $name)
                        .textInputAutocapitalization(.words)
                    if isDuplicate {
                        Label("An expense with this name already exists.", systemImage: "exclamationmark.triangle.fill")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.danger)
                    }
                    Picker("Group", selection: Binding<String>(
                        get: { groupId },
                        set: { value in
                            groupId = value
                            groupTouched = true
                        }
                    )) {
                        ForEach(groups) { group in
                            Label(store.groupName(group), systemImage: GroupStyle.symbol(group.icon)).tag(group.id)
                        }
                    }
                } header: {
                    Text("Expense")
                }

                Section {
                    TextField("Planned amount", value: $planned, format: .number)
                        .keyboardType(.decimalPad)
                    if let secondary = store.converter.secondaryCode {
                        TextField(L10n.fmt("Planned in %@", secondary), value: $plannedRegion2, format: .number)
                            .keyboardType(.decimalPad)
                    }
                    TextField(L10n.fmt("Actual for %@", MonthFormat.long(store.selectedMonth)), value: $actual, format: .number)
                        .keyboardType(.decimalPad)
                } header: {
                    Text(L10n.fmt("Amounts in %@", store.settings.resolvedBaseCurrency))
                } footer: {
                    Text("Leave the actual amount empty until you have spent it.")
                }

                Section {
                    Button("Save") { save() }
                        .buttonStyle(.primary)
                        .disabled(!canSave)
                        .listRowBackground(Color.clear)
                    if isEditing {
                        Button("Delete expense", role: .destructive) { confirmDelete = true }
                            .frame(minHeight: 44)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .onAppear { seed() }
            .onChange(of: name) { _, newValue in
                // A new expense follows the keyword suggestion until the user picks a group.
                if !isEditing && !groupTouched {
                    groupId = ExpenseGroups.suggestGroup(newValue, groups: store.expenseGroups)
                }
            }
            .confirmationDialog("Delete this expense?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    if let originalName { store.deleteExpense(named: originalName) }
                    Haptics.warning()
                    dismiss()
                }
            } message: {
                Text("It is removed from the plan and from every month.")
            }
        }
    }

    private func seed() {
        guard !seeded else { return }
        seeded = true
        guard let originalName else { return }
        let amounts = store.plannedAmounts(for: originalName)
        planned = amounts.region1
        plannedRegion2 = amounts.region2
        groupId = store.groupId(for: originalName)
            ?? ExpenseGroups.suggestGroup(originalName, groups: store.expenseGroups)
        actual = store.selectedMonthRows.first(where: { $0.name == originalName })?.actual
    }

    private func save() {
        guard canSave else { return }
        store.saveExpense(ExpenseDraft(
            originalName: originalName,
            name: cleanName,
            planned: planned ?? 0,
            plannedRegion2: plannedRegion2,
            actual: actual,
            groupId: groupId
        ))
        Haptics.success()
        dismiss()
        onSaved()
    }
}

// MARK: - Income editor

@MainActor
struct IncomeEditorSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    private struct BenefitDraft: Identifiable {
        let id = UUID()
        var type: String
        var amount: Double?
    }

    private struct IncomeDraft: Identifiable {
        let id = UUID()
        var name: String
        var salary: Double?
        var benefits: [BenefitDraft]
    }

    @State private var drafts: [IncomeDraft]

    init(incomes: [Income]) {
        _drafts = State(initialValue: incomes.map { income in
            var benefits = income.benefits.map { BenefitDraft(type: $0.type, amount: $0.amount) }
            // The legacy foodCard field is shown as a normal benefit so nothing is hidden or lost.
            if benefits.isEmpty, let legacy = income.foodCard, legacy != 0 {
                benefits = [BenefitDraft(type: "Food Card", amount: legacy)]
            }
            return IncomeDraft(name: income.name, salary: income.salary, benefits: benefits)
        })
    }

    var body: some View {
        NavigationStack {
            Form {
                ForEach($drafts) { $draft in
                    Section {
                        TextField("Name", text: $draft.name)
                        TextField("Monthly salary", value: $draft.salary, format: .number)
                            .keyboardType(.decimalPad)

                        ForEach($draft.benefits) { $benefit in
                            HStack {
                                TextField("Benefit", text: $benefit.type)
                                TextField("Amount", value: $benefit.amount, format: .number)
                                    .keyboardType(.decimalPad)
                                    .multilineTextAlignment(.trailing)
                            }
                        }
                        .onDelete { offsets in
                            draft.benefits.remove(atOffsets: offsets)
                        }

                        Button {
                            draft.benefits.append(BenefitDraft(type: "", amount: nil))
                        } label: {
                            Label("Add benefit", systemImage: "plus.circle")
                        }

                        Button("Remove this income", role: .destructive) {
                            drafts.removeAll { $0.id == draft.id }
                        }
                    } header: {
                        Text(draft.name.isEmpty ? "Income" : draft.name)
                    }
                }

                Section {
                    Button {
                        drafts.append(IncomeDraft(name: "", salary: nil, benefits: []))
                    } label: {
                        Label("Add income source", systemImage: "plus")
                    }
                } footer: {
                    Text("Income is the salary plus all benefits, such as a food card or transport allowance.")
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle("Income")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }
                }
            }
        }
    }

    private func save() {
        let incomes = drafts.map { draft -> Income in
            Income(
                name: draft.name.trimmingCharacters(in: .whitespaces),
                salary: draft.salary ?? 0,
                benefits: draft.benefits
                    .filter { !$0.type.trimmingCharacters(in: .whitespaces).isEmpty || ($0.amount ?? 0) != 0 }
                    .map { Benefit(type: $0.type.trimmingCharacters(in: .whitespaces), amount: $0.amount ?? 0) },
                foodCard: nil
            )
        }
        store.update { $0.income = incomes }
        Haptics.success()
        dismiss()
    }
}

// MARK: - Budget limits

@MainActor
struct BudgetLimitsSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    private struct LimitDraft: Identifiable {
        let id: String
        var category: String
        var limit: Double?
    }

    @State private var drafts: [LimitDraft]
    @State private var newCategory = ""
    @State private var newLimit: Double?

    init(limits: [BudgetLimit]) {
        _drafts = State(initialValue: limits.map {
            LimitDraft(id: $0.id, category: $0.category, limit: $0.monthlyLimit)
        })
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ForEach($drafts) { $draft in
                        HStack {
                            Text(draft.category)
                            Spacer()
                            TextField("Monthly limit", value: $draft.limit, format: .number)
                                .keyboardType(.decimalPad)
                                .multilineTextAlignment(.trailing)
                                .frame(maxWidth: 120)
                        }
                    }
                    .onDelete { drafts.remove(atOffsets: $0) }

                    if drafts.isEmpty {
                        Text("No budget limits yet.")
                            .foregroundStyle(Theme.textSecondary)
                    }
                } header: {
                    Text("Monthly limits in \(store.settings.resolvedBaseCurrency)")
                } footer: {
                    Text("The category must match the name of an expense to be tracked. Warnings start at 80% and turn red at 100%.")
                }

                Section("Add a limit") {
                    TextField("Category (same name as the expense)", text: $newCategory)
                        .textInputAutocapitalization(.words)
                    TextField("Monthly limit", value: $newLimit, format: .number)
                        .keyboardType(.decimalPad)
                    Button {
                        let category = newCategory.trimmingCharacters(in: .whitespaces)
                        guard !category.isEmpty, let limit = newLimit, limit > 0 else { return }
                        drafts.append(LimitDraft(id: "budget_\(Int(Date().timeIntervalSince1970 * 1000))", category: category, limit: limit))
                        newCategory = ""
                        newLimit = nil
                    } label: {
                        Label("Add limit", systemImage: "plus.circle.fill")
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle("Budget limits")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }
                }
            }
        }
    }

    private func save() {
        let limits = drafts.map { BudgetLimit(id: $0.id, category: $0.category, monthlyLimit: $0.limit ?? 0) }
        store.update { $0.budgetLimits = limits }
        Haptics.success()
        dismiss()
    }
}
