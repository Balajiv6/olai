import SwiftUI
import OlaiCore

// MARK: - Add / edit a task or appointment

struct TodoEditorSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let original: TodoItem
    let isNew: Bool

    @State private var name: String
    @State private var isAppointment: Bool
    @State private var priority: TodoPriority
    @State private var status: TodoStatus
    @State private var category: String
    @State private var hasDate: Bool
    @State private var date: Date
    @State private var hasTime: Bool
    @State private var time: Date
    @State private var location: String
    @State private var alertDayBefore: Bool
    @State private var alert30: Bool
    @State private var alert15: Bool
    @State private var errorText: String?

    init(item: TodoItem, isNew: Bool) {
        original = item
        self.isNew = isNew
        _name = State(initialValue: item.name)
        _isAppointment = State(initialValue: item.isAppointment)
        _priority = State(initialValue: item.priorityValue)
        _status = State(initialValue: item.statusValue)
        _category = State(initialValue: item.category ?? "General")

        let rawDay = item.isAppointment ? item.appointmentDate : item.dueDate
        let rawTime = item.isAppointment ? item.appointmentTime : item.dueTime
        let hasDay = !(rawDay ?? "").isEmpty
        _hasDate = State(initialValue: item.isAppointment ? true : hasDay)
        _date = State(initialValue: ScreenDates.date(fromISODay: rawDay) ?? Date())
        _hasTime = State(initialValue: !(rawTime ?? "").isEmpty)
        _time = State(initialValue: ScreenDates.date(fromHHMM: rawTime))
        _location = State(initialValue: item.isAppointment ? (item.appointmentLocation ?? "") : (item.location ?? ""))
        _alertDayBefore = State(initialValue: item.alertDayBefore ?? false)
        _alert30 = State(initialValue: item.alert30MinsBefore ?? false)
        _alert15 = State(initialValue: item.alert15MinsBefore ?? false)
    }

    private var categories: [String] {
        var list = store.todoCategories
        if !category.isEmpty && !list.contains(category) { list.append(category) }
        return list
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField(isAppointment ? tr("planner.titleField") : tr("planner.nameField"), text: $name)
                        .submitLabel(.done)
                    if let errorText {
                        Label(errorText, systemImage: "exclamationmark.triangle.fill")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.danger)
                    }
                    if isNew {
                        Picker(tr("planner.dictateKind"), selection: $isAppointment) {
                            Text(tr("planner.kindTask")).tag(false)
                            Text(tr("planner.kindAppointment")).tag(true)
                        }
                        .pickerStyle(.segmented)
                    }
                }

                Section {
                    Picker(tr("planner.priority"), selection: $priority) {
                        ForEach(TodoPriority.allCases, id: \.self) { value in
                            Text(PlannerLabels.priorityName(value)).tag(value)
                        }
                    }
                    Picker(tr("planner.status"), selection: $status) {
                        ForEach([TodoStatus.yetToStart, TodoStatus.inProgress, TodoStatus.blocked, TodoStatus.done], id: \.self) { value in
                            Text(PlannerLabels.statusName(value)).tag(value)
                        }
                    }
                    Picker(tr("planner.category"), selection: $category) {
                        ForEach(categories, id: \.self) { value in
                            Text(value).tag(value)
                        }
                    }
                }

                Section {
                    if isAppointment {
                        DatePicker(tr("planner.date"), selection: $date, displayedComponents: .date)
                    } else {
                        Toggle(tr("planner.dueDate"), isOn: $hasDate)
                        if hasDate {
                            DatePicker(tr("planner.date"), selection: $date, displayedComponents: .date)
                        }
                    }
                    if hasDate || isAppointment {
                        Toggle(tr("planner.timeToggle"), isOn: $hasTime)
                        if hasTime {
                            DatePicker(tr("planner.time"), selection: $time, displayedComponents: .hourAndMinute)
                        }
                    }
                    TextField(tr("planner.location"), text: $location)
                }

                if isAppointment {
                    Section(tr("planner.alerts")) {
                        Toggle(tr("planner.alertDay"), isOn: $alertDayBefore)
                        Toggle(tr("planner.alert30"), isOn: $alert30)
                        Toggle(tr("planner.alert15"), isOn: $alert15)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(isNew ? (isAppointment ? tr("planner.newAppointment") : tr("planner.newTask")) : tr("planner.edit"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.cancel")) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.save")) { save() }
                }
            }
        }
    }

    private func save() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let result = isAppointment ? TodoView.validateAppointmentTitle(trimmed) : TodoView.validateTaskName(trimmed)
        guard result.isValid else {
            errorText = result.error ?? tr("planner.invalidName")
            Haptics.warning()
            return
        }

        var item = original
        item.name = trimmed
        item.priority = priority.rawValue
        item.category = category
        item.isAppointment = isAppointment

        if isAppointment {
            item.appointmentDate = ScreenDates.isoDay(date)
            item.appointmentTime = hasTime ? ScreenDates.hhmm(time) : nil
            item.appointmentLocation = location
            item.alertDayBefore = alertDayBefore
            item.alert30MinsBefore = alert30
            item.alert15MinsBefore = alert15
            item.dueDate = nil
            item.dueTime = nil
        } else {
            item.dueDate = hasDate ? ScreenDates.isoDay(date) : nil
            item.dueTime = (hasDate && hasTime) ? ScreenDates.hhmm(time) : nil
            item.location = location
            item.appointmentDate = nil
            item.appointmentTime = nil
        }

        if status != original.statusValue {
            item.status = original.status
            item = TodoView.withStatus(item, status: status, now: Date())
        }

        store.upsertTodo(item)
        Haptics.success()
        dismiss()
    }
}

// MARK: - Move

struct MoveSheet: View {
    @Environment(\.dismiss) private var dismiss

    let item: TodoItem
    let onMove: (BoardColumn) -> Void
    let onToggleBlocked: () -> Void
    let onArchive: () -> Void

    private var current: BoardColumn { TodoView.column(of: item.statusValue) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(BoardColumn.allCases, id: \.self) { column in
                        Button {
                            if column != current { onMove(column) }
                            dismiss()
                        } label: {
                            HStack {
                                Text(PlannerLabels.columnName(column))
                                    .foregroundStyle(Theme.textPrimary)
                                Spacer()
                                if column == current {
                                    Image(systemName: "checkmark")
                                        .foregroundStyle(Theme.accentText)
                                }
                            }
                            .frame(minHeight: 44)
                        }
                    }
                }
                Section {
                    if current != .done {
                        Button {
                            onToggleBlocked()
                            dismiss()
                        } label: {
                            Label(
                                item.statusValue == .blocked ? tr("planner.unblock") : tr("planner.block"),
                                systemImage: item.statusValue == .blocked ? "lock.open" : "lock"
                            )
                            .frame(minHeight: 44)
                        }
                    } else {
                        Button {
                            onArchive()
                            dismiss()
                        } label: {
                            Label(tr("planner.archive"), systemImage: "tray.and.arrow.down")
                                .frame(minHeight: 44)
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(item.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
        }
    }
}

// MARK: - Filters

struct FiltersSheet: View {
    @Environment(\.dismiss) private var dismiss

    @Binding var filters: BoardFilters
    let categories: [String]
    let kind: TodoKind

    var body: some View {
        NavigationStack {
            Form {
                Picker(tr("planner.priority"), selection: $filters.priority) {
                    Text(tr("planner.all")).tag(TodoPriority?.none)
                    ForEach(TodoPriority.allCases, id: \.self) { value in
                        Text(PlannerLabels.priorityName(value)).tag(Optional(value))
                    }
                }
                Picker(tr("planner.category"), selection: $filters.category) {
                    Text(tr("planner.all")).tag("")
                    ForEach(categories, id: \.self) { value in
                        Text(value).tag(value)
                    }
                }
                Toggle(tr("planner.blockedOnly"), isOn: $filters.blockedOnly)

                if filters.activeCount > 0 {
                    Button(tr("planner.clearFilters"), role: .destructive) {
                        filters = BoardFilters.empty
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("planner.filters"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.done")) { dismiss() }
                }
            }
        }
    }
}

// MARK: - Archive

struct ArchiveSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var kind: TodoKind
    @State private var undo: UndoState?
    @State private var deleteTarget: TodoItem?
    @State private var confirmEmpty = false

    private let autoOptions: [Int] = [0, 7, 14, 30, 90]

    init(initialKind: TodoKind) {
        _kind = State(initialValue: initialKind)
    }

    private var items: [TodoItem] { TodoView.archivedOf(store.todos, kind: kind) }
    private var counts: (task: Int, appointment: Int) {
        (TodoView.archivedOf(store.todos, kind: .task).count, TodoView.archivedOf(store.todos, kind: .appointment).count)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: Spacing.md, pinnedViews: [.sectionHeaders]) {
                    Picker(tr("planner.archive"), selection: $kind) {
                        Text("\(tr("planner.tabTasks")) \(counts.task)").tag(TodoKind.task)
                        Text("\(tr("planner.tabAppointments")) \(counts.appointment)").tag(TodoKind.appointment)
                    }
                    .pickerStyle(.segmented)

                    Text(trf("planner.archiveSub", items.count))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)

                    if items.isEmpty {
                        EmptyStateView(
                            verbatimTitle: tr("planner.archiveEmptyTitle"),
                            verbatimMessage: tr("planner.archiveEmptyDesc"),
                            systemImage: "tray"
                        )
                    } else {
                        ForEach(TodoView.archiveGroups(items)) { group in
                            Section {
                                ForEach(group.items) { item in
                                    row(item)
                                }
                            } header: {
                                Text(group.label.isEmpty ? tr("planner.noDate") : group.label)
                                    .font(Typo.headline)
                                    .foregroundStyle(Theme.textPrimary)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .padding(.vertical, Spacing.xs)
                                    .background(.ultraThinMaterial)
                                    .accessibilityAddTraits(.isHeader)
                            }
                        }
                    }

                    autoArchiveBlock
                }
                .padding(Spacing.lg)
            }
            .background(AppBackground())
            .navigationTitle(kind == .task ? tr("planner.archiveTitleTask") : tr("planner.archiveTitleAppt"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
            .undoBanner($undo)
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
                        store.removeTodos(ids: [target.id])
                    }
                    deleteTarget = nil
                }
                Button(tr("common.cancel"), role: .cancel) { deleteTarget = nil }
            } message: {
                Text(trf("planner.deleteConfirm", deleteTarget?.name ?? ""))
            }
            .confirmationDialog(tr("planner.emptyArchive"), isPresented: $confirmEmpty, titleVisibility: .visible) {
                Button(tr("planner.emptyArchive"), role: .destructive) {
                    store.removeTodos(ids: items.map { $0.id })
                }
                Button(tr("common.cancel"), role: .cancel) {}
            } message: {
                Text(trf("planner.emptyArchiveConfirm", items.count))
            }
        }
    }

    private func row(_ item: TodoItem) -> some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Text(item.name)
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(2)
            let completed = ScreenDates.timestampText(item.completedAt)
            let archived = ScreenDates.timestampText(item.archivedAt)
            let parts: [String?] = [
                completed.isEmpty ? nil : trf("planner.completedOn", completed),
                archived.isEmpty ? nil : trf("planner.archivedOn", archived),
            ]
            Text(parts.compactMap { $0 }.joined(separator: " / "))
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
            if item.isAppointment, !PlannerLabels.dateText(item).isEmpty {
                Chip(text: PlannerLabels.dateText(item), systemImage: "calendar", tone: Theme.brand)
            }
            HStack(spacing: Spacing.sm) {
                Button {
                    let snapshot = store.todos
                    store.restore(ids: [item.id])
                    Haptics.success()
                    undo = UndoState(message: tr("planner.restored"), snapshot: snapshot)
                } label: {
                    Label(tr("planner.restore"), systemImage: "arrow.uturn.backward")
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.secondary)
                .accessibilityLabel(Text(trf("planner.restoreAria", item.name)))

                Button(role: .destructive) {
                    deleteTarget = item
                } label: {
                    Label(tr("common.delete"), systemImage: "trash")
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.secondary)
                .foregroundStyle(Theme.danger)
                .accessibilityLabel(Text(trf("planner.deleteAria", item.name)))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard(padding: Spacing.md)
    }

    private var autoArchiveBlock: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            ScreenSectionTitle(tr("planner.autoArchive"))
            Picker(tr("planner.autoArchive"), selection: Binding<Int>(
                get: { store.settings.plannerAutoArchiveDays ?? 0 },
                set: { store.setAutoArchiveDays($0) }
            )) {
                ForEach(autoOptions, id: \.self) { days in
                    Text(days == 0 ? tr("planner.autoOff") : trf("planner.autoDays", days)).tag(days)
                }
            }
            .pickerStyle(.segmented)
            Text(tr("planner.autoArchiveHint"))
                .font(Typo.caption)
                .foregroundStyle(Theme.textMuted)
            Button(role: .destructive) {
                confirmEmpty = true
            } label: {
                Text(tr("planner.emptyArchive"))
                    .frame(minHeight: 44)
            }
            .disabled(items.isEmpty)
        }
        .glassCard()
    }
}
