import Foundation

// Port of client/src/utils/todoView.ts (Planner board, archive, due states) and the title rules of
// client/src/utils/validation.ts. Dates of items are read as calendar days (`YYYY-MM-DD` prefix).

public enum BoardColumn: String, CaseIterable, Sendable {
    case planned
    case progress
    case done
}

public enum DueState: String, Sendable {
    case overdue
    case today
    case tomorrow
    case week
    case later
    case none
}

public enum TodoKind: String, Sendable {
    case task
    case appointment
}

public struct BoardFilters: Equatable, Sendable {
    /// nil = all priorities.
    public var priority: TodoPriority?
    /// "" = any.
    public var category: String
    public var blockedOnly: Bool
    /// YYYY-MM-DD, the appointments strip.
    public var day: String?

    public init(priority: TodoPriority? = nil, category: String = "", blockedOnly: Bool = false, day: String? = nil) {
        self.priority = priority
        self.category = category
        self.blockedOnly = blockedOnly
        self.day = day
    }

    public static let empty = BoardFilters()

    public var activeCount: Int {
        (priority != nil ? 1 : 0) + (category.isEmpty ? 0 : 1) + (blockedOnly ? 1 : 0) + (day != nil ? 1 : 0)
    }
}

public struct ArchiveGroup: Equatable, Identifiable, Sendable {
    /// "YYYY-MM" of `archivedAt`, or "0000-00" when unreadable.
    public var key: String
    /// Localised month and year; empty for "0000-00".
    public var label: String
    public var items: [TodoItem]

    public var id: String { key }
}

public struct ValidationResult: Equatable, Sendable {
    public var isValid: Bool
    public var error: String?

    public static let valid = ValidationResult(isValid: true, error: nil)

    public static func invalid(_ message: String) -> ValidationResult {
        ValidationResult(isValid: false, error: message)
    }
}

public enum TodoView {
    // MARK: Lanes

    /// Lane of a stored status: blocked lives in the In progress lane (shown with a chip).
    public static func column(of status: TodoStatus) -> BoardColumn {
        switch status {
        case .done: return .done
        case .inProgress, .blocked: return .progress
        case .yetToStart: return .planned
        }
    }

    /// Stored status for a lane; staying in the progress lane keeps `blocked`.
    public static func status(for column: BoardColumn, current: TodoStatus? = nil) -> TodoStatus {
        switch column {
        case .planned: return .yetToStart
        case .done: return .done
        case .progress: return current == .blocked ? .blocked : .inProgress
        }
    }

    /// One lane left (-1) or right (+1); nil past either end (the keyboard shortcut does not wrap).
    public static func stepColumn(_ column: BoardColumn, direction: Int) -> BoardColumn? {
        let all = BoardColumn.allCases
        guard let index = all.firstIndex(of: column) else { return nil }
        let next = index + direction
        if next < 0 || next >= all.count { return nil }
        return all[next]
    }

    /// The status ring cycles planned -> progress -> done -> planned.
    public static func nextForRing(_ column: BoardColumn) -> BoardColumn {
        let all = BoardColumn.allCases
        guard let index = all.firstIndex(of: column) else { return .planned }
        return all[(index + 1) % all.count]
    }

    // MARK: Archive

    /// Archived = has `archivedAt` AND is done; a stray flag on an open item is ignored.
    public static func isArchived(_ item: TodoItem) -> Bool {
        guard let stamp = item.archivedAt, !stamp.isEmpty else { return false }
        return item.status == TodoStatus.done.rawValue
    }

    public static func activeTodos(_ todos: [TodoItem]) -> [TodoItem] {
        todos.filter { !isArchived($0) }
    }

    /// Archived items of one kind, newest archive first.
    public static func archivedOf(_ todos: [TodoItem], kind: TodoKind) -> [TodoItem] {
        let wantAppointment = kind == .appointment
        let matching = todos.filter { isArchived($0) && $0.isAppointment == wantAppointment }
        return StableSort.sorted(matching) { a, b in
            (a.archivedAt ?? "") > (b.archivedAt ?? "")
        }
    }

    /// Stamps `archivedAt` on done, not yet archived items with these ids. Returns the same array when nothing changes.
    public static func archiveItems(_ todos: [TodoItem], ids: [String], now: Date) -> [TodoItem] {
        let wanted = Set(ids)
        let stamp = ISOTimestamp.string(now)
        var changed = false
        var next = todos
        for index in next.indices {
            let item = next[index]
            if !wanted.contains(item.id) || item.status != TodoStatus.done.rawValue || !(item.archivedAt ?? "").isEmpty { continue }
            next[index].archivedAt = stamp
            changed = true
        }
        return changed ? next : todos
    }

    /// Clears `archivedAt`; the item reappears in Completed with `completedAt` reset to `now` (a fresh grace
    /// period, so the sweep does not re-archive it).
    public static func restoreItems(_ todos: [TodoItem], ids: [String], now: Date) -> [TodoItem] {
        let wanted = Set(ids)
        let stamp = ISOTimestamp.string(now)
        var changed = false
        var next = todos
        for index in next.indices {
            let item = next[index]
            if !wanted.contains(item.id) || (item.archivedAt ?? "").isEmpty { continue }
            next[index].archivedAt = nil
            next[index].completedAt = stamp
            changed = true
        }
        return changed ? next : todos
    }

    /// Removes the items with these ids (delete, and the undo of an add).
    public static func removeItems(_ todos: [TodoItem], ids: [String]) -> [TodoItem] {
        let wanted = Set(ids)
        if !todos.contains(where: { wanted.contains($0.id) }) { return todos }
        return todos.filter { !wanted.contains($0.id) }
    }

    /// The item with a new status: entering done stamps `completedAt` (an existing stamp is kept), leaving done
    /// clears both stamps.
    public static func withStatus(_ item: TodoItem, status: TodoStatus, now: Date) -> TodoItem {
        var copy = item
        copy.status = status.rawValue
        if status == .done {
            if (copy.completedAt ?? "").isEmpty { copy.completedAt = ISOTimestamp.string(now) }
        } else {
            copy.completedAt = nil
            copy.archivedAt = nil
        }
        return copy
    }

    /// Done, not archived items whose `completedAt` is at least `days` old. Legacy items without `completedAt`
    /// are never swept.
    public static func autoArchiveIds(_ todos: [TodoItem], now: Date, days: Int) -> [String] {
        if days <= 0 { return [] }
        let cutoff = now.timeIntervalSince1970 - Double(days) * 86_400
        var ids: [String] = []
        for item in todos {
            guard item.status == TodoStatus.done.rawValue, (item.archivedAt ?? "").isEmpty,
                  let stamp = item.completedAt, let when = ISOTimestamp.date(stamp) else { continue }
            if when.timeIntervalSince1970 <= cutoff { ids.append(item.id) }
        }
        return ids
    }

    /// Archives everything `autoArchiveIds` selects (the sweep run when the Planner opens).
    public static func autoArchive(_ todos: [TodoItem], now: Date, days: Int) -> [TodoItem] {
        archiveItems(todos, ids: autoArchiveIds(todos, now: now, days: days), now: now)
    }

    /// Archived items grouped by the month of `archivedAt`, newest month first.
    public static func archiveGroups(_ items: [TodoItem], locale: Locale = .current, calendar: Calendar = .current) -> [ArchiveGroup] {
        var order: [String] = []
        var map: [String: [TodoItem]] = [:]
        for item in items {
            var key = "0000-00"
            if let stamp = item.archivedAt, let when = ISOTimestamp.date(stamp) {
                key = YearMonth(date: when, calendar: calendar).planKey
            }
            if map[key] == nil { order.append(key) }
            map[key, default: []].append(item)
        }
        let sortedKeys = order.sorted { $0 > $1 }
        return sortedKeys.map { key -> ArchiveGroup in
            var label = ""
            if key != "0000-00", let month = YearMonth(planKey: key) {
                label = month.displayName(locale: locale)
            }
            return ArchiveGroup(key: key, label: label, items: map[key] ?? [])
        }
    }

    // MARK: Moves

    /// Immutable move of one todo to a lane. Returns the same array when nothing changes. With `now`,
    /// completion stamps are kept in step.
    public static func moveTodo(_ todos: [TodoItem], id: String, to column: BoardColumn, now: Date? = nil) -> [TodoItem] {
        guard let index = todos.firstIndex(where: { $0.id == id }) else { return todos }
        let item = todos[index]
        let target = status(for: column, current: item.statusValue)
        if target.rawValue == item.status { return todos }
        var next = todos
        if let stamp = now {
            next[index] = withStatus(item, status: target, now: stamp)
        } else {
            next[index].status = target.rawValue
        }
        return next
    }

    /// Blocked -> in progress; planned or in progress -> blocked; done is left alone.
    public static func toggleBlocked(_ todos: [TodoItem], id: String) -> [TodoItem] {
        guard let index = todos.firstIndex(where: { $0.id == id }) else { return todos }
        let item = todos[index]
        if item.status == TodoStatus.done.rawValue { return todos }
        var next = todos
        next[index].status = item.status == TodoStatus.blocked.rawValue ? TodoStatus.inProgress.rawValue : TodoStatus.blocked.rawValue
        return next
    }

    // MARK: Board

    private static func appointmentDay(_ item: TodoItem) -> String {
        guard let raw = item.appointmentDate, let day = LocalDate(isoString: raw) else { return "" }
        return day.isoString
    }

    private static func taskDueKey(_ item: TodoItem) -> String {
        guard let due = item.dueDate, !due.isEmpty else { return "" }
        return String(due.prefix(10)) + " " + (item.dueTime ?? "")
    }

    /// Lane order without a persisted order field: blocked first, then (tasks) priority, due date, name;
    /// (appointments) date, time, undated last.
    public static func sortForColumn(_ items: [TodoItem], kind: TodoKind) -> [TodoItem] {
        StableSort.sorted(items) { a, b in
            let blockedA = a.status == TodoStatus.blocked.rawValue
            let blockedB = b.status == TodoStatus.blocked.rawValue
            if blockedA != blockedB { return blockedA }
            if kind == .appointment {
                let da = appointmentDay(a)
                let db = appointmentDay(b)
                if da != db {
                    if da.isEmpty { return false }
                    if db.isEmpty { return true }
                    return da < db
                }
                let ta = a.appointmentTime ?? ""
                let tb = b.appointmentTime ?? ""
                if ta != tb {
                    if ta.isEmpty { return false }
                    if tb.isEmpty { return true }
                    return ta < tb
                }
                return Collation.less(a.name, b.name)
            }
            let ra = a.priorityValue.rank
            let rb = b.priorityValue.rank
            if ra != rb { return ra < rb }
            let ka = taskDueKey(a)
            let kb = taskDueKey(b)
            if ka != kb {
                if ka.isEmpty { return false }
                if kb.isEmpty { return true }
                return ka < kb
            }
            return Collation.less(a.name, b.name)
        }
    }

    /// Items of one kind, filtered, folded into lanes and sorted. Archived items never appear.
    public static func boardColumns(_ items: [TodoItem], kind: TodoKind, filters: BoardFilters) -> [BoardColumn: [TodoItem]] {
        let wantAppointment = kind == .appointment
        var out: [BoardColumn: [TodoItem]] = [.planned: [], .progress: [], .done: []]
        for item in items {
            if isArchived(item) { continue }
            if item.isAppointment != wantAppointment { continue }
            if let priority = filters.priority, item.priorityValue != priority { continue }
            if !filters.category.isEmpty {
                let category = (item.category ?? "").isEmpty ? "General" : (item.category ?? "General")
                if category != filters.category { continue }
            }
            if filters.blockedOnly && item.status != TodoStatus.blocked.rawValue { continue }
            if let day = filters.day, appointmentDay(item) != day { continue }
            out[column(of: item.statusValue), default: []].append(item)
        }
        for lane in BoardColumn.allCases {
            out[lane] = sortForColumn(out[lane] ?? [], kind: kind)
        }
        return out
    }

    /// Where an item's date sits relative to `today` (appointmentDate for appointments, dueDate for tasks).
    /// Done = none.
    public static func dueState(_ item: TodoItem, today: LocalDate) -> DueState {
        if item.status == TodoStatus.done.rawValue { return .none }
        let raw = item.isAppointment ? item.appointmentDate : item.dueDate
        guard let text = raw, let day = LocalDate(isoString: text) else { return .none }
        let diff = today.days(until: day)
        if diff < 0 { return .overdue }
        if diff == 0 { return .today }
        if diff == 1 { return .tomorrow }
        return diff <= 7 ? .week : .later
    }

    /// ISO dates (YYYY-MM-DD) for `count` consecutive days starting at `from`.
    public static func nextDays(count: Int, from: LocalDate) -> [String] {
        if count <= 0 { return [] }
        return (0..<count).map { from.adding(days: $0).isoString }
    }

    public static func appointmentsOnDay(_ appointments: [TodoItem], isoDay: String) -> [TodoItem] {
        appointments.filter { appointmentDay($0) == isoDay }
    }

    // MARK: Title validation (validation.ts)

    /// Free-text titles (task, appointment, note): unicode letters/marks, digits, spaces and common punctuation.
    /// Rejects control characters and angle brackets so no markup can be entered.
    public static func validateTitleText(_ value: String) -> Bool {
        if value.isEmpty { return false }
        let punctuation: Set<Unicode.Scalar> = [
            ".", ",", "!", "?", "'", "\u{2019}", ":", ";", "/", "&", "#", "(", ")", "@", "+", "%", "-",
        ]
        for scalar in value.unicodeScalars {
            if scalar == "<" || scalar == ">" { return false }
            switch scalar.properties.generalCategory {
            case .control:
                return false
            case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
                 .nonspacingMark, .spacingMark, .enclosingMark, .decimalNumber:
                continue
            default:
                if CharacterSet.whitespaces.contains(scalar) || punctuation.contains(scalar) { continue }
                return false
            }
        }
        return true
    }

    private static func validateTitle(_ title: String, label: String, required: String) -> ValidationResult {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return .invalid(required) }
        let length = trimmed.utf16.count
        if length < 2 || length > 200 { return .invalid("\(label) must be 2-200 characters") }
        if !validateTitleText(trimmed) { return .invalid("\(label) contains invalid characters") }
        return .valid
    }

    public static func validateTaskName(_ name: String) -> ValidationResult {
        validateTitle(name, label: "Task name", required: "Task name is required")
    }

    public static func validateAppointmentTitle(_ title: String) -> ValidationResult {
        validateTitle(title, label: "Title", required: "Title is required")
    }

    public static func validateNoteTitle(_ title: String) -> ValidationResult {
        validateTitle(title, label: "Title", required: "Title is required")
    }
}
