import SwiftUI
import OlaiCore

/// Group editor: reorder, rename, colour, icon, optional due day, delete (expenses move to Other), add.
/// Presented as a sheet from Expenses; Settings can reuse it with `.sheet { ExpenseGroupEditorView() }`.
@MainActor
struct ExpenseGroupEditorView: View {
    @Environment(AppStore.self) private var store

    @State private var newName = ""
    @State private var newColor = "a"
    @State private var newIcon = "wallet"
    @State private var pendingDelete: ExpenseGroup?

    var body: some View {
        let groups = store.expenseGroups

        ResponsiveSheet(title: "Expense groups", detents: [.large]) {
            List {
                Section {
                    Stepper(
                        value: Binding<Int>(
                            get: { ExpenseGroups.resolveDueDay(store.settings) },
                            set: { store.setDefaultDueDay($0) }
                        ),
                        in: 1...28
                    ) {
                        Text(L10n.fmt("Overdue after day %d of the month", ExpenseGroups.resolveDueDay(store.settings)))
                    }
                    .frame(minHeight: 44)
                } header: {
                    Text("Default due day")
                } footer: {
                    Text("An expense with nothing entered becomes Overdue after this day. A group can set its own day.")
                }
                .listRowBackground(Theme.card.opacity(0.85))

                Section("Groups") {
                    ForEach(Array(groups.enumerated()), id: \.element.id) { index, group in
                        GroupEditorRow(
                            group: group,
                            isFirst: index == 0,
                            isLast: index == groups.count - 1,
                            count: store.expenseCount(inGroup: group.id),
                            onDelete: { pendingDelete = group }
                        )
                    }
                }
                .listRowBackground(Theme.card.opacity(0.85))

                Section("Add a group") {
                    TextField("Group name", text: $newName)
                        .textInputAutocapitalization(.words)
                    Picker("Colour", selection: $newColor) {
                        ForEach(GroupStyle.colorTokens, id: \.self) { token in
                            Label(L10n.tr("color." + token), systemImage: "circle.fill")
                                .foregroundStyle(GroupStyle.color(token))
                                .tag(token)
                        }
                    }
                    Picker("Icon", selection: $newIcon) {
                        ForEach(GroupStyle.iconTokens, id: \.self) { token in
                            Label(L10n.tr("icon." + token), systemImage: GroupStyle.symbol(token)).tag(token)
                        }
                    }
                    Button {
                        store.addGroup(name: newName, color: newColor, icon: newIcon)
                        newName = ""
                        Haptics.success()
                    } label: {
                        Label("Add group", systemImage: "plus.circle.fill")
                            .frame(minHeight: 44, alignment: .leading)
                    }
                    .disabled(newName.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                .listRowBackground(Theme.card.opacity(0.85))
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .confirmationDialog(
                deleteTitle,
                isPresented: Binding<Bool>(
                    get: { pendingDelete != nil },
                    set: { if !$0 { pendingDelete = nil } }
                ),
                titleVisibility: .visible
            ) {
                Button("Delete group", role: .destructive) {
                    if let group = pendingDelete {
                        store.deleteGroup(id: group.id)
                        Haptics.warning()
                    }
                    pendingDelete = nil
                }
            } message: {
                Text("Its expenses move to Other. Nothing else changes.")
            }
        }
    }

    private var deleteTitle: String {
        guard let group = pendingDelete else { return "" }
        return L10n.fmt("Delete %@? (%d expenses)", store.groupName(group), store.expenseCount(inGroup: group.id))
    }
}

@MainActor
private struct GroupEditorRow: View {
    @Environment(AppStore.self) private var store

    let group: ExpenseGroup
    let isFirst: Bool
    let isLast: Bool
    let count: Int
    let onDelete: () -> Void

    @State private var name: String

    init(group: ExpenseGroup, isFirst: Bool, isLast: Bool, count: Int, onDelete: @escaping () -> Void) {
        self.group = group
        self.isFirst = isFirst
        self.isLast = isLast
        self.count = count
        self.onDelete = onDelete
        _name = State(initialValue: ExpenseGroups.displayName(group, localize: { L10n.tr($0) }))
    }

    private var isOther: Bool { group.id == ExpenseGroups.otherGroupId }

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            HStack(spacing: Spacing.sm) {
                Image(systemName: GroupStyle.symbol(group.icon))
                    .foregroundStyle(GroupStyle.color(group.color))
                    .frame(width: 32, height: 32)
                    .background(RoundedRectangle(cornerRadius: Radius.sm, style: .continuous).fill(GroupStyle.color(group.color).opacity(0.16)))
                    .accessibilityHidden(true)
                TextField("Group name", text: $name)
                    .onSubmit { commitName() }
                    .submitLabel(.done)
                Text("\(count)")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textMuted)
                    .accessibilityLabel(Text(L10n.fmt("%d expenses", count)))
            }

            HStack(spacing: Spacing.md) {
                Menu {
                    ForEach(GroupStyle.colorTokens, id: \.self) { token in
                        Button(L10n.tr("color." + token)) { change { $0.color = token } }
                    }
                } label: {
                    Label("Colour", systemImage: "paintpalette")
                }
                Menu {
                    ForEach(GroupStyle.iconTokens, id: \.self) { token in
                        Button { change { $0.icon = token } } label: {
                            Label(L10n.tr("icon." + token), systemImage: GroupStyle.symbol(token))
                        }
                    }
                } label: {
                    Label("Icon", systemImage: "square.grid.2x2")
                }
                Spacer(minLength: 0)
                Button {
                    store.moveGroup(id: group.id, delta: -1)
                } label: {
                    Image(systemName: "arrow.up").frame(width: 44, height: 44)
                }
                .disabled(isFirst)
                .accessibilityLabel(Text("Move up"))
                Button {
                    store.moveGroup(id: group.id, delta: 1)
                } label: {
                    Image(systemName: "arrow.down").frame(width: 44, height: 44)
                }
                .disabled(isLast || isOther)
                .accessibilityLabel(Text("Move down"))
                if !isOther {
                    Button(role: .destructive, action: onDelete) {
                        Image(systemName: "trash").frame(width: 44, height: 44)
                    }
                    .accessibilityLabel(Text("Delete group"))
                }
            }
            .font(Typo.caption)
            .buttonStyle(.borderless)

            Stepper(
                value: Binding<Int>(
                    get: { group.dueDay ?? ExpenseGroups.resolveDueDay(store.settings) },
                    set: { value in change { $0.dueDay = value } }
                ),
                in: 1...28
            ) {
                Text(group.dueDay == nil
                     ? L10n.fmt("Due day: %d (default)", ExpenseGroups.resolveDueDay(store.settings))
                     : L10n.fmt("Due day: %d", group.dueDay ?? 0))
                    .font(Typo.caption)
            }
        }
        .padding(.vertical, Spacing.xs)
        .onDisappear { commitName() }
    }

    private func change(_ edit: (inout ExpenseGroup) -> Void) {
        var copy = group
        edit(&copy)
        store.updateGroup(copy)
    }

    private func commitName() {
        let clean = name.trimmingCharacters(in: .whitespaces)
        let current = ExpenseGroups.displayName(group, localize: { L10n.tr($0) })
        guard !clean.isEmpty, clean != current else { return }
        store.renameGroup(id: group.id, to: clean)
    }
}
