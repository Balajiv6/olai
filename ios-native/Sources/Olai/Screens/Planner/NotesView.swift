import SwiftUI
import OlaiCore

/// The Notes tab of the Planner: category filter, search, pinned notes first.
struct NotesPanel: View {
    @Environment(AppStore.self) private var store

    let onOpen: (NoteItem) -> Void

    @State private var category = ""
    @State private var query = ""

    var body: some View {
        let all = store.plannerNotes
        let shown = NoteItem.sorted(NoteItem.filtered(all, category: category, query: query))

        VStack(spacing: 0) {
            HStack(spacing: Spacing.sm) {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(Theme.textSecondary)
                    .accessibilityHidden(true)
                TextField(tr("planner.searchNotes"), text: $query)
                    .submitLabel(.search)
                if !query.isEmpty {
                    Button {
                        query = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(Theme.textMuted)
                            .frame(width: 44, height: 44)
                    }
                    .accessibilityLabel(Text(tr("planner.clearSearch")))
                }
            }
            .padding(.horizontal, Spacing.md)
            .frame(minHeight: 44)
            .background(Theme.card.opacity(0.7), in: RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
            .padding(.horizontal, Spacing.lg)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Spacing.sm) {
                    categoryButton(label: tr("planner.all"), value: "")
                    ForEach(store.noteCategories, id: \.self) { value in
                        categoryButton(label: value, value: value)
                    }
                }
                .padding(.horizontal, Spacing.lg)
                .padding(.vertical, Spacing.sm)
            }

            ScrollView {
                LazyVStack(spacing: Spacing.md) {
                    if shown.isEmpty {
                        EmptyStateView(
                            verbatimTitle: tr("planner.notesEmptyTitle"),
                            verbatimMessage: tr("planner.notesEmptyDesc"),
                            systemImage: "note.text"
                        )
                    } else {
                        ForEach(shown) { note in
                            Button {
                                onOpen(note)
                            } label: {
                                noteCard(note)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(.horizontal, Spacing.lg)
                .padding(.bottom, Spacing.lg)
            }
        }
    }

    private func categoryButton(label: String, value: String) -> some View {
        let selected = category == value
        return Button {
            Haptics.selection()
            category = value
        } label: {
            Text(label)
                .font(Typo.caption.weight(.semibold))
                .foregroundStyle(selected ? Theme.onAccent : Theme.textPrimary)
                .padding(.horizontal, Spacing.md)
                .frame(minHeight: 44)
                .background(
                    Capsule().fill(selected ? AnyShapeStyle(Theme.brandGradient) : AnyShapeStyle(Theme.card.opacity(0.7)))
                )
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func noteCard(_ note: NoteItem) -> some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            HStack(alignment: .firstTextBaseline) {
                Text(note.title)
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                Spacer(minLength: Spacing.sm)
                if note.isPinned {
                    Image(systemName: "pin.fill")
                        .foregroundStyle(Theme.accentText)
                        .accessibilityLabel(Text(tr("planner.pinned")))
                }
            }
            if !note.content.isEmpty {
                Text(note.content)
                    .font(Typo.body)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(3)
                    .multilineTextAlignment(.leading)
            }
            HStack {
                if !note.category.isEmpty {
                    Chip(text: note.category, systemImage: "tag", tone: Theme.brandDeep)
                }
                Spacer(minLength: 0)
                Text(ScreenDates.timestampText(note.updatedAt))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textMuted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard()
        .accessibilityElement(children: .combine)
    }
}

struct NoteEditorSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let original: NoteItem
    let isNew: Bool

    @State private var title: String
    @State private var content: String
    @State private var category: String
    @State private var pinned: Bool
    @State private var errorText: String?
    @State private var confirmDelete = false

    init(note: NoteItem, isNew: Bool) {
        original = note
        self.isNew = isNew
        _title = State(initialValue: note.title)
        _content = State(initialValue: note.content)
        _category = State(initialValue: note.category)
        _pinned = State(initialValue: note.isPinned)
    }

    private var categories: [String] {
        var list = store.noteCategories
        if !category.isEmpty && !list.contains(category) { list.append(category) }
        return list
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField(tr("planner.titleField"), text: $title)
                    if let errorText {
                        Label(errorText, systemImage: "exclamationmark.triangle.fill")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.danger)
                    }
                    Picker(tr("planner.category"), selection: $category) {
                        ForEach(categories, id: \.self) { value in
                            Text(value).tag(value)
                        }
                    }
                    Toggle(tr("planner.pinNote"), isOn: $pinned)
                }
                Section(tr("planner.noteContent")) {
                    TextEditor(text: $content)
                        .frame(minHeight: 180)
                }
                if !isNew {
                    Section {
                        Button(tr("common.delete"), role: .destructive) {
                            confirmDelete = true
                        }
                        .frame(minHeight: 44)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(isNew ? tr("planner.newNote") : tr("planner.editNote"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.cancel")) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.save")) { save() }
                }
            }
            .confirmationDialog(tr("planner.deleteTitle"), isPresented: $confirmDelete, titleVisibility: .visible) {
                Button(tr("common.delete"), role: .destructive) {
                    store.removeNote(id: original.id)
                    dismiss()
                }
                Button(tr("common.cancel"), role: .cancel) {}
            }
        }
    }

    private func save() {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        let result = TodoView.validateNoteTitle(trimmed)
        guard result.isValid else {
            errorText = result.error ?? tr("planner.invalidName")
            Haptics.warning()
            return
        }
        var note = original
        note.title = trimmed
        note.content = content
        note.category = category
        note.isPinned = pinned
        note.updatedAt = ISOTimestamp.string(Date())
        store.upsertNote(note)
        Haptics.success()
        dismiss()
    }
}
