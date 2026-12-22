import SwiftUI
import OlaiCore

/// One-time sheet that sorts expense names into groups. "Accept all suggestions" is one tap; "Review one by one"
/// lets the user change each suggestion. The caller offers Undo through `store.organiseUndo`.
@MainActor
struct OrganiseSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var reviewing = false
    @State private var overrides: [String: String] = [:]

    var body: some View {
        let suggestions = store.groupSuggestions
        let groups = store.expenseGroups

        ResponsiveSheet(title: "Organise expenses", detents: [.large]) {
            List {
                if suggestions.isEmpty {
                    Section {
                        Text("Everything is already in a group.")
                            .foregroundStyle(Theme.textSecondary)
                    }
                    .listRowBackground(Theme.card.opacity(0.85))
                } else if reviewing {
                    reviewSection(suggestions, groups: groups)
                } else {
                    summarySection(suggestions, groups: groups)
                }

                Section {
                    if reviewing {
                        Button("Save groups") { apply(suggestions) }
                            .buttonStyle(.primary)
                            .listRowBackground(Color.clear)
                    } else if !suggestions.isEmpty {
                        Button("Accept all suggestions") { apply(suggestions) }
                            .buttonStyle(.primary)
                            .listRowBackground(Color.clear)
                        Button("Review one by one") {
                            withAnimation(.smooth(duration: 0.25)) { reviewing = true }
                        }
                        .buttonStyle(.secondary)
                        .listRowBackground(Color.clear)
                    }
                    Button("Not now") { dismiss() }
                        .frame(minHeight: 44)
                    Button("Don't ask again", role: .destructive) {
                        store.dismissOrganiseForGood()
                        dismiss()
                    }
                    .frame(minHeight: 44)
                }
                .listRowBackground(Theme.card.opacity(0.85))
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
        }
    }

    private func groupLabel(_ id: String, groups: [ExpenseGroup]) -> String {
        if let group = groups.first(where: { $0.id == id }) {
            return store.groupName(group)
        }
        return store.groupName(ExpenseGroups.defaultGroups[ExpenseGroups.defaultGroups.count - 1])
    }

    private func assignment(for suggestion: GroupSuggestion) -> String {
        overrides[suggestion.name] ?? suggestion.suggested
    }

    private func summarySection(_ suggestions: [GroupSuggestion], groups: [ExpenseGroup]) -> some View {
        Section {
            ForEach(groups) { group in
                let names = suggestions.filter { assignment(for: $0) == group.id }.map { $0.name }
                if !names.isEmpty {
                    VStack(alignment: .leading, spacing: 2) {
                        Label(store.groupName(group), systemImage: GroupStyle.symbol(group.icon))
                            .font(Typo.headline)
                            .foregroundStyle(GroupStyle.color(group.color))
                        Text(names.joined(separator: ", "))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                    .padding(.vertical, Spacing.xs)
                    .accessibilityElement(children: .combine)
                }
            }
        } header: {
            Text("Suggested groups")
        } footer: {
            Text("Groups show which part of your money needs attention. Totals never depend on them.")
        }
        .listRowBackground(Theme.card.opacity(0.85))
    }

    private func reviewSection(_ suggestions: [GroupSuggestion], groups: [ExpenseGroup]) -> some View {
        Section("Choose a group for each expense") {
            ForEach(suggestions, id: \.name) { suggestion in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(suggestion.name)
                            .foregroundStyle(Theme.textPrimary)
                        if !suggestion.confident {
                            Chip(text: L10n.tr("Check"), systemImage: "questionmark.circle", tone: Theme.warning)
                        }
                    }
                    Spacer(minLength: Spacing.sm)
                    Picker(
                        suggestion.name,
                        selection: Binding<String>(
                            get: { assignment(for: suggestion) },
                            set: { overrides[suggestion.name] = $0 }
                        )
                    ) {
                        ForEach(groups) { group in
                            Text(store.groupName(group)).tag(group.id)
                        }
                    }
                    .labelsHidden()
                    .frame(minHeight: 44)
                }
            }
        }
        .listRowBackground(Theme.card.opacity(0.85))
    }

    private func apply(_ suggestions: [GroupSuggestion]) {
        var map: [String: String] = [:]
        for suggestion in suggestions {
            map[suggestion.name] = assignment(for: suggestion)
        }
        store.applyOrganise(map)
        Haptics.success()
        dismiss()
    }
}
