import SwiftUI
import OlaiCore

/// An undo offer: the whole list of todos as it was before the change.
struct UndoState: Identifiable {
    let id = UUID()
    let message: String
    let snapshot: [TodoItem]
}

private struct UndoBannerModifier: ViewModifier {
    @Environment(AppStore.self) private var store
    @Binding var undo: UndoState?

    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            if let state = undo {
                UndoBanner(
                    message: state.message,
                    onUndo: {
                        store.setTodos(state.snapshot)
                        undo = nil
                    },
                    onDismiss: { undo = nil }
                )
                .task(id: state.id) {
                    try? await Task.sleep(nanoseconds: 5_000_000_000)
                    if undo?.id == state.id { undo = nil }
                }
            }
        }
    }
}

extension View {
    /// Shows a bottom banner with Undo for five seconds while `undo` is set.
    func undoBanner(_ undo: Binding<UndoState?>) -> some View {
        modifier(UndoBannerModifier(undo: undo))
    }
}

private struct TodoEditorTarget: Identifiable {
    let id = UUID()
    let item: TodoItem
    let isNew: Bool
}

private struct NoteEditorTarget: Identifiable {
    let id = UUID()
    let note: NoteItem
    let isNew: Bool
}

/// Planner v12 (design spec 18 and 20.A): Tasks, Appointments and Notes. Tasks and appointments sit on a
/// three-lane board (Planned, In progress, Completed) that pages by swipe on a phone.
@MainActor
struct PlannerView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router

    enum PlannerTab: String, CaseIterable, Identifiable {
        case tasks
        case appointments
        case notes

        var id: String { rawValue }

        var title: String {
            switch self {
            case .tasks: return tr("planner.tabTasks")
            case .appointments: return tr("planner.tabAppointments")
            case .notes: return tr("planner.tabNotes")
            }
        }
    }

    @State private var tab: PlannerTab = .tasks
    @State private var lane: BoardColumn = .planned
    @State private var filters = BoardFilters.empty
    @State private var editor: TodoEditorTarget?
    @State private var noteEditor: NoteEditorTarget?
    @State private var moveItem: TodoItem?
    @State private var showArchive = false
    @State private var showFilters = false
    @State private var showDictate = false
    @State private var undo: UndoState?
    @State private var deleteTarget: TodoItem?
    @State private var didAutoArchive = false

    private var kind: TodoKind { tab == .appointments ? .appointment : .task }

    var body: some View {
        VStack(spacing: 0) {
            header
                .padding(.horizontal, Spacing.lg)

            Picker(tr("planner.title"), selection: $tab) {
                ForEach(PlannerTab.allCases) { item in
                    Text(item.title).tag(item)
                }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, Spacing.lg)
            .padding(.vertical, Spacing.sm)

            if tab == .notes {
                NotesPanel(onOpen: { note in
                    noteEditor = NoteEditorTarget(note: note, isNew: false)
                })
            } else {
                boardView
            }
        }
        .background(AppBackground())
        .undoBanner($undo)
        .sheet(item: $editor) { target in
            TodoEditorSheet(item: target.item, isNew: target.isNew)
                .ppSheet(detents: [.large])
        }
        .sheet(item: $noteEditor) { target in
            NoteEditorSheet(note: target.note, isNew: target.isNew)
                .ppSheet(detents: [.large])
        }
        .sheet(item: $moveItem) { item in
            MoveSheet(
                item: item,
                onMove: { column in move(item, to: column) },
                onToggleBlocked: { toggleBlocked(item) },
                onArchive: { archive([item.id]) }
            )
            .ppSheet(detents: [.medium])
        }
        .sheet(isPresented: $showFilters) {
            FiltersSheet(filters: $filters, categories: store.todoCategories, kind: kind)
                .ppSheet(detents: [.medium])
        }
        .sheet(isPresented: $showArchive) {
            ArchiveSheet(initialKind: kind)
                .ppSheet(detents: [.large])
        }
        .sheet(isPresented: $showDictate) {
            DictateSheet(
                hint: hint,
                onAdd: { draft in saveDraft(draft) },
                onEdit: { draft in openDraft(draft) }
            )
            .ppSheet(detents: [.large])
        }
        .confirmationDialog(
            tr("planner.deleteTitle"),
            isPresented: Binding<Bool>(
                get: { deleteTarget != nil },
                set: { if !$0 { deleteTarget = nil } }
            ),
            titleVisibility: .visible
        ) {
            Button(tr("common.delete"), role: .destructive) {
                if let target = deleteTarget {
                    let snapshot = store.todos
                    store.removeTodos(ids: [target.id])
                    undo = UndoState(message: tr("planner.deleted"), snapshot: snapshot)
                }
                deleteTarget = nil
            }
            Button(tr("common.cancel"), role: .cancel) { deleteTarget = nil }
        } message: {
            Text(deleteTarget?.name ?? "")
        }
        .onAppear {
            runAutoArchiveOnce()
            handlePending()
        }
        .onChange(of: router.pendingAdd) { _, _ in handlePending() }
        .onChange(of: tab) { _, _ in
            filters = BoardFilters.empty
        }
    }

    private var hint: VoiceKind? {
        switch tab {
        case .tasks: return .task
        case .appointments: return .appointment
        case .notes: return .note
        }
    }

    // MARK: Board

    private var boardView: some View {
        let columns = TodoView.boardColumns(store.todos, kind: kind, filters: filters)
        let archived = TodoView.archivedOf(store.todos, kind: kind).count
        let today = ScreenDates.today()

        return VStack(spacing: 0) {
            if tab == .appointments {
                dayStrip(today: today)
            }

            Picker(tr("planner.lane"), selection: $lane) {
                ForEach(BoardColumn.allCases, id: \.self) { column in
                    Text("\(PlannerLabels.columnName(column)) \((columns[column] ?? []).count)").tag(column)
                }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.sm)
            .sensoryFeedback(.selection, trigger: lane)

            TabView(selection: $lane) {
                ForEach(BoardColumn.allCases, id: \.self) { column in
                    laneList(column, items: columns[column] ?? [], archivedCount: archived, today: today)
                        .tag(column)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
        }
    }

    private func dayStrip(today: LocalDate) -> some View {
        let days = TodoView.nextDays(count: 14, from: today)
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Spacing.sm) {
                ForEach(days, id: \.self) { day in
                    let selected = filters.day == day
                    let count = TodoView.appointmentsOnDay(store.todos.filter { $0.isAppointment && !TodoView.isArchived($0) }, isoDay: day).count
                    Button {
                        Haptics.selection()
                        filters.day = selected ? nil : day
                    } label: {
                        VStack(spacing: 2) {
                            Text(ScreenDates.shortWeekday(day))
                                .font(.caption2)
                            Text(ScreenDates.dayNumber(day))
                                .font(Typo.headline)
                            Circle()
                                .fill(count > 0 ? (selected ? Theme.onAccent : Theme.brand) : Color.clear)
                                .frame(width: 5, height: 5)
                        }
                        .foregroundStyle(selected ? Theme.onAccent : Theme.textPrimary)
                        .frame(width: 48, height: 60)
                        .background(
                            RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                                .fill(selected ? AnyShapeStyle(Theme.brandGradient) : AnyShapeStyle(Theme.card.opacity(0.7)))
                        )
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(ScreenDates.weekdayText(day)))
                    .accessibilityValue(Text(count > 0 ? trf("planner.appointmentsCount", count) : ""))
                    .accessibilityAddTraits(selected ? .isSelected : [])
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.sm)
        }
    }

    private func laneList(_ column: BoardColumn, items: [TodoItem], archivedCount: Int, today: LocalDate) -> some View {
        ScrollView {
            LazyVStack(spacing: Spacing.md) {
                if column == .done && !items.isEmpty {
                    Button {
                        archive(items.map { $0.id })
                    } label: {
                        Label(tr("planner.archiveAll"), systemImage: "tray.and.arrow.down")
                            .font(Typo.caption.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.secondary)
                }

                if items.isEmpty {
                    EmptyStateView(
                        verbatimTitle: tr("planner.laneEmpty"),
                        verbatimMessage: emptyHint(column),
                        systemImage: laneIcon(column)
                    )
                } else {
                    ForEach(items) { item in
                        PlannerCard(
                            item: item,
                            today: today,
                            onAdvance: { advance(item) },
                            onOpen: { editor = TodoEditorTarget(item: item, isNew: false) },
                            onMove: { moveItem = item },
                            onBlock: { toggleBlocked(item) },
                            onArchive: { archive([item.id]) },
                            onDelete: { deleteTarget = item }
                        )
                    }
                }

                if column == .done && archivedCount > 0 {
                    Button {
                        showArchive = true
                    } label: {
                        Label(trf("planner.archiveView", archivedCount), systemImage: "tray.full")
                            .font(Typo.caption.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(Theme.accentText)
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.vertical, Spacing.sm)
        }
    }

    private func laneIcon(_ column: BoardColumn) -> String {
        switch column {
        case .planned: return "tray"
        case .progress: return "hourglass"
        case .done: return "checkmark.seal"
        }
    }

    private func emptyHint(_ column: BoardColumn) -> String {
        filters.activeCount > 0 ? tr("planner.laneEmptyFiltered") : tr("planner.laneEmptyDesc")
    }

    // MARK: Toolbar

    /// Title and actions live in the page (the shell already provides the only navigation bar).
    private var header: some View {
        GlassHeader(verbatimTitle: tr("planner.title")) {
            HStack(spacing: Spacing.sm) {
                if tab != .notes {
                    HeaderIconButton(
                        systemImage: filters.activeCount > 0
                            ? "line.3.horizontal.decrease.circle.fill"
                            : "line.3.horizontal.decrease.circle",
                        verbatimLabel: tr("planner.filters")
                    ) {
                        showFilters = true
                    }
                    HeaderIconButton(systemImage: "tray.full", verbatimLabel: tr("planner.archive")) {
                        showArchive = true
                    }
                }
                HeaderIconButton(systemImage: "mic", verbatimLabel: tr("planner.dictate")) {
                    showDictate = true
                }
                HeaderIconButton(systemImage: "plus", verbatimLabel: tr("planner.add"), prominent: true) {
                    addTapped()
                }
            }
        }
    }

    // MARK: Actions

    private func blankItem(appointment: Bool) -> TodoItem {
        var item = TodoItem(
            id: UUID().uuidString.lowercased(),
            name: "",
            priority: TodoPriority.medium.rawValue,
            status: TodoStatus.yetToStart.rawValue,
            category: store.todoCategories.first ?? "General",
            isAppointment: appointment
        )
        if appointment {
            item.appointmentDate = ScreenDates.today().isoString
            item.alert30MinsBefore = false
            item.alertDayBefore = false
            item.alert15MinsBefore = false
        }
        return item
    }

    private func addTapped() {
        Haptics.tap()
        switch tab {
        case .tasks:
            editor = TodoEditorTarget(item: blankItem(appointment: false), isNew: true)
        case .appointments:
            editor = TodoEditorTarget(item: blankItem(appointment: true), isNew: true)
        case .notes:
            noteEditor = NoteEditorTarget(note: blankNote(), isNew: true)
        }
    }

    private func blankNote() -> NoteItem {
        NoteItem(
            id: UUID().uuidString.lowercased(),
            title: "",
            content: "",
            category: store.noteCategories.first ?? "General"
        )
    }

    private func advance(_ item: TodoItem) {
        let current = TodoView.column(of: item.statusValue)
        move(item, to: TodoView.nextForRing(current))
    }

    private func move(_ item: TodoItem, to column: BoardColumn) {
        let snapshot = store.todos
        store.moveTodo(id: item.id, to: column)
        Haptics.tap()
        if column == .done {
            Haptics.success()
        }
        undo = UndoState(message: trf("planner.movedTo", PlannerLabels.columnName(column)), snapshot: snapshot)
    }

    private func toggleBlocked(_ item: TodoItem) {
        let snapshot = store.todos
        store.toggleBlocked(id: item.id)
        undo = UndoState(
            message: item.status == TodoStatus.blocked.rawValue ? tr("planner.unblocked") : tr("planner.blockedMsg"),
            snapshot: snapshot
        )
    }

    private func archive(_ ids: [String]) {
        guard !ids.isEmpty else { return }
        let snapshot = store.todos
        store.archive(ids: ids)
        undo = UndoState(message: trf("planner.archivedToast", ids.count), snapshot: snapshot)
    }

    private func runAutoArchiveOnce() {
        guard !didAutoArchive else { return }
        didAutoArchive = true
        let snapshot = store.todos
        let count = store.runAutoArchive()
        if count > 0 {
            undo = UndoState(message: trf("planner.archivedAuto", count), snapshot: snapshot)
        }
    }

    /// Quick-add hooks from the dashboard (`.todo`, `.note`, `.voice`).
    private func handlePending() {
        guard let target = router.pendingAdd else { return }
        switch target {
        case .todo:
            tab = .tasks
            editor = TodoEditorTarget(item: blankItem(appointment: false), isNew: true)
            router.pendingAdd = nil
        case .note:
            tab = .notes
            noteEditor = NoteEditorTarget(note: blankNote(), isNew: true)
            router.pendingAdd = nil
        case .voice:
            showDictate = true
            router.pendingAdd = nil
        case .measurement:
            break
        }
    }

    // MARK: Dictation results

    private func saveDraft(_ draft: VoiceFormDraft) {
        if var todo = draft.todo {
            todo.id = UUID().uuidString.lowercased()
            let snapshot = store.todos
            store.upsertTodo(todo)
            tab = todo.isAppointment ? .appointments : .tasks
            undo = UndoState(message: trf("planner.addedMsg", todo.name), snapshot: snapshot)
        } else if let voiceNote = draft.note {
            var note = NoteItem(
                id: UUID().uuidString.lowercased(),
                title: voiceNote.title,
                content: voiceNote.content,
                category: voiceNote.category
            )
            note.isPinned = voiceNote.isPinned
            store.upsertNote(note)
            tab = .notes
        }
    }

    private func openDraft(_ draft: VoiceFormDraft) {
        // Present after the dictate sheet has gone.
        Task {
            try? await Task.sleep(nanoseconds: 450_000_000)
            if var todo = draft.todo {
                todo.id = UUID().uuidString.lowercased()
                tab = todo.isAppointment ? .appointments : .tasks
                editor = TodoEditorTarget(item: todo, isNew: true)
            } else if let voiceNote = draft.note {
                let note = NoteItem(
                    id: UUID().uuidString.lowercased(),
                    title: voiceNote.title,
                    content: voiceNote.content,
                    category: voiceNote.category
                )
                tab = .notes
                noteEditor = NoteEditorTarget(note: note, isNew: true)
            }
        }
    }
}
