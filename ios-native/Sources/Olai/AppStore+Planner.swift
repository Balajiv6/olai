import Foundation
import OlaiCore

/// Planner data on the shared store: tasks and appointments (`todos`) and notes (`notes`).
extension AppStore {
    // MARK: Tasks and appointments



    func setTodos(_ todos: [TodoItem]) {
        update { $0.todos = todos }
    }

    /// Adds a new item or replaces the one with the same id.
    func upsertTodo(_ item: TodoItem) {
        var list = todos
        if let index = list.firstIndex(where: { $0.id == item.id }) {
            list[index] = item
        } else {
            list.append(item)
        }
        setTodos(list)
    }

    func moveTodo(id: String, to column: BoardColumn, now: Date = Date()) {
        setTodos(TodoView.moveTodo(todos, id: id, to: column, now: now))
    }

    func toggleBlocked(id: String) {
        setTodos(TodoView.toggleBlocked(todos, id: id))
    }

    func archive(ids: [String], now: Date = Date()) {
        setTodos(TodoView.archiveItems(todos, ids: ids, now: now))
    }

    func restore(ids: [String], now: Date = Date()) {
        setTodos(TodoView.restoreItems(todos, ids: ids, now: now))
    }

    func removeTodos(ids: [String]) {
        setTodos(TodoView.removeItems(todos, ids: ids))
    }

    /// Archives completed items older than the auto-archive setting. Returns how many were archived.
    @discardableResult
    func runAutoArchive(now: Date = Date()) -> Int {
        let days = data.settings.plannerAutoArchiveDays ?? 0
        guard days > 0 else { return 0 }
        let ids = TodoView.autoArchiveIds(todos, now: now, days: days)
        guard !ids.isEmpty else { return 0 }
        archive(ids: ids, now: now)
        return ids.count
    }

    func setAutoArchiveDays(_ days: Int) {
        update { $0.settings.plannerAutoArchiveDays = days > 0 ? days : nil }
    }

    /// Categories offered for tasks (never empty).
    var todoCategories: [String] {
        let configured = data.settings.configDropdowns.todoCategories
        return configured.isEmpty ? ["General"] : configured
    }

    // MARK: Notes

    var plannerNotes: [NoteItem] {
        guard let value = data.extras["notes"], case .array(let items) = value else { return [] }
        var out: [NoteItem] = []
        for item in items {
            if case .object(let object) = item { out.append(NoteItem(raw: object)) }
        }
        return out
    }

    func setNotes(_ notes: [NoteItem]) {
        update { $0.extras["notes"] = .array(notes.map { JSONValue.object($0.raw) }) }
    }

    func upsertNote(_ note: NoteItem) {
        var list = plannerNotes
        if let index = list.firstIndex(where: { $0.id == note.id }) {
            list[index] = note
        } else {
            list.append(note)
        }
        setNotes(list)
    }

    func removeNote(id: String) {
        setNotes(plannerNotes.filter { $0.id != id })
    }

    /// Categories offered for notes (the settings list, or the defaults of the web app).
    var noteCategories: [String] {
        let configured = data.settings.configDropdowns.noteCategories
        return configured.isEmpty ? ["Travel", "Reference", "Important", "Procedures", "Other"] : configured
    }
}
