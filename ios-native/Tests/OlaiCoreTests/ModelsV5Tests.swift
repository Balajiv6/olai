import XCTest
@testable import OlaiCore

/// Models added for the v5 web redesign: todos, expense groups, loan closedOn, fitness and planner settings.
final class ModelsV5Tests: XCTestCase {
    private func decode<T: Decodable>(_ type: T.Type, _ json: String) throws -> T {
        try JSONDecoder().decode(type, from: Data(json.utf8))
    }

    private func object<T: Encodable>(_ value: T) throws -> [String: Any] {
        let data = try JSONEncoder().encode(value)
        let parsed = try JSONSerialization.jsonObject(with: data, options: [])
        return try XCTUnwrap(parsed as? [String: Any])
    }

    // MARK: TodoItem

    func testTodoDecodesNewFieldsAndKeepsUnknownKeys() throws {
        let todo = try decode(TodoItem.self, """
        {
          "id": "t1", "name": "Pay tax", "priority": "high", "status": "done", "isAppointment": false,
          "dueDate": "2026-12-31", "dueTime": "09:30",
          "completedAt": "2026-12-20T10:00:00.000Z", "archivedAt": "2026-12-21T10:00:00.000Z",
          "futureKey": { "a": [2, true, null] }
        }
        """)
        XCTAssertEqual(todo.dueDate, "2026-12-31")
        XCTAssertEqual(todo.dueTime, "09:30")
        XCTAssertEqual(todo.completedAt, "2026-12-20T10:00:00.000Z")
        XCTAssertEqual(todo.archivedAt, "2026-12-21T10:00:00.000Z")
        XCTAssertEqual(todo.statusValue, .done)
        XCTAssertEqual(todo.priorityValue, .high)
        XCTAssertNotNil(todo.extras["futureKey"])

        let encoded = try object(todo)
        XCTAssertNotNil(encoded["futureKey"])
        XCTAssertEqual(encoded["dueTime"] as? String, "09:30")
        XCTAssertNil(encoded["appointmentDate"])
        let again = try decode(TodoItem.self, String(data: JSONEncoder().encode(todo), encoding: .utf8) ?? "{}")
        XCTAssertEqual(again, todo)
    }

    func testTodoDecodingIsLenient() throws {
        let todo = try decode(TodoItem.self, #"{ "name": 5, "priority": null, "isAppointment": "yes", "notificationIds": "x" }"#)
        XCTAssertEqual(todo.name, "")
        XCTAssertEqual(todo.priority, "medium")
        XCTAssertEqual(todo.status, "yet to start")
        XCTAssertFalse(todo.isAppointment)
        XCTAssertNil(todo.notificationIds)
        XCTAssertEqual(todo.statusValue, .yetToStart)
    }

    func testUnknownStatusAndPriorityReadAsDefaults() throws {
        let todo = try decode(TodoItem.self, #"{ "id": "x", "status": "waiting", "priority": "urgent" }"#)
        XCTAssertEqual(todo.statusValue, .yetToStart)
        XCTAssertEqual(todo.priorityValue, .medium)
        // The raw strings survive an export.
        XCTAssertEqual(try object(todo)["status"] as? String, "waiting")
    }

    // MARK: Settings

    func testSettingsDecodeV5FieldsAndKeepUnknownKeys() throws {
        let settings = try decode(AppSettings.self, """
        {
          "eurToInrRate": 90, "displayCurrency": "EUR", "appName": "pocketpilot",
          "expenseGroups": [
            { "id": "monthly", "name": "Monthly", "nameKey": "k", "color": "a", "icon": "home", "order": 0, "dueDay": 12 },
            { "id": "other", "name": "Other", "color": "neutral", "icon": "wallet", "order": 1 }
          ],
          "expenseGroupsMigrated": true, "expenseDueDay": 15, "plannerAutoArchiveDays": 30,
          "fitness": {
            "profile": { "sex": "female", "birthDate": "1990-05-01", "heightCm": 165, "activity": "light" },
            "targets": { "stepsPerDay": 9000, "weightKg": 60, "paceKgPerWeek": 0.4, "waterMl": 2400, "extraTarget": 1 },
            "calories": { "mode": "manual", "manualKcal": 1800 },
            "glassMl": 300,
            "meals": [ { "id": "breakfast", "name": "Breakfast", "time": "08:00", "kcal": 500 } ],
            "reminders": { "master": true, "quiet": { "start": "22:00", "end": "07:00" }, "water": { "on": true, "intervalMin": 90, "start": "08:00", "end": "20:00" } }
          },
          "somethingNew": { "x": 1 }
        }
        """)
        XCTAssertEqual(settings.expenseGroups?.count, 2)
        XCTAssertEqual(settings.expenseGroups?.first?.dueDay, 12)
        XCTAssertEqual(settings.expenseGroups?.first?.nameKey, "k")
        XCTAssertNil(settings.expenseGroups?.last?.dueDay)
        XCTAssertEqual(settings.expenseGroupsMigrated, true)
        XCTAssertEqual(settings.expenseDueDay, 15)
        XCTAssertEqual(settings.plannerAutoArchiveDays, 30)
        XCTAssertEqual(settings.fitness?.profile?.sex, "female")
        XCTAssertEqual(settings.fitness?.targets?.stepsPerDay, 9000)
        XCTAssertEqual(settings.fitness?.targets?.waterMl, 2400)
        XCTAssertEqual(settings.fitness?.calories?.mode, "manual")
        XCTAssertEqual(settings.fitness?.glassMl, 300)
        XCTAssertEqual(settings.fitness?.meals?.first?.kcal, 500)
        XCTAssertEqual(settings.fitness?.reminders?.master, true)
        XCTAssertEqual(settings.fitness?.reminders?.water?.intervalMin, 90)
        XCTAssertNil(settings.fitness?.reminders?.stand)
        XCTAssertNotNil(settings.extras["somethingNew"])
        XCTAssertNotNil(settings.fitness?.targets?.extras["extraTarget"])

        let encoded = try object(settings)
        XCTAssertNotNil(encoded["somethingNew"])
        let fitness = try XCTUnwrap(encoded["fitness"] as? [String: Any])
        let targets = try XCTUnwrap(fitness["targets"] as? [String: Any])
        XCTAssertNotNil(targets["extraTarget"])
        XCTAssertEqual(encoded["plannerAutoArchiveDays"] as? Int, 30)

        let roundTripped = try decode(AppSettings.self, String(data: JSONEncoder().encode(settings), encoding: .utf8) ?? "{}")
        XCTAssertEqual(roundTripped, settings)
    }

    func testDefaultSettingsStayDefaultAndOmitV5Keys() throws {
        XCTAssertEqual(try decode(AppSettings.self, "{}"), AppSettings())
        let encoded = try object(AppSettings())
        XCTAssertNil(encoded["expenseGroups"])
        XCTAssertNil(encoded["fitness"])
        XCTAssertNil(encoded["plannerAutoArchiveDays"])
        XCTAssertNotNil(encoded["users"])
        XCTAssertNotNil(encoded["configDropdowns"])
    }

    func testSettingsToleratePlannerAndDueDayOfTheWrongType() throws {
        let settings = try decode(AppSettings.self, #"{ "plannerAutoArchiveDays": "14", "expenseDueDay": "abc", "fitness": "x" }"#)
        XCTAssertEqual(settings.plannerAutoArchiveDays, 14)
        XCTAssertNil(settings.expenseDueDay)
        XCTAssertNil(settings.fitness)
    }

    func testMealListKeepsAbsentAndEmptyDifferent() throws {
        let absent = try decode(FitnessPrefs.self, "{}")
        XCTAssertNil(absent.meals)
        let empty = try decode(FitnessPrefs.self, #"{ "meals": [] }"#)
        XCTAssertEqual(empty.meals?.count, 0)
        XCTAssertNotNil(try object(empty)["meals"])
    }

    // MARK: Expenses and loans

    func testExpenseGroupIdRoundTrips() throws {
        let expense = try decode(Expense.self, #"{ "name": "Rent", "amounts": { "default": 1000 }, "source": "salary", "groupId": "monthly" }"#)
        XCTAssertEqual(expense.groupId, "monthly")
        XCTAssertEqual(try object(expense)["groupId"] as? String, "monthly")
        let plain = try decode(Expense.self, #"{ "name": "Gym", "amounts": {}, "source": "salary" }"#)
        XCTAssertNil(plain.groupId)
        XCTAssertNil(try object(plain)["groupId"])

        let region = try decode(RegionExpense.self, #"{ "name": "Temple", "amount": 90, "source": "salary", "groupId": "support" }"#)
        XCTAssertEqual(region.groupId, "support")
        XCTAssertEqual(try object(region)["groupId"] as? String, "support")
    }

    func testHomeLoanClosedOn() throws {
        let loan = try decode(HomeLoan.self, #"{ "loanPrincipal": 100, "closedOn": "2026-04" }"#)
        XCTAssertEqual(loan.closedOn, "2026-04")
        XCTAssertEqual(try object(loan)["closedOn"] as? String, "2026-04")
        XCTAssertNil(try decode(HomeLoan.self, "{}").closedOn)
    }

    // MARK: AppData typed sections

    func testAppDataTodosAccessorRoundTripsThroughExtras() throws {
        var data = AppData.empty()
        XCTAssertTrue(data.todos.isEmpty)
        data.todos = []
        XCTAssertNil(data.extras["todos"]) // setting an empty list on a document without todos adds nothing

        data.todos = [
            TodoItem(id: "a", name: "First", priority: "high", status: "in progress", dueDate: "2026-12-24", extras: ["custom": .number(7)]),
            TodoItem(id: "b", name: "Second", isAppointment: true, appointmentDate: "2026-12-22", appointmentTime: "10:00"),
        ]
        XCTAssertEqual(data.extras["todos"]?.arrayCount, 2)

        let encoded = try JSONEncoder().encode(data)
        let decoded = try JSONDecoder().decode(AppData.self, from: encoded)
        XCTAssertEqual(decoded, data)
        XCTAssertEqual(decoded.todos.count, 2)
        XCTAssertEqual(decoded.todos[0].extras["custom"], .number(7))
        XCTAssertEqual(decoded.todos[1].appointmentTime, "10:00")
    }

    func testAppDataKeepsUnreadableTodoElementsOutButNeverCrashes() {
        var data = AppData.empty()
        data.extras["todos"] = .array([.string("garbage"), .object(["id": .string("ok"), "name": .string("Fine")])])
        XCTAssertEqual(data.todos.count, 1)
        XCTAssertEqual(data.todos.first?.id, "ok")
        data.extras["todos"] = .string("not an array")
        XCTAssertTrue(data.todos.isEmpty)
    }

    func testFitnessLogAndSessionsRoundTrip() throws {
        var data = AppData.empty()
        data.fitnessLog = [
            "2026-12-20": FitnessDayLog(steps: 4000, waterMl: 1500, mealsDone: ["b"], extraKcal: 100, workouts: [WorkoutRef(planId: "p", dayId: "d")]),
        ]
        data.walkSessions = [WalkSession(id: "w", startTime: "2026-12-20T08:00:00.000Z", steps: 1200, healthKitSteps: 1300, extras: ["route": .array([])])]
        data.fitnessEntries = [FitnessEntry(id: "e", person: "me", date: "2026-12-01", height: 70, weight: 80, extras: ["chest": .number(40)])]
        data.workoutPlans = [WorkoutPlan(id: "p", person: "me", planName: "Plan", workoutDays: [WorkoutDay(id: "d", name: "Legs", weekdays: [1, 4], exercises: [.object(["type": .string("squat")])])])]

        let decoded = try JSONDecoder().decode(AppData.self, from: JSONEncoder().encode(data))
        XCTAssertEqual(decoded.fitnessLog["2026-12-20"]?.steps, 4000)
        XCTAssertEqual(decoded.fitnessLog["2026-12-20"]?.workouts?.first, WorkoutRef(planId: "p", dayId: "d"))
        XCTAssertEqual(decoded.walkSessions.first?.healthKitSteps, 1300)
        XCTAssertNotNil(decoded.walkSessions.first?.extras["route"])
        XCTAssertEqual(decoded.fitnessEntries.first?.extras["chest"], .number(40))
        XCTAssertEqual(decoded.workoutPlans.first?.workoutDays.first?.weekdays, [1, 4])
        XCTAssertEqual(decoded.workoutPlans.first?.workoutDays.first?.exercises.count, 1)
        XCTAssertEqual(decoded, data)
    }

    func testLegacyBackupTodosAreReadable() throws {
        let imported = try BackupImporter.importBackup(from: Fixture.data("legacy_backup")).appData
        XCTAssertEqual(imported.todos.count, 1)
        XCTAssertEqual(imported.todos.first?.name, "Book dentist")
        XCTAssertEqual(imported.todos.first?.priorityValue, .high)
    }
}
