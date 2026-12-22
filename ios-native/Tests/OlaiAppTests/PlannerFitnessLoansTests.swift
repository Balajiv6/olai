import XCTest
import OlaiCore
@testable import Olai

/// App-level logic of the Loans, Planner and Fitness screens (the maths is tested in OlaiCoreTests).
final class PlannerFitnessLoansTests: XCTestCase {
    private func tx(_ type: String, _ amount: Double, _ date: String) -> JSONValue {
        .object(["type": .string(type), "amount": .number(amount), "date": .string(date), "status": .string("paid")])
    }

    func testPastTransactionsParseSkipsNonObjects() {
        let raw: JSONValue = .array([tx("Rent", 100, "2025-03-01"), .string("junk")])
        let parsed = PastTransactions.parse(raw)
        XCTAssertEqual(parsed.count, 1)
        XCTAssertEqual(PastTransactions.total(parsed), 100, accuracy: 0.001)
        XCTAssertTrue(PastTransactions.parse(nil).isEmpty)
    }

    func testPastTransactionsGroupByTypeSortsByTotalDescending() {
        let raw: JSONValue = .array([tx("A", 10, "2025-01-01"), tx("B", 50, "2024-01-01"), tx("A", 5, "2025-02-01")])
        let groups = PastTransactions.group(PastTransactions.parse(raw), mode: .type, noDateLabel: "No date", noTypeLabel: "No type")
        XCTAssertEqual(groups.map { $0.label }, ["B", "A"])
        XCTAssertEqual(groups[1].count, 2)
        XCTAssertEqual(groups[1].items.first?.date, "2025-02-01")
    }

    func testPastTransactionsGroupByYearPutsUndatedLast() {
        let raw: JSONValue = .array([tx("A", 1, "2023-05-05"), tx("B", 2, ""), tx("C", 3, "2024-05-05")])
        let groups = PastTransactions.group(PastTransactions.parse(raw), mode: .year, noDateLabel: "No date", noTypeLabel: "No type")
        XCTAssertEqual(groups.count, 3)
        XCTAssertEqual(groups.last?.key, "none")
        XCTAssertEqual(groups.first?.key, "2024")
    }

    func testNoteItemKeepsUnknownKeys() {
        var note = NoteItem(raw: ["id": .string("n1"), "title": .string("T"), "legacyFlag": .number(7)])
        XCTAssertEqual(note.id, "n1")
        XCTAssertEqual(note.title, "T")
        XCTAssertEqual(note.raw["legacyFlag"], .number(7))
        note.raw["title"] = .string("New")
        XCTAssertEqual(note.title, "New")
        XCTAssertEqual(note.raw["legacyFlag"], .number(7))
    }

    func testNoteItemNewIsUnpinnedWithTimestamps() {
        let note = NoteItem(id: "x", title: "a", content: "b", category: "Other")
        XCTAssertFalse(note.isPinned)
        XCTAssertFalse(note.createdAt.isEmpty)
        XCTAssertEqual(note.category, "Other")
    }

    func testNoteSortingPutsPinnedFirst() {
        let a = NoteItem(id: "a", title: "a", content: "", category: "Other", isPinned: false)
        let b = NoteItem(id: "b", title: "b", content: "", category: "Other", isPinned: true)
        XCTAssertEqual(NoteItem.sorted([a, b]).first?.id, "b")
    }
}
