import XCTest
@testable import OlaiCore

// Mirrors client/src/utils/todoView.test.ts and the title cases of validation.test.ts.

private func todo(
    _ id: String = "x",
    name: String = "n",
    priority: String = "low",
    status: String = "yet to start",
    category: String? = nil,
    appointment: Bool = false,
    date: String? = nil,
    time: String? = nil,
    due: String? = nil,
    completedAt: String? = nil,
    archivedAt: String? = nil
) -> TodoItem {
    TodoItem(
        id: id, name: name, priority: priority, status: status, category: category, isAppointment: appointment,
        appointmentDate: date, appointmentTime: time, dueDate: due, completedAt: completedAt, archivedAt: archivedAt
    )
}

private func done(_ id: String = "x", appointment: Bool = false, completedAt: String? = nil, archivedAt: String? = nil) -> TodoItem {
    todo(id, status: "done", appointment: appointment, completedAt: completedAt, archivedAt: archivedAt)
}

// 20 December 2026, 10:00 UTC, built from the epoch day so no formatter is involved.
private let NOW = Date(timeIntervalSince1970: Double(LocalDate(year: 2026, month: 12, day: 20).epochDay) * 86400 + 10 * 3600)
private let NOW_STAMP = "2026-12-20T10:00:00.000Z"

private func ids(_ items: [TodoItem]?) -> [String] { (items ?? []).map { $0.id } }

final class TodoLaneTests: XCTestCase {
    private let today = LocalDate(year: 2026, month: 12, day: 20)

    func testNextDaysAndAppointmentsOnDay() {
        XCTAssertEqual(TodoView.nextDays(count: 3, from: LocalDate(year: 2026, month: 12, day: 30)), ["2026-12-30", "2026-12-31", "2027-01-01"])
        XCTAssertEqual(TodoView.nextDays(count: 0, from: today), [])
        let appts = [todo("a", date: "2026-05-01"), todo("b", date: "2026-05-02"), todo("c")]
        XCTAssertEqual(ids(TodoView.appointmentsOnDay(appts, isoDay: "2026-05-02")), ["b"])
    }

    func testEveryStatusMapsToOneLane() {
        let statuses: [TodoStatus] = [.yetToStart, .inProgress, .blocked, .done]
        XCTAssertEqual(statuses.map { TodoView.column(of: $0) }, [.planned, .progress, .progress, .done])
        XCTAssertEqual(BoardColumn.allCases, [.planned, .progress, .done])
    }

    func testStatusForLaneKeepsBlockedInProgressLane() {
        XCTAssertEqual(TodoView.status(for: .planned, current: .blocked), .yetToStart)
        XCTAssertEqual(TodoView.status(for: .progress), .inProgress)
        XCTAssertEqual(TodoView.status(for: .progress, current: .blocked), .blocked)
        XCTAssertEqual(TodoView.status(for: .progress, current: .done), .inProgress)
        XCTAssertEqual(TodoView.status(for: .done, current: .blocked), .done)
    }

    func testStepStopsAtEndsAndRingWraps() {
        XCTAssertEqual(TodoView.stepColumn(.planned, direction: 1), .progress)
        XCTAssertNil(TodoView.stepColumn(.planned, direction: -1))
        XCTAssertNil(TodoView.stepColumn(.done, direction: 1))
        XCTAssertEqual(TodoView.stepColumn(.done, direction: -1), .progress)
        XCTAssertEqual(BoardColumn.allCases.map { TodoView.nextForRing($0) }, [.progress, .done, .planned])
    }

    func testMoveIsImmutableAndRoundTrips() {
        let list = [todo("a"), todo("b", status: "blocked")]
        let moved = TodoView.moveTodo(list, id: "a", to: .done)
        XCTAssertEqual(moved[0].status, "done")
        XCTAssertEqual(list[0].status, "yet to start")
        XCTAssertEqual(TodoView.moveTodo(moved, id: "a", to: .planned)[0].status, "yet to start")
    }

    func testMoveReturnsSameArrayWhenNothingChanges() {
        let list = [todo("a", status: "blocked")]
        XCTAssertEqual(TodoView.moveTodo(list, id: "a", to: .progress), list)
        XCTAssertEqual(TodoView.moveTodo(list, id: "zzz", to: .done), list)
    }

    func testBlockedCardMovedOutAndBackIsInProgress() {
        let list = [todo("a", status: "blocked")]
        let there = TodoView.moveTodo(list, id: "a", to: .done)
        XCTAssertEqual(there[0].status, "done")
        XCTAssertEqual(TodoView.moveTodo(there, id: "a", to: .progress)[0].status, "in progress")
    }

    func testToggleBlocked() {
        XCTAssertEqual(TodoView.toggleBlocked([todo("a")], id: "a")[0].status, "blocked")
        XCTAssertEqual(TodoView.toggleBlocked([todo("a", status: "in progress")], id: "a")[0].status, "blocked")
        XCTAssertEqual(TodoView.toggleBlocked([todo("a", status: "blocked")], id: "a")[0].status, "in progress")
        let finished = [todo("a", status: "done")]
        XCTAssertEqual(TodoView.toggleBlocked(finished, id: "a"), finished)
        XCTAssertEqual(TodoView.toggleBlocked(finished, id: "missing"), finished)
    }

    func testSortTasksBlockedThenPriorityDueName() {
        let sorted = TodoView.sortForColumn([
            todo("low", name: "a", priority: "low"),
            todo("highLate", name: "b", priority: "high", due: "2026-12-30"),
            todo("highSoon", name: "c", priority: "high", due: "2026-12-21"),
            todo("highNone", name: "a", priority: "high"),
            todo("blk", name: "z", priority: "low", status: "blocked"),
        ], kind: .task)
        XCTAssertEqual(ids(sorted), ["blk", "highSoon", "highLate", "highNone", "low"])
    }

    func testSortAppointmentsByDateThenTimeUndatedLastBlockedFirst() {
        let sorted = TodoView.sortForColumn([
            todo("none", appointment: true),
            todo("late", appointment: true, date: "2026-12-22", time: "08:00"),
            todo("earlyPm", appointment: true, date: "2026-12-21", time: "15:00"),
            todo("earlyAm", appointment: true, date: "2026-12-21", time: "09:00"),
            todo("earlyNoTime", appointment: true, date: "2026-12-21"),
            todo("blk", status: "blocked", appointment: true, date: "2027-01-01"),
        ], kind: .appointment)
        XCTAssertEqual(ids(sorted), ["blk", "earlyAm", "earlyPm", "earlyNoTime", "late", "none"])
    }

    private let mixed = [
        todo("t1", priority: "high", category: "Home"),
        todo("t2", status: "blocked", category: "Work"),
        todo("t3", status: "in progress"),
        todo("t4", priority: "high", status: "done"),
        todo("a1", appointment: true, date: "2026-12-21T09:00:00", time: "09:00"),
        todo("a2", status: "done", appointment: true, date: "2026-12-22"),
    ]

    func testSplitsOneKindIntoLanes() {
        let c = TodoView.boardColumns(mixed, kind: .task, filters: .empty)
        XCTAssertEqual(ids(c[.planned]), ["t1"])
        XCTAssertEqual(ids(c[.progress]), ["t2", "t3"])
        XCTAssertEqual(ids(c[.done]), ["t4"])
        XCTAssertEqual(ids(TodoView.boardColumns(mixed, kind: .appointment, filters: .empty)[.done]), ["a2"])
    }

    func testFiltersByPriorityCategoryBlockedAndDay() {
        let high = TodoView.boardColumns(mixed, kind: .task, filters: BoardFilters(priority: .high))
        XCTAssertEqual(ids(high[.planned]), ["t1"])
        XCTAssertEqual(ids(high[.progress]), [])
        XCTAssertEqual(ids(TodoView.boardColumns(mixed, kind: .task, filters: BoardFilters(category: "Work"))[.progress]), ["t2"])
        XCTAssertEqual(ids(TodoView.boardColumns(mixed, kind: .task, filters: BoardFilters(category: "General"))[.progress]), ["t3"])
        XCTAssertEqual(ids(TodoView.boardColumns(mixed, kind: .task, filters: BoardFilters(blockedOnly: true))[.progress]), ["t2"])
        let day = TodoView.boardColumns(mixed, kind: .appointment, filters: BoardFilters(day: "2026-12-21"))
        XCTAssertEqual(ids((day[.planned] ?? []) + (day[.progress] ?? []) + (day[.done] ?? [])), ["a1"])
    }

    func testActiveFilterCount() {
        XCTAssertEqual(BoardFilters.empty.activeCount, 0)
        XCTAssertEqual(BoardFilters(priority: .low, category: "x", blockedOnly: true, day: "2026-12-21").activeCount, 4)
    }

    func testDueStateAroundMidnight() {
        let t = todo("t", due: "2026-12-21")
        XCTAssertEqual(TodoView.dueState(t, today: LocalDate(year: 2026, month: 12, day: 20)), .tomorrow)
        XCTAssertEqual(TodoView.dueState(t, today: LocalDate(year: 2026, month: 12, day: 21)), .today)
        XCTAssertEqual(TodoView.dueState(todo("t", due: "2026-12-20"), today: LocalDate(year: 2026, month: 12, day: 21)), .overdue)
        XCTAssertEqual(TodoView.dueState(todo("t", due: "2026-12-26"), today: today), .week)
        XCTAssertEqual(TodoView.dueState(todo("t", due: "2027-02-01"), today: today), .later)
    }

    func testDueStateNoneForUndatedOrDoneAndAppointmentsUseAppointmentDate() {
        XCTAssertEqual(TodoView.dueState(todo(), today: today), DueState.none)
        XCTAssertEqual(TodoView.dueState(todo(status: "done", due: "2026-12-01"), today: today), DueState.none)
        XCTAssertEqual(TodoView.dueState(todo(appointment: true, date: "2026-12-19T09:00:00", due: "2030-01-01"), today: today), .overdue)
        XCTAssertEqual(TodoView.dueState(todo(appointment: true), today: today), DueState.none)
    }
}

final class TodoArchiveTests: XCTestCase {
    func testIsArchivedNeedsArchivedAtAndDone() {
        XCTAssertTrue(TodoView.isArchived(done(archivedAt: "2026-12-01T00:00:00Z")))
        XCTAssertFalse(TodoView.isArchived(done()))
        XCTAssertFalse(TodoView.isArchived(todo(archivedAt: "2026-12-01T00:00:00Z"))) // a stray flag never hides an open task
    }

    func testActiveTodosDropsArchivedOnly() {
        let list = [todo("a"), done("b"), done("c", archivedAt: "2026-12-01T00:00:00Z"), todo("d", archivedAt: "2026-12-01T00:00:00Z")]
        XCTAssertEqual(ids(TodoView.activeTodos(list)), ["a", "b", "d"])
    }

    func testArchivedOfOneKindNewestFirst() {
        let list = [
            done("old", archivedAt: "2026-10-01T00:00:00Z"),
            done("new", archivedAt: "2026-12-01T00:00:00Z"),
            done("appt", appointment: true, archivedAt: "2026-11-01T00:00:00Z"),
            done("plain"),
        ]
        XCTAssertEqual(ids(TodoView.archivedOf(list, kind: .task)), ["new", "old"])
        XCTAssertEqual(ids(TodoView.archivedOf(list, kind: .appointment)), ["appt"])
    }

    func testArchiveItemsStampsDoneItemsOnly() {
        let list = [done("a"), todo("b"), done("c", archivedAt: "2026-01-01T00:00:00Z")]
        let next = TodoView.archiveItems(list, ids: ["a", "b", "c", "zzz"], now: NOW)
        XCTAssertNotEqual(next, list)
        XCTAssertEqual(next[0].archivedAt, NOW_STAMP)
        XCTAssertNil(next[1].archivedAt) // not done: cannot be archived
        XCTAssertEqual(next[2].archivedAt, "2026-01-01T00:00:00Z") // keeps its original stamp
        XCTAssertNil(list[0].archivedAt) // immutable
        XCTAssertEqual(TodoView.archiveItems(list, ids: ["b"], now: NOW), list)
        XCTAssertEqual(TodoView.archiveItems(list, ids: [], now: NOW), list)
    }

    // Restore clears archivedAt, keeps done and sets completedAt to now (fresh grace period).
    func testRestoreClearsArchivedAtAndStampsCompletedAtNow() {
        let list = [done("a", completedAt: "2025-12-31T00:00:00Z", archivedAt: "2026-01-01T00:00:00Z"), done("b")]
        let next = TodoView.restoreItems(list, ids: ["a", "b"], now: NOW)
        XCTAssertNil(next[0].archivedAt)
        XCTAssertEqual(next[0].status, "done")
        XCTAssertEqual(next[0].completedAt, NOW_STAMP)
        XCTAssertEqual(next[1], list[1])
        XCTAssertEqual(TodoView.restoreItems(list, ids: ["b"], now: NOW), list)
    }

    func testRestoreThenSweepReturnsNoIds() {
        let old = "2026-09-21T10:00:00.000Z" // 90 days before NOW
        let list = [done("a", completedAt: old, archivedAt: old)]
        let restored = TodoView.restoreItems(list, ids: ["a"], now: NOW)
        XCTAssertEqual(restored.count, 1)
        XCTAssertEqual(TodoView.autoArchiveIds(restored, now: NOW, days: 30), [])
        XCTAssertEqual(ids(TodoView.autoArchive(restored, now: NOW, days: 30)), ["a"])
        XCTAssertNil(TodoView.autoArchive(restored, now: NOW, days: 30)[0].archivedAt)
    }

    func testRemoveItemsByIdKeepsArrayWhenNoMatch() {
        let list = [todo("a"), todo("b")]
        XCTAssertEqual(ids(TodoView.removeItems(list, ids: ["a"])), ["b"])
        XCTAssertEqual(TodoView.removeItems(list, ids: ["nope"]), list)
    }

    func testWithStatusRoundTrip() {
        let finished = TodoView.withStatus(todo("a"), status: .done, now: NOW)
        XCTAssertEqual(finished.status, "done")
        XCTAssertEqual(finished.completedAt, NOW_STAMP)

        var archived = finished
        archived.archivedAt = "2026-12-21T00:00:00Z"
        let later = Date(timeIntervalSince1970: NOW.timeIntervalSince1970 + 12 * 86400)
        XCTAssertEqual(TodoView.withStatus(archived, status: .done, now: later).completedAt, NOW_STAMP) // an existing stamp is kept

        let reopened = TodoView.withStatus(archived, status: .inProgress, now: NOW)
        XCTAssertEqual(reopened.status, "in progress")
        XCTAssertNil(reopened.completedAt)
        XCTAssertNil(reopened.archivedAt)
    }

    func testMoveStampsCompletedAtOnlyWhenGivenNow() {
        let list = [todo("a")]
        let doneList = TodoView.moveTodo(list, id: "a", to: .done, now: NOW)
        XCTAssertEqual(doneList[0].completedAt, NOW_STAMP)
        let back = TodoView.moveTodo(doneList, id: "a", to: .planned, now: NOW)
        XCTAssertEqual(back[0].status, "yet to start")
        XCTAssertNil(back[0].completedAt)
        XCTAssertNil(TodoView.moveTodo(list, id: "a", to: .done)[0].completedAt)
    }

    func testAutoArchiveSweepsOldCompletedNeverLegacy() {
        let list = [
            done("old", completedAt: "2026-11-10T10:00:00.000Z"), // 40 days
            done("edge", completedAt: "2026-11-20T10:00:00.000Z"), // exactly 30 days
            done("fresh", completedAt: "2026-12-15T10:00:00.000Z"), // 5 days
            done("legacy"),
            done("already", completedAt: "2026-09-21T10:00:00.000Z", archivedAt: "2026-12-19T10:00:00.000Z"),
            todo("open", completedAt: "2026-09-21T10:00:00.000Z"),
        ]
        XCTAssertEqual(TodoView.autoArchiveIds(list, now: NOW, days: 30), ["old", "edge"])
        XCTAssertEqual(TodoView.autoArchiveIds(list, now: NOW, days: 0), [])
        XCTAssertEqual(TodoView.autoArchiveIds(list, now: NOW, days: -3), [])

        let swept = TodoView.autoArchive(list, now: NOW, days: 30)
        XCTAssertEqual(swept[0].archivedAt, NOW_STAMP)
        XCTAssertEqual(swept[1].archivedAt, NOW_STAMP)
        XCTAssertNil(swept[2].archivedAt)
        XCTAssertNil(swept[3].archivedAt)
        XCTAssertEqual(swept[4].archivedAt, "2026-12-19T10:00:00.000Z")
        XCTAssertEqual(TodoView.autoArchive(list, now: NOW, days: 0), list)
    }

    func testArchiveGroupsByMonthNewestFirst() {
        let items = [
            done("a", archivedAt: "2026-12-05T12:00:00.000Z"),
            done("b", archivedAt: "2026-11-20T12:00:00.000Z"),
            done("c", archivedAt: "2026-12-18T12:00:00.000Z"),
            done("d"),
        ]
        let en = TodoView.archiveGroups(items, locale: Locale(identifier: "en_US"), calendar: utcCalendar())
        XCTAssertEqual(en.map { $0.key }, ["2026-12", "2026-11", "0000-00"])
        XCTAssertEqual(ids(en[0].items), ["a", "c"])
        XCTAssertEqual(en[0].label, "December 2026")
        XCTAssertEqual(en[2].label, "")
        let fr = TodoView.archiveGroups(items, locale: Locale(identifier: "fr_FR"), calendar: utcCalendar())
        XCTAssertNotEqual(fr[0].label, en[0].label)
        XCTAssertEqual(fr[0].label.lowercased(), "d\u{00E9}cembre 2026")
    }

    func testBoardColumnsLeaveArchivedItemsOut() {
        let list = [done("a"), done("b", archivedAt: "2026-12-01T00:00:00Z"), todo("c")]
        let cols = TodoView.boardColumns(list, kind: .task, filters: .empty)
        XCTAssertEqual(ids(cols[.done]), ["a"])
        XCTAssertEqual(ids(cols[.planned]), ["c"])
    }
}

final class TodoTitleValidationTests: XCTestCase {
    func testTaskNameAccepts() {
        let good = [
            "Buy groceries", "Task 1", "Call school at 5", "Pick up order #12, bring ID",
            "Mom's gift: 50% off (a+b) & c/d @home - ok; yes!?.",
            "\u{0938}\u{094D}\u{0915}\u{0942}\u{0932} \u{0915}\u{094B} \u{0915}\u{0949}\u{0932} \u{0915}\u{0930}\u{0947}\u{0902} 5",
            "Caf\u{00E9} d\u{00E9}j\u{00E0} vu",
        ]
        for value in good {
            XCTAssertTrue(TodoView.validateTaskName(value).isValid, value)
        }
    }

    func testTaskNameRejects() {
        XCTAssertFalse(TodoView.validateTaskName("").isValid)
        XCTAssertFalse(TodoView.validateTaskName("A").isValid)
        let bad = ["   ", "a<b>c", "<script>x</script>", "Bad\u{0000}name", "Tab\tbreak\u{0007}", "Buy $ {x} [y] = z"]
        for value in bad {
            XCTAssertFalse(TodoView.validateTaskName(value).isValid, value)
        }
        XCTAssertFalse(TodoView.validateTaskName(String(repeating: "A", count: 201)).isValid)
        XCTAssertTrue(TodoView.validateTaskName(String(repeating: "A", count: 200)).isValid)
        XCTAssertNotNil(TodoView.validateTaskName("").error)
        XCTAssertNil(TodoView.validateTaskName("Buy groceries").error)
    }

    func testAppointmentTitle() {
        XCTAssertTrue(TodoView.validateAppointmentTitle("Doctor visit").isValid)
        XCTAssertTrue(TodoView.validateAppointmentTitle("Meeting 1").isValid)
        XCTAssertTrue(TodoView.validateAppointmentTitle("Dentist @ 10:30, Dr. O'Neil (Brussels)").isValid)
        XCTAssertFalse(TodoView.validateAppointmentTitle("").isValid)
        XCTAssertFalse(TodoView.validateAppointmentTitle("A").isValid)
        for value in ["   ", "a<b", "x>y", "Bad\u{0000}title"] {
            XCTAssertFalse(TodoView.validateAppointmentTitle(value).isValid, value)
        }
        XCTAssertFalse(TodoView.validateAppointmentTitle(String(repeating: "A", count: 201)).isValid)
    }

    func testNoteTitleUsesTheSameRules() {
        XCTAssertTrue(TodoView.validateNoteTitle("Shopping list").isValid)
        XCTAssertFalse(TodoView.validateNoteTitle("").isValid)
        XCTAssertFalse(TodoView.validateNoteTitle("a<b").isValid)
        XCTAssertFalse(TodoView.validateNoteTitle("A").isValid)
    }
}
