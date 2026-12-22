import XCTest
@testable import OlaiCore

// Mirrors client/src/utils/fitnessHub.test.ts (formatVolume / formatClock are not ported). 2031-05-15 is a Thursday;
// its ISO week is Mon 12 .. Sun 18 May. Timestamps are UTC and every call that reads them passes a UTC calendar.

private let TODAY = LocalDate(year: 2031, month: 5, day: 15)

private func walk(_ stamp: String, _ steps: Double, _ healthKitSteps: Double? = nil) -> WalkSession {
    WalkSession(id: "w" + stamp, startTime: stamp, steps: steps, healthKitSteps: healthKitSteps)
}

private func entry(_ date: String, _ weight: Double? = nil, height: Double? = nil, age: Double? = nil, gender: String? = nil, bodyFat: Double? = nil) -> FitnessEntry {
    FitnessEntry(id: date, person: "x", date: date, age: age, gender: gender, height: height, weight: weight, bodyFat: bodyFat)
}

private func wday(_ id: String, _ name: String, weekdays: [Int]? = nil, dow: String? = nil, ex: Int = 2) -> WorkoutDay {
    WorkoutDay(
        id: id, name: name, dayOfWeek: dow, weekdays: weekdays,
        exercises: Array(repeating: JSONValue.object(["type": .string("x"), "reps": .string("1"), "sets": .string("1")]), count: ex)
    )
}

private func plan(_ days: [WorkoutDay]) -> WorkoutPlan {
    WorkoutPlan(id: "p1", person: "x", planName: "Plan", workoutDays: days)
}

final class FitnessDatesTests: XCTestCase {
    func testDayKeyPadsAndRoundTrips() {
        XCTAssertEqual(FitnessHub.dayKey(LocalDate(year: 2031, month: 1, day: 5)), "2031-01-05")
        XCTAssertEqual(FitnessHub.dayKey(LocalDate(year: 2031, month: 12, day: 31)), "2031-12-31")
        XCTAssertEqual(FitnessHub.parseDayKey("2031-03-09").map { FitnessHub.dayKey($0) }, "2031-03-09")
        XCTAssertNil(FitnessHub.parseDayKey("garbage"))
    }

    func testAddDaysCrossesMonthYearAndDstEdgesByCalendarDay() {
        XCTAssertEqual(FitnessHub.dayKey(FitnessHub.addDays(LocalDate(year: 2031, month: 1, day: 31), 1)), "2031-02-01")
        XCTAssertEqual(FitnessHub.dayKey(FitnessHub.addDays(LocalDate(year: 2031, month: 12, day: 31), 1)), "2032-01-01")
        XCTAssertEqual(FitnessHub.dayKey(FitnessHub.addDays(LocalDate(year: 2031, month: 3, day: 29), 1)), "2031-03-30")
        XCTAssertEqual(FitnessHub.dayKey(FitnessHub.addDays(LocalDate(year: 2031, month: 10, day: 25), 1)), "2031-10-26")
        XCTAssertEqual(FitnessHub.dayKey(FitnessHub.addDays(LocalDate(year: 2031, month: 10, day: 26), 1)), "2031-10-27")
    }

    func testIsoWeekdayMapsSundayToSeven() {
        XCTAssertEqual(FitnessHub.isoWeekday(LocalDate(year: 2031, month: 5, day: 18)), 7)
        XCTAssertEqual(FitnessHub.isoWeekday(LocalDate(year: 2031, month: 5, day: 12)), 1)
        XCTAssertEqual(FitnessHub.isoWeekday(TODAY), 4)
    }

    func testWeekKeysMondayToSundayAlsoAcrossMonthEdge() {
        XCTAssertEqual(FitnessHub.weekKeys(TODAY), ["2031-05-12", "2031-05-13", "2031-05-14", "2031-05-15", "2031-05-16", "2031-05-17", "2031-05-18"])
        XCTAssertEqual(FitnessHub.weekKeys(LocalDate(year: 2031, month: 5, day: 18))[0], "2031-05-12")
        XCTAssertEqual(
            FitnessHub.weekKeys(LocalDate(year: 2031, month: 5, day: 1)),
            ["2031-04-28", "2031-04-29", "2031-04-30", "2031-05-01", "2031-05-02", "2031-05-03", "2031-05-04"]
        )
    }

    func testDaysBetweenIsWholeCalendarDays() {
        XCTAssertEqual(FitnessHub.daysBetween("2031-03-28", "2031-03-31"), 3)
        XCTAssertEqual(FitnessHub.daysBetween("2031-10-25", "2031-10-27"), 2)
        XCTAssertEqual(FitnessHub.daysBetween("2031-05-15", "2031-05-10"), -5)
        XCTAssertEqual(FitnessHub.daysBetween("bad", "2031-05-10"), 0)
    }

    func testEntryKeyKeepsDateOnlyAndConvertsTimestampsToLocalDays() {
        XCTAssertEqual(FitnessHub.entryKey("2031-05-01", calendar: utcCalendar()), "2031-05-01")
        XCTAssertEqual(FitnessHub.entryKey("2031-05-02T00:05:00.000Z", calendar: utcCalendar()), "2031-05-02")
    }

    func testHhmmToMinutes() {
        XCTAssertEqual(FitnessHub.hhmmToMinutes("07:30"), 450)
        XCTAssertEqual(FitnessHub.hhmmToMinutes("7:05"), 425)
        XCTAssertNil(FitnessHub.hhmmToMinutes("24:00"))
        XCTAssertNil(FitnessHub.hhmmToMinutes("12:60"))
        XCTAssertNil(FitnessHub.hhmmToMinutes("x"))
        XCTAssertNil(FitnessHub.hhmmToMinutes(nil))
    }

    func testParseLegacyWeekday() {
        XCTAssertEqual(FitnessHub.parseLegacyWeekday("Sunday"), 7)
        XCTAssertEqual(FitnessHub.parseLegacyWeekday(" tue "), 2)
        XCTAssertNil(FitnessHub.parseLegacyWeekday("Leg day"))
        XCTAssertNil(FitnessHub.parseLegacyWeekday(nil))
    }
}

final class FitnessProfileAndStepsTests: XCTestCase {
    func testResolveProfilePrefersPrefsThenLatestEntry() {
        let entries = [
            entry("2031-01-01", 82, height: 70, age: 33, gender: "female"),
            entry("2031-03-01", 80, height: 71, age: 34, gender: "male", bodyFat: 18),
        ]
        XCTAssertEqual(
            FitnessHub.resolveProfile(nil, entries: entries, today: TODAY),
            FitnessProfile(sex: .male, age: 34, heightCm: 180.3, weightKg: 80, bodyFatPct: 18, activity: nil)
        )
        let prefs = FitnessPrefs(profile: FitnessProfilePrefs(sex: "female", heightCm: 170, activity: "light"))
        let p = FitnessHub.resolveProfile(prefs, entries: entries, today: TODAY)
        XCTAssertEqual(p.sex, .female)
        XCTAssertEqual(p.heightCm, 170)
        XCTAssertEqual(p.activity, .light)
        XCTAssertEqual(p.age, 34)
    }

    func testAgeFromBirthDateBeforeAndAfterBirthday() {
        func age(_ birth: String) -> Double? {
            FitnessHub.resolveProfile(FitnessPrefs(profile: FitnessProfilePrefs(birthDate: birth)), entries: [], today: TODAY).age
        }
        XCTAssertEqual(age("2000-05-15"), 31)
        XCTAssertEqual(age("2000-05-16"), 30)
        XCTAssertEqual(age("2000-06-01"), 30)
        XCTAssertNil(age("garbage"))
        XCTAssertNil(age("2031-05-15"))
    }

    func testEmptyProfileWithoutData() {
        XCTAssertEqual(FitnessHub.resolveProfile(nil, entries: [], today: TODAY), FitnessProfile())
    }

    private let key = "2031-05-15"
    private let sessions = [
        walk("2031-05-15T07:00:00.000Z", 1000),
        walk("2031-05-15T18:00:00.000Z", 500, 700),
        walk("2031-05-14T23:00:00.000Z", 9999),
    ]

    func testHealthWinsAndWalksNeverAddedOnTop() {
        XCTAssertEqual(FitnessHub.stepsForDay(FitnessDayLog(steps: 100, healthSteps: 8000), sessions: sessions, key: key, calendar: utcCalendar()), StepsForDay(steps: 8000, source: .health))
        XCTAssertEqual(FitnessHub.stepsForDay(FitnessDayLog(healthSteps: 0), sessions: sessions, key: key, calendar: utcCalendar()), StepsForDay(steps: 0, source: .health))
    }

    func testManualPlusThatDaysWalks() {
        XCTAssertEqual(FitnessHub.stepsForDay(FitnessDayLog(steps: 3000), sessions: sessions, key: key, calendar: utcCalendar()), StepsForDay(steps: 4700, source: .manual))
    }

    func testWalksOnlyPreferSessionHealthKitSteps() {
        XCTAssertEqual(FitnessHub.stepsForDay(nil, sessions: sessions, key: key, calendar: utcCalendar()), StepsForDay(steps: 1700, source: .walks))
    }

    func testNoneWithoutAnythingAndOtherDaysIgnored() {
        XCTAssertEqual(FitnessHub.stepsForDay(nil, sessions: sessions, key: "2031-05-10", calendar: utcCalendar()), StepsForDay(steps: 0, source: .none))
        XCTAssertEqual(FitnessHub.stepsForDay(FitnessDayLog(), sessions: [], key: key, calendar: utcCalendar()), StepsForDay(steps: 0, source: .none))
    }

    // The dashboard "steps today" tile (todaySteps in the web test).
    func testTodayStepsDelegatesToStepsForDay() {
        XCTAssertEqual(FitnessHub.todaySteps(sessions: sessions, today: TODAY, log: [:], calendar: utcCalendar()), 1700)
        XCTAssertEqual(FitnessHub.todaySteps(sessions: sessions, today: TODAY, log: [key: FitnessDayLog(healthSteps: 6000)], calendar: utcCalendar()), 6000)
        XCTAssertEqual(FitnessHub.todaySteps(sessions: sessions, today: TODAY, log: [key: FitnessDayLog(steps: 2000)], calendar: utcCalendar()), 3000)
        XCTAssertEqual(FitnessHub.todaySteps(sessions: [sessions[0]], today: TODAY, log: ["2031-05-14": FitnessDayLog(healthSteps: 9000)], calendar: utcCalendar()), 1000)
        XCTAssertEqual(FitnessHub.todaySteps(sessions: [walk("2031-05-15T07:00:00.000Z", 400, 0)], today: TODAY, log: [:], calendar: utcCalendar()), 0)
        XCTAssertEqual(FitnessHub.todaySteps(sessions: [], today: TODAY, log: [:], calendar: utcCalendar()), 0)
    }
}

final class FitnessScheduleTests: XCTestCase {
    private let plans = [plan([
        wday("a", "Push", weekdays: [1, 4]),
        wday("b", "Legs", dow: "Saturday", ex: 4),
        wday("c", "Loose", dow: "whenever"),
        wday("d", "Bad", weekdays: [0, 9]),
    ])]

    func testWeekdaysOfPrefersWeekdaysThenLegacyAndDropsInvalid() {
        XCTAssertEqual(FitnessHub.weekdaysOf(wday("x", "x", weekdays: [4, 1, 4])), [1, 4])
        XCTAssertEqual(FitnessHub.weekdaysOf(wday("x", "x", dow: "Saturday")), [6])
        XCTAssertEqual(FitnessHub.weekdaysOf(wday("x", "x", weekdays: [], dow: "Sunday")), [7])
        XCTAssertEqual(FitnessHub.weekdaysOf(wday("x", "x", weekdays: [0, 9])), [])
    }

    func testBuildsWeekMapAndPlannedForDate() {
        let s = FitnessHub.buildWeekSchedule(plans)
        XCTAssertEqual(s[1]?.map { $0.name }, ["Push"])
        XCTAssertEqual(s[6], [PlannedWorkout(planId: "p1", dayId: "b", name: "Legs", exercises: 4)])
        XCTAssertEqual(s[2], [])
        XCTAssertEqual(FitnessHub.plannedForDate(plans, date: TODAY).map { $0.dayId }, ["a"])
        XCTAssertEqual(FitnessHub.plannedForDate(plans, date: LocalDate(year: 2031, month: 5, day: 17)).map { $0.dayId }, ["b"])
    }

    func testUnscheduledDaysAndWorkoutDone() {
        XCTAssertEqual(FitnessHub.unscheduledDays(plans).map { $0.dayId }, ["c", "d"])
        let log = FitnessDayLog(workouts: [WorkoutRef(planId: "p1", dayId: "a")])
        XCTAssertTrue(FitnessHub.isWorkoutDone(log, planId: "p1", dayId: "a"))
        XCTAssertFalse(FitnessHub.isWorkoutDone(log, planId: "p1", dayId: "b"))
        XCTAssertFalse(FitnessHub.isWorkoutDone(nil, planId: "p1", dayId: "a"))
    }

    func testPlanNameUsedWhenDayHasNoName() {
        XCTAssertEqual(FitnessHub.buildWeekSchedule([plan([wday("z", "", weekdays: [2])])])[2]?.first?.name, "Plan")
    }

    func testWithWeekdaysWritesWeekdaysDropsLegacyHint() {
        let list = [plan([wday("a", "Push", dow: "Monday"), wday("b", "Legs", weekdays: [2])])]
        let next = FitnessHub.withWeekdays(list, planId: "p1", dayId: "a", weekdays: [4, 1, 4, 9])
        XCTAssertEqual(next[0].workoutDays[0].weekdays, [1, 4])
        XCTAssertNil(next[0].workoutDays[0].dayOfWeek)
        XCTAssertEqual(next[0].workoutDays[1], list[0].workoutDays[1])
        XCTAssertEqual(list[0].workoutDays[0].dayOfWeek, "Monday")
    }

    func testEmptyWeekdaysUnschedulesLegacyDay() {
        let list = [plan([wday("a", "Push", dow: "Monday"), wday("b", "Legs", weekdays: [2])])]
        let next = FitnessHub.withWeekdays(list, planId: "p1", dayId: "a", weekdays: [])
        XCTAssertEqual(FitnessHub.weekdaysOf(next[0].workoutDays[0]), [])
        XCTAssertEqual(FitnessHub.withWeekdays(list, planId: "other", dayId: "a", weekdays: [1])[0], list[0])
    }

    func testWorkoutHistoryFourMondayFirstWeeks() {
        let list = [plan([wday("a", "Push", weekdays: [1, 4])])]
        let log = ["2031-05-12": FitnessDayLog(workouts: [WorkoutRef(planId: "p1", dayId: "a")])]
        let rows = FitnessHub.workoutHistory(today: TODAY, log: log, plans: list)
        XCTAssertEqual(rows.count, 4)
        XCTAssertEqual(rows[3].map { $0.key }, FitnessHub.weekKeys(TODAY))
        XCTAssertEqual(rows[0][0].key, "2031-04-21")
        let cur = rows[3]
        XCTAssertEqual(cur[0], HistoryCell(key: "2031-05-12", planned: true, done: true, future: false))
        XCTAssertTrue(cur[3].planned)
        XCTAssertFalse(cur[3].done)
        XCTAssertFalse(cur[3].future)
        XCTAssertFalse(cur[1].planned)
        XCTAssertFalse(cur[1].done)
        XCTAssertTrue(cur[4].future)
        XCTAssertTrue(FitnessHub.workoutHistory(today: TODAY, log: [:], plans: [])[3].allSatisfy { !$0.planned && !$0.done })
    }
}

final class FitnessDayProgressTests: XCTestCase {
    private let base = DayProgressInput(
        steps: 5000, stepGoal: 10000, waterMl: 1150, waterTarget: 2300, eatenKcal: 0, kcalTarget: nil,
        mealsExist: false, adherence: nil, workoutPlanned: false, workoutDone: false
    )

    func testScoreIsMeanOfEnabledTargets() {
        let p = FitnessHub.dayProgress(base)
        XCTAssertEqual(p.steps.fraction, 0.5)
        XCTAssertEqual(p.water.fraction, 0.5)
        XCTAssertNil(p.calories.fraction)
        XCTAssertNil(p.workout.fraction)
        XCTAssertEqual(p.score, 50)
    }

    func testEachTargetCappedAtOneForScoreButNotFraction() {
        var i = base
        i.steps = 30000
        let p = FitnessHub.dayProgress(i)
        XCTAssertEqual(p.steps.fraction, 3)
        XCTAssertEqual(p.score, 75)
    }

    func testNilScoreWhenNoTargetEnabled() {
        var i = base
        i.stepGoal = nil
        i.waterTarget = nil
        XCTAssertNil(FitnessHub.dayProgress(i).score)
    }

    func testWorkoutOnlyCountsOnPlannedDays() {
        var planned = base
        planned.workoutPlanned = true
        XCTAssertEqual(FitnessHub.dayProgress(planned).score, 33)
        planned.workoutDone = true
        XCTAssertEqual(FitnessHub.dayProgress(planned).score, 67)
    }

    func testCaloriesJoinScoreOnceMealsExistOrFoodLoggedPreferringAdherence() {
        var i = base
        i.kcalTarget = 2000
        XCTAssertEqual(FitnessHub.dayProgress(i).score, 50)
        var meals = i
        meals.mealsExist = true
        meals.adherence = 90
        meals.eatenKcal = 500
        XCTAssertEqual(FitnessHub.dayProgress(meals).score, 63)
        var logged = i
        logged.eatenKcal = 1000
        XCTAssertEqual(FitnessHub.dayProgress(logged).score, 50)
    }

    func testCaloriesOverFlagBeyondTenPercent() {
        var i = base
        i.kcalTarget = 2000
        i.eatenKcal = 2200
        let at = FitnessHub.dayProgress(i).calories
        XCTAssertFalse(at.over)
        XCTAssertEqual(at.overBy, 0)
        i.eatenKcal = 2300
        let over = FitnessHub.dayProgress(i).calories
        XCTAssertTrue(over.over)
        XCTAssertEqual(over.overBy, 300)
    }

    func testZeroTargetIsDisabled() {
        var i = base
        i.stepGoal = 0
        XCTAssertNil(FitnessHub.dayProgress(i).steps.fraction)
    }

    // MARK: streak

    private func log(_ keys: [String]) -> [String] { keys }
    private func met(_ set: [String]) -> (String) -> Bool { { set.contains($0) } }

    func testStreakZeroWithoutLogs() {
        XCTAssertEqual(FitnessHub.streak(loggedDays: [], today: TODAY, isDayMet: { _ in true }), 0)
    }

    func testStreakCountsConsecutiveMetDaysUpToYesterday() {
        let days = ["2031-05-12", "2031-05-13", "2031-05-14"]
        XCTAssertEqual(FitnessHub.streak(loggedDays: days, today: TODAY, isDayMet: met(days)), 3)
    }

    func testTodayAddsOneWhenMetAndNeverBreaksWhilePending() {
        let days = ["2031-05-13", "2031-05-14"]
        XCTAssertEqual(FitnessHub.streak(loggedDays: days + ["2031-05-15"], today: TODAY, isDayMet: met(days)), 2)
        XCTAssertEqual(FitnessHub.streak(loggedDays: days + ["2031-05-15"], today: TODAY, isDayMet: met(days + ["2031-05-15"])), 3)
    }

    func testStreakStopsAtMissAndAtDayWithoutLog() {
        XCTAssertEqual(FitnessHub.streak(loggedDays: ["2031-05-12", "2031-05-13", "2031-05-14"], today: TODAY, isDayMet: met(["2031-05-12", "2031-05-14"])), 1)
        XCTAssertEqual(FitnessHub.streak(loggedDays: ["2031-05-12", "2031-05-14"], today: TODAY, isDayMet: { _ in true }), 1)
    }

    func testStreakStartsAtFirstLoggedDay() {
        XCTAssertEqual(FitnessHub.streak(loggedDays: ["2031-05-14"], today: TODAY, isDayMet: { _ in true }), 1)
        XCTAssertEqual(FitnessHub.streak(loggedDays: ["2031-05-15"], today: TODAY, isDayMet: { _ in true }), 1)
    }

    func testStreakAcrossYearBoundary() {
        let today = LocalDate(year: 2032, month: 1, day: 2)
        let days = ["2031-12-30", "2031-12-31", "2032-01-01"]
        XCTAssertEqual(FitnessHub.streak(loggedDays: days, today: today, isDayMet: met(days)), 3)
    }

    // MARK: prune and patch

    func testPruneDropsOldDaysAndKeepsSameLogWhenNothingOld() {
        let old: [String: FitnessDayLog] = ["2029-01-01": FitnessDayLog(steps: 1), "2031-05-01": FitnessDayLog(steps: 2)]
        XCTAssertEqual(FitnessHub.pruneFitnessLog(old, today: TODAY), ["2031-05-01": FitnessDayLog(steps: 2)])
        let fresh: [String: FitnessDayLog] = ["2031-05-01": FitnessDayLog(steps: 2)]
        XCTAssertEqual(FitnessHub.pruneFitnessLog(fresh, today: TODAY), fresh)
        XCTAssertEqual(FitnessHub.pruneFitnessLog([:], today: TODAY), [:])
        XCTAssertEqual(FitnessHub.pruneFitnessLog(old, today: TODAY, keep: 10), [:])
    }

    func testPatchDayIsImmutable() {
        let original: [String: FitnessDayLog] = ["a": FitnessDayLog(steps: 1)]
        let next = FitnessHub.patchDay(original, key: "a") { $0.waterMl = 250 }
        XCTAssertEqual(next, ["a": FitnessDayLog(steps: 1, waterMl: 250)])
        XCTAssertEqual(original, ["a": FitnessDayLog(steps: 1)])
        XCTAssertEqual(FitnessHub.patchDay([:], key: "b") { $0.steps = 2 }, ["b": FitnessDayLog(steps: 2)])
    }
}

final class FitnessWeeklyAndWeightTests: XCTestCase {
    private let meals = [MealSlot(id: "m1", name: "B", kcal: 1000), MealSlot(id: "m2", name: "D", kcal: 1000)]
    private let plans = [plan([wday("a", "Push", weekdays: [1, 4])])]
    private let log: [String: FitnessDayLog] = [
        "2031-05-12": FitnessDayLog(steps: 10000, waterMl: 2300, mealsDone: ["m1", "m2"], workouts: [WorkoutRef(planId: "p1", dayId: "a")]),
        "2031-05-13": FitnessDayLog(steps: 4000, waterMl: 500),
        "2031-05-15": FitnessDayLog(healthSteps: 12000, waterMl: 2400, mealsDone: ["m1"]),
    ]

    private var ctx: DayContext {
        DayContext(log: log, sessions: [], plans: plans, meals: meals, stepGoal: 10000, waterTarget: 2300, kcalTarget: 2000)
    }

    func testFullyMetDayScoresHundredAndPoorDayLow() {
        XCTAssertEqual(FitnessHub.progressForKey(ctx, key: "2031-05-12", calendar: utcCalendar()).progress.score, 100)
        XCTAssertLessThan(FitnessHub.progressForKey(ctx, key: "2031-05-13", calendar: utcCalendar()).progress.score ?? 100, 80)
        XCTAssertTrue(FitnessHub.isDayMet(ctx, key: "2031-05-12", calendar: utcCalendar()))
        XCTAssertFalse(FitnessHub.isDayMet(ctx, key: "2031-05-13", calendar: utcCalendar()))
        XCTAssertFalse(FitnessHub.isDayMet(ctx, key: "2031-05-20", calendar: utcCalendar()))
    }

    func testWeeklySummaryDoesNotCountFutureDays() {
        let s = FitnessHub.weeklySummary(today: TODAY, ctx: ctx, entries: [entry("2031-05-09", 80), entry("2031-05-14", 79.2)], calendar: utcCalendar())
        XCTAssertEqual(s.avgSteps, 6500) // (10000 + 4000 + 0 + 12000) / 4
        XCTAssertEqual(s.stepGoalDays, 2)
        XCTAssertEqual(s.workoutsDone, 1)
        XCTAssertEqual(s.workoutsPlanned, 2)
        XCTAssertEqual(s.waterGoalDays, 2)
        XCTAssertNotNil(s.dietAdherence)
        XCTAssertEqual(s.weightChangeKg ?? .nan, -0.8, accuracy: 1e-9)
        XCTAssertEqual(s.days.count, 7)
        XCTAssertTrue(s.days[6].future)
        XCTAssertFalse(s.days[3].future)
        XCTAssertTrue(s.days[0].metGoal)
    }

    func testWeeklySummaryWithNoData() {
        let empty = DayContext(log: [:], sessions: [], plans: [], meals: [], stepGoal: nil, waterTarget: nil, kcalTarget: nil)
        let s = FitnessHub.weeklySummary(today: TODAY, ctx: empty, entries: [], calendar: utcCalendar())
        XCTAssertEqual(s.avgSteps, 0)
        XCTAssertEqual(s.stepGoalDays, 0)
        XCTAssertEqual(s.workoutsDone, 0)
        XCTAssertEqual(s.workoutsPlanned, 0)
        XCTAssertNil(s.dietAdherence)
        XCTAssertEqual(s.waterGoalDays, 0)
        XCTAssertNil(s.weightChangeKg)
    }

    func testWeightChangeUsesFirstWeighInOfWeekWhenNothingBefore() {
        XCTAssertEqual(
            FitnessHub.weeklySummary(today: TODAY, ctx: ctx, entries: [entry("2031-05-13", 80), entry("2031-05-15", 79)], calendar: utcCalendar()).weightChangeKg ?? .nan,
            -1, accuracy: 1e-9
        )
        XCTAssertNil(FitnessHub.weeklySummary(today: TODAY, ctx: ctx, entries: [entry("2031-05-13", 80)], calendar: utcCalendar()).weightChangeKg)
    }

    // MARK: projectWeight

    private let targets = FitnessTargets(weightKg: 70, startWeightKg: 80)
    private func series(_ pairs: [(String, Double)]) -> [FitnessEntry] { pairs.map { entry($0.0, $0.1) } }
    private func project(_ pairs: [(String, Double)], _ t: FitnessTargets?) -> WeightProjection {
        FitnessHub.projectWeight(series(pairs), targets: t, today: TODAY, calendar: utcCalendar())
    }

    func testNoneWithoutWeightsAndWithoutTarget() {
        XCTAssertEqual(project([], targets).status, WeightStatus.none)
        let r = project([("2031-05-10", 79)], FitnessTargets())
        XCTAssertEqual(r.status, WeightStatus.none)
        XCTAssertEqual(r.currentKg, 79)
        XCTAssertEqual(r.startKg, 79)
        XCTAssertNil(r.targetKg)
    }

    func testReachedWithinTenthOfAKilo() {
        let r = project([("2031-05-10", 70.05)], targets)
        XCTAssertEqual(r.status, .reached)
        XCTAssertEqual(r.progressFraction, 1, accuracy: 1e-12)
    }

    func testInsufficientWithFewEntriesOrShortSpan() {
        XCTAssertEqual(project([("2031-05-01", 79), ("2031-05-14", 78)], targets).status, .insufficient)
        XCTAssertEqual(project([("2031-05-10", 79), ("2031-05-12", 78.8), ("2031-05-14", 78.6)], targets).status, .insufficient)
    }

    func testEntriesOlderThanTwentyEightDaysIgnoredForForecast() {
        XCTAssertEqual(project([("2031-03-01", 85), ("2031-05-01", 79), ("2031-05-14", 78)], targets).status, .insufficient)
    }

    func testTowardWithEtaFromLeastSquaresSlope() {
        let r = project([("2031-05-01", 79), ("2031-05-08", 78.5), ("2031-05-15", 78)], targets)
        XCTAssertEqual(r.status, .toward)
        XCTAssertEqual(r.slopeKgPerWeek ?? .nan, -0.5, accuracy: 1e-9)
        XCTAssertEqual(r.remainingKg ?? .nan, -8, accuracy: 1e-9)
        XCTAssertEqual(r.progressFraction, 0.2, accuracy: 1e-9)
        XCTAssertEqual(r.etaDate, LocalDate(year: 2031, month: 9, day: 4)) // 8 kg at 0.5 kg/week = 112 days
    }

    func testAwayAndFlat() {
        XCTAssertEqual(project([("2031-05-01", 79), ("2031-05-08", 79.5), ("2031-05-15", 80)], targets).status, .away)
        XCTAssertEqual(project([("2031-05-01", 79), ("2031-05-08", 79.01), ("2031-05-15", 79)], targets).status, .flat)
    }

    func testTowardButFarBeyondTwoYears() {
        let r = project([("2031-05-01", 79.0), ("2031-05-08", 78.9), ("2031-05-15", 78.8)], FitnessTargets(weightKg: 60))
        XCTAssertEqual(r.status, .toward)
        XCTAssertTrue(r.far)
        XCTAssertNil(r.etaDate)
    }

    func testGainingTowardAHigherTarget() {
        let r = project([("2031-05-01", 60), ("2031-05-08", 60.5), ("2031-05-15", 61)], FitnessTargets(weightKg: 65, startWeightKg: 60))
        XCTAssertEqual(r.status, .toward)
        XCTAssertEqual(r.progressFraction, 0.2, accuracy: 1e-9)
    }

    func testSameStartAndTargetGivesZeroFractionWhenNotThere() {
        XCTAssertEqual(project([("2031-05-15", 75)], FitnessTargets(weightKg: 70, startWeightKg: 70)).progressFraction, 0, accuracy: 1e-12)
    }
}

final class FitnessCoachTests: XCTestCase {
    private func at(_ h: Int, _ m: Int = 0) -> LocalDateTime {
        LocalDateTime(year: 2031, month: 5, day: 15, hour: h, minute: m)
    }

    func testExpectedFractionClampedAndAcceptsStringsOrMinutes() {
        XCTAssertEqual(FitnessHub.expectedFraction(now: at(6), windowStart: "08:00", windowEnd: "20:00"), 0, accuracy: 1e-12)
        XCTAssertEqual(FitnessHub.expectedFraction(now: at(14), windowStart: "08:00", windowEnd: "20:00"), 0.5, accuracy: 1e-12)
        XCTAssertEqual(FitnessHub.expectedFraction(nowMinute: 23 * 60, windowStart: 480, windowEnd: 1200), 1, accuracy: 1e-12)
        XCTAssertEqual(FitnessHub.expectedFraction(now: at(10), windowStart: "20:00", windowEnd: "08:00"), 1, accuracy: 1e-12)
        XCTAssertEqual(FitnessHub.expectedFraction(now: at(10), windowStart: "x", windowEnd: "y"), 600.0 / 1440.0, accuracy: 1e-5)
    }

    private func input(
        now: LocalDateTime? = nil,
        hasTargets: Bool = true,
        hasProfile: Bool = true,
        planned: Bool = false,
        done: Bool = false,
        workoutName: String? = nil,
        workoutTime: String? = nil,
        water: Double? = 0.3,
        steps: Double? = 0.2,
        remaining: Double = 8000,
        meals: [CoachMeal] = [],
        allMet: Bool = false,
        windowStart: String? = nil,
        windowEnd: String? = nil
    ) -> CoachInput {
        CoachInput(
            now: now ?? at(10), hasTargets: hasTargets, hasProfile: hasProfile, workoutPlanned: planned, workoutDone: done,
            workoutName: workoutName, workoutTime: workoutTime, waterFraction: water, stepsFraction: steps, stepsRemaining: remaining,
            meals: meals, allMet: allMet, windowStart: windowStart, windowEnd: windowEnd
        )
    }

    func testSetupWhenNeitherTargetsNorProfile() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(hasTargets: false, hasProfile: false)), CoachAction(kind: .setup, params: [:], cta: .targets))
        XCTAssertNotEqual(FitnessHub.nextBestAction(input(hasTargets: false)).kind, .setup)
    }

    func testWorkoutOnceWithinAnHourOfWorkoutTimeDefault1730() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(16, 29), planned: true, workoutName: "Push", water: 1, steps: 1, remaining: 0)).kind, .idle)
        let at1630 = FitnessHub.nextBestAction(input(now: at(16, 30), planned: true, workoutName: "Push"))
        XCTAssertEqual(at1630.kind, .workout)
        XCTAssertEqual(at1630.params, ["name": "Push"])
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(8, 45), planned: true, workoutName: "Push", workoutTime: "09:30")).cta, .workout)
        XCTAssertNotEqual(FitnessHub.nextBestAction(input(now: at(18), planned: true, done: true, workoutName: "Push")).kind, .workout)
    }

    func testWaterBeatsStepsWhenBehindPaceByMoreThanPointTwo() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(14), water: 0.1)), CoachAction(kind: .water, params: [:], cta: .drink))
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(14), water: 0.6, steps: 0.6, remaining: 4000)).kind, .idle)
    }

    func testStepsOnlyAfterMidday() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(11, 30), water: 1)).kind, .idle)
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(15), water: 1)), CoachAction(kind: .steps, params: ["count": "8000"], cta: .walk))
    }

    func testMealWhenPlannedTimePassedByThirtyMinutesAndNotTicked() {
        let meals = [
            CoachMeal(id: "b", name: "Breakfast", time: "08:00", done: true),
            CoachMeal(id: "l", name: "Lunch", time: "12:30", done: false),
            CoachMeal(id: "n", name: "Free", time: nil, done: false),
        ]
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(12, 59), water: 1, steps: 1, remaining: 0, meals: meals)).kind, .idle)
        XCTAssertEqual(
            FitnessHub.nextBestAction(input(now: at(13), water: 1, steps: 1, remaining: 0, meals: meals)),
            CoachAction(kind: .meal, params: ["meal": "Lunch"], cta: .meal)
        )
    }

    func testDoneWhenEverythingMetWithNoCta() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(water: 1, steps: 1, remaining: 0, allMet: true)), CoachAction(kind: .done, params: [:], cta: nil))
    }

    func testDisabledTargetsNeverTriggerWaterOrSteps() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(20), water: nil, steps: nil, remaining: 0)).kind, .idle)
    }

    func testCustomWakingWindow() {
        XCTAssertEqual(FitnessHub.nextBestAction(input(now: at(9), water: 0.3, windowStart: "06:00", windowEnd: "10:00")).kind, .water)
    }
}
