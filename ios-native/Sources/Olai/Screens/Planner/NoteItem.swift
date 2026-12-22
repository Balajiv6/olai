import Foundation
import OlaiCore

/// A note of the Planner. The backup keeps notes as plain JSON (`notes`), so this wraps the raw object and edits
/// only the fields it knows: any other key a note carries survives an edit unchanged.
struct NoteItem: Identifiable, Equatable {
    var raw: [String: JSONValue]

    init(raw: [String: JSONValue]) {
        self.raw = raw
    }

    init(id: String, title: String, content: String, category: String, isPinned: Bool = false, now: Date = Date()) {
        let stamp = ISOTimestamp.string(now)
        raw = [
            "id": .string(id),
            "title": .string(title),
            "content": .string(content),
            "category": .string(category),
            "createdAt": .string(stamp),
            "updatedAt": .string(stamp),
            "isPinned": .bool(isPinned),
        ]
    }

    private func text(_ key: String) -> String {
        if let value = raw[key], case .string(let s) = value { return s }
        return ""
    }

    var id: String { text("id") }

    var title: String {
        get { text("title") }
        set { raw["title"] = .string(newValue) }
    }

    var content: String {
        get { text("content") }
        set { raw["content"] = .string(newValue) }
    }

    var category: String {
        get { text("category") }
        set { raw["category"] = .string(newValue) }
    }

    var createdAt: String { text("createdAt") }

    var updatedAt: String {
        get { text("updatedAt") }
        set { raw["updatedAt"] = .string(newValue) }
    }

    var isPinned: Bool {
        get {
            if let value = raw["isPinned"], case .bool(let b) = value { return b }
            return false
        }
        set { raw["isPinned"] = .bool(newValue) }
    }

    /// Pinned first, then most recently updated.
    static func sorted(_ notes: [NoteItem]) -> [NoteItem] {
        notes.enumerated().sorted { a, b in
            if a.element.isPinned != b.element.isPinned { return a.element.isPinned }
            if a.element.updatedAt != b.element.updatedAt { return a.element.updatedAt > b.element.updatedAt }
            return a.offset < b.offset
        }.map { $0.element }
    }

    /// Notes whose category and text match the filters ("" = any category, empty query = any text).
    static func filtered(_ notes: [NoteItem], category: String, query: String) -> [NoteItem] {
        let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return notes.filter { note in
            if !category.isEmpty && note.category != category { return false }
            if needle.isEmpty { return true }
            return note.title.lowercased().contains(needle) || note.content.lowercased().contains(needle)
        }
    }
}
