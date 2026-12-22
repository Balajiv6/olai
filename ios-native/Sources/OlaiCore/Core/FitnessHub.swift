import Foundation

// Port of client/src/utils/fitnessHub.ts. Dates are `LocalDate` / `YYYY-MM-DD` day keys (always local, never
// derived from a UTC timestamp by string slicing). `today` / `now` are always parameters.

public enum StepsSource: String, Sendable {
    case health
    case manual
    case walks
    case none
}

public struct StepsForDay: Equatable, Sendable {
    public var steps: Double
    public var source: StepsSource
}

public struct PlannedWorkout: Equatable, Hashable, Sendable {
    public var planId: String
    public var dayId: String
    public var name: String
    public var exercises: Int
}

public struct RingValue: Equatable, Sendable {
    public var value: Double
    public var target: Double?
    /// Uncapped, for display; nil when there is no target.
    public var fraction: Double?
}

public struct CaloriesRing: Equatable, Sendable {
    public var value: Double
    public var target: Double?
    public var fraction: Double?
    public var over: Bool
    public var overBy: Int
}

public struct WorkoutRing: Equatable, Sendable {
    public var fraction: Double?
    public var planned: Bool
    public var done: Bool
}

public struct DayProgressInput: Equatable, Sendable {
    public var steps: Double
    public var stepGoal: Double?
    public var waterMl: Double
    public var waterTarget: Double?
    public var eatenKcal: Double
    public var kcalTarget: Double?
    public var mealsExist: Bool
    public var adherence: Int?
    public var workoutPlanned: Bool
    public var workoutDone: Bool

    public init(
        steps: Double,
        stepGoal: Double?,
        waterMl: Double,
        waterTarget: Double?,
        eatenKcal: Double,
        kcalTarget: Double?,
        mealsExist: Bool,
        adherence: Int?,
        workoutPlanned: Bool,
        workoutDone: Bool
    ) {
        self.steps = steps
        self.stepGoal = stepGoal
        self.waterMl = waterMl
        self.waterTarget = waterTarget
        self.eatenKcal = eatenKcal
        self.kcalTarget = kcalTarget
        self.mealsExist = mealsExist
        self.adherence = adherence
        self.workoutPlanned = workoutPlanned
        self.workoutDone = workoutDone
    }
}

public struct DayProgress: Equatable, Sendable {
    public var steps: RingValue
    public var water: RingValue
    public var calories: CaloriesRing
    public var workout: WorkoutRing
    /// 0...100, nil when no target can be judged.
    public var score: Int?
}

/// Everything needed to score a stored day against the user's targets.
public struct DayContext: Sendable {
    public var log: [String: FitnessDayLog]
    public var sessions: [WalkSession]
    public var plans: [WorkoutPlan]
    public var meals: [MealSlot]
    public var stepGoal: Double?
    public var waterTarget: Double?
    public var kcalTarget: Double?

    public init(
        log: [String: FitnessDayLog],
        sessions: [WalkSession],
        plans: [WorkoutPlan],
        meals: [MealSlot],
        stepGoal: Double?,
        waterTarget: Double?,
        kcalTarget: Double?
    ) {
        self.log = log
        self.sessions = sessions
        self.plans = plans
        self.meals = meals
        self.stepGoal = stepGoal
        self.waterTarget = waterTarget
        self.kcalTarget = kcalTarget
    }
}

public struct DayScore: Equatable, Sendable {
    public var progress: DayProgress
    public var adherence: Int?
}

public struct WeekDay: Equatable, Sendable {
    public var key: String
    public var steps: Double
    public var metGoal: Bool
    public var future: Bool
    public var hasData: Bool
}

public struct WeeklySummary: Equatable, Sendable {
    public var avgSteps: Int
    public var stepGoalDays: Int
    public var workoutsDone: Int
    public var workoutsPlanned: Int
    public var dietAdherence: Int?
    public var waterGoalDays: Int
    public var weightChangeKg: Double?
    public var days: [WeekDay]
}

public enum WeightStatus: String, Sendable {
    case reached
    case toward
    case away
    case flat
    case insufficient
    case none
}

public struct WeightProjection: Equatable, Sendable {
    public var currentKg: Double?
    public var startKg: Double?
    public var targetKg: Double?
    public var remainingKg: Double?
    public var progressFraction: Double
    public var slopeKgPerWeek: Double?
    public var etaDate: LocalDate?
    public var status: WeightStatus
    /// True when the forecast is further away than two years.
    public var far: Bool
}

public enum CoachKind: String, Sendable {
    case setup
    case workout
    case water
    case steps
    case meal
    case done
    case idle
}

public enum CoachCta: String, Sendable {
    case targets
    case workout
    case drink
    case walk
    case meal
}

public struct CoachMeal: Equatable, Sendable {
    public var id: String
    public var name: String
    public var time: String?
    public var done: Bool

    public init(id: String, name: String, time: String?, done: Bool) {
        self.id = id
        self.name = name
        self.time = time
        self.done = done
    }
}

public struct CoachInput: Sendable {
    public var now: LocalDateTime
    public var hasTargets: Bool
    public var hasProfile: Bool
    public var workoutPlanned: Bool
    public var workoutDone: Bool
    public var workoutName: String?
    public var workoutTime: String?
    public var waterFraction: Double?
    public var stepsFraction: Double?
    public var stepsRemaining: Double
    public var meals: [CoachMeal]
    public var allMet: Bool
    /// HH:mm waking window; nil = 08:00 to 21:00.
    public var windowStart: String?
    public var windowEnd: String?

    public init(
        now: LocalDateTime,
        hasTargets: Bool,
        hasProfile: Bool,
        workoutPlanned: Bool,
        workoutDone: Bool,
        workoutName: String? = nil,
        workoutTime: String? = nil,
        waterFraction: Double?,
        stepsFraction: Double?,
        stepsRemaining: Double,
        meals: [CoachMeal],
        allMet: Bool,
        windowStart: String? = nil,
        windowEnd: String? = nil
    ) {
        self.now = now
        self.hasTargets = hasTargets
        self.hasProfile = hasProfile
        self.workoutPlanned = workoutPlanned
        self.workoutDone = workoutDone
        self.workoutName = workoutName
        self.workoutTime = workoutTime
        self.waterFraction = waterFraction
        self.stepsFraction = stepsFraction
        self.stepsRemaining = stepsRemaining
        self.meals = meals
        self.allMet = allMet
        self.windowStart = windowStart
        self.windowEnd = windowEnd
    }
}

public struct CoachAction: Equatable, Sendable {
    public var kind: CoachKind
    /// Values the localised sentence interpolates ("name", "count", "meal").
    public var params: [String: String]
    public var cta: CoachCta?
}

public struct HistoryCell: Equatable, Sendable {
    public var key: String
    public var planned: Bool
    public var done: Bool
    public var future: Bool
}

public enum FitnessHub {
    public static let coachLag = 0.2
    public static let mealGraceMin = 30
    public static let workoutLeadMin = 60
    static let maxEtaDays = 730

    // MARK: Dates

    /// Local `YYYY-MM-DD`.
    public static func dayKey(_ date: LocalDate) -> String { date.isoString }

    /// A `YYYY-MM-DD` key as a date; nil when malformed.
    public static func parseDayKey(_ key: String) -> LocalDate? {
        LocalDate(isoString: key)
    }

    public static func addDays(_ date: LocalDate, _ n: Int) -> LocalDate { date.adding(days: n) }

    /// ISO weekday: 1 = Monday ... 7 = Sunday.
    public static func isoWeekday(_ date: LocalDate) -> Int { date.isoWeekday }

    /// Monday...Sunday keys of the ISO week containing `today`.
    public static func weekKeys(_ today: LocalDate) -> [String] {
        let monday = today.mondayOfWeek
        return (0..<7).map { monday.adding(days: $0).isoString }
    }

    /// Whole calendar days from key `a` to key `b`; 0 when either is malformed.
    public static func daysBetween(_ a: String, _ b: String) -> Int {
        guard let da = LocalDate(isoString: a), let db = LocalDate(isoString: b) else { return 0 }
        return da.days(until: db)
    }

    /// Day key of a stored entry date: date-only strings as they are, timestamps in local time.
    public static func entryKey(_ date: String, calendar: Calendar = .current) -> String {
        let chars = Array(date)
        if chars.count == 10, chars[4] == "-", chars[7] == "-", LocalDate(isoString: date) != nil {
            return date
        }
        if let when = ISOTimestamp.date(date) {
            return LocalDate(date: when, calendar: calendar).isoString
        }
        return date
    }

    /// "HH:mm" (or "H:mm") to minutes of the day; nil when malformed.
    public static func hhmmToMinutes(_ text: String?) -> Int? {
        guard let text = text else { return nil }
        let parts = text.split(separator: ":", omittingEmptySubsequences: false)
        guard parts.count == 2, parts[0].count >= 1, parts[0].count <= 2, parts[1].count == 2 else { return nil }
        guard parts[0].allSatisfy({ $0.isASCII && $0.isNumber }), parts[1].allSatisfy({ $0.isASCII && $0.isNumber }) else { return nil }
        guard let h = Int(parts[0]), let m = Int(parts[1]) else { return nil }
        if h > 23 || m > 59 { return nil }
        return h * 60 + m
    }

    private static let weekdayNames: [String: Int] = [
        "monday": 1, "tuesday": 2, "wednesday": 3, "thursday": 4, "friday": 5, "saturday": 6, "sunday": 7,
        "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6, "sun": 7,
    ]

    /// English weekday name (legacy `dayOfWeek`) to ISO 1-7; nil when not recognised.
    public static func parseLegacyWeekday(_ name: String?) -> Int? {
        guard let name = name else { return nil }
        return weekdayNames[name.trimmingCharacters(in: .whitespaces).lowercased()]
    }

    // MARK: Profile

    private static func age(from birthDate: String, today: LocalDate) -> Double? {
        guard let birth = LocalDate(isoString: String(birthDate.prefix(10))) else { return nil }
        var years = today.year - birth.year
        if today.month < birth.month || (today.month == birth.month && today.day < birth.day) { years -= 1 }
        return years > 0 ? Double(years) : nil
    }

    /// Preferences win; otherwise the latest measurement supplies height (inches to cm), age, gender, weight and
    /// body fat.
    public static func resolveProfile(_ prefs: FitnessPrefs?, entries: [FitnessEntry], today: LocalDate) -> FitnessProfile {
        let sorted = StableSort.sorted(entries) { $0.date < $1.date }
        func last(_ pick: (FitnessEntry) -> Double?) -> Double? {
            for entry in sorted.reversed() {
                if let value = pick(entry), value > 0 { return value }
            }
            return nil
        }
        let p = prefs?.profile
        var gender: String? = nil
        for entry in sorted.reversed() {
            if let g = entry.gender, !g.isEmpty {
                gender = g
                break
            }
        }
        let sexText = p?.sex ?? gender
        let heightIn = last { $0.height }
        var ageValue: Double? = nil
        if let birth = p?.birthDate { ageValue = age(from: birth, today: today) }
        if ageValue == nil { ageValue = last { $0.age } }
        var heightCm = p?.heightCm
        if heightCm == nil, let inches = heightIn {
            heightCm = Rounding.jsRound(FitnessCalc.inToCm(inches) * 10) / 10
        }
        return FitnessProfile(
            sex: sexText.flatMap { FitnessSex(rawValue: $0) },
            age: ageValue,
            heightCm: heightCm,
            weightKg: last { $0.weight },
            bodyFatPct: last { $0.bodyFat },
            activity: p?.activity.flatMap { ActivityLevel(rawValue: $0) }
        )
    }

    // MARK: Steps

    /// One rule for the day's steps: the Health total when present, else the manual total plus walk sessions
    /// (never walks on top of Health).
    public static func stepsForDay(_ day: FitnessDayLog?, sessions: [WalkSession], key: String, calendar: Calendar = .current) -> StepsForDay {
        if let health = day?.healthSteps { return StepsForDay(steps: health, source: .health) }
        let todays = sessions.filter { session in
            guard let when = ISOTimestamp.date(session.startTime) else { return false }
            return LocalDate(date: when, calendar: calendar).isoString == key
        }
        let walks = todays.reduce(0) { $0 + ($1.healthKitSteps ?? $1.steps) }
        if let manual = day?.steps { return StepsForDay(steps: manual + walks, source: .manual) }
        return StepsForDay(steps: walks, source: todays.isEmpty ? .none : .walks)
    }

    /// Steps of today for the dashboard.
    public static func todaySteps(sessions: [WalkSession], today: LocalDate, log: [String: FitnessDayLog], calendar: Calendar = .current) -> Double {
        let key = dayKey(today)
        return stepsForDay(log[key], sessions: sessions, key: key, calendar: calendar).steps
    }

    // MARK: Workout schedule

    /// Valid ISO weekdays of a workout day: `weekdays`, else the legacy English `dayOfWeek`, else none.
    public static func weekdaysOf(_ day: WorkoutDay) -> [Int] {
        let own = (day.weekdays ?? []).filter { $0 >= 1 && $0 <= 7 }
        if !own.isEmpty { return Array(Set(own)).sorted() }
        if let legacy = parseLegacyWeekday(day.dayOfWeek) { return [legacy] }
        return []
    }

    public static func buildWeekSchedule(_ plans: [WorkoutPlan]) -> [Int: [PlannedWorkout]] {
        var out: [Int: [PlannedWorkout]] = [1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: []]
        for plan in plans {
            for day in plan.workoutDays {
                for weekday in weekdaysOf(day) {
                    out[weekday, default: []].append(PlannedWorkout(
                        planId: plan.id,
                        dayId: day.id,
                        name: day.name.isEmpty ? plan.planName : day.name,
                        exercises: day.exercises.count
                    ))
                }
            }
        }
        return out
    }

    public static func plannedForDate(_ plans: [WorkoutPlan], date: LocalDate) -> [PlannedWorkout] {
        buildWeekSchedule(plans)[date.isoWeekday] ?? []
    }

    public static func unscheduledDays(_ plans: [WorkoutPlan]) -> [PlannedWorkout] {
        var out: [PlannedWorkout] = []
        for plan in plans {
            for day in plan.workoutDays where weekdaysOf(day).isEmpty {
                out.append(PlannedWorkout(
                    planId: plan.id,
                    dayId: day.id,
                    name: day.name.isEmpty ? plan.planName : day.name,
                    exercises: day.exercises.count
                ))
            }
        }
        return out
    }

    public static func isWorkoutDone(_ day: FitnessDayLog?, planId: String, dayId: String) -> Bool {
        (day?.workouts ?? []).contains { $0.planId == planId && $0.dayId == dayId }
    }

    // MARK: Day progress and streak

    private static func fraction(_ value: Double, _ target: Double?) -> Double? {
        guard let target = target, target > 0 else { return nil }
        return max(0, value) / target
    }

    /// Fractions per ring (uncapped, for display) and the day score: mean of the enabled targets, each capped at 1.
    public static func dayProgress(_ i: DayProgressInput) -> DayProgress {
        let steps = RingValue(value: i.steps, target: i.stepGoal, fraction: fraction(i.steps, i.stepGoal))
        let water = RingValue(value: i.waterMl, target: i.waterTarget, fraction: fraction(i.waterMl, i.waterTarget))
        let calFraction = fraction(i.eatenKcal, i.kcalTarget)
        var overBy = 0
        if let target = i.kcalTarget, target > 0, let f = calFraction, f > 1.1 {
            overBy = Int(Rounding.jsRound(i.eatenKcal - target))
        }
        let calories = CaloriesRing(value: i.eatenKcal, target: i.kcalTarget, fraction: calFraction, over: overBy > 0, overBy: overBy)
        var workoutFraction: Double? = nil
        if i.workoutPlanned { workoutFraction = i.workoutDone ? 1 : 0 }
        let workout = WorkoutRing(fraction: workoutFraction, planned: i.workoutPlanned, done: i.workoutDone)

        var parts: [Double] = []
        if let f = steps.fraction { parts.append(min(1, f)) }
        if let f = water.fraction { parts.append(min(1, f)) }
        if let cf = calFraction, i.mealsExist || i.eatenKcal > 0 {
            if i.mealsExist, let adherence = i.adherence {
                parts.append(min(1, Double(adherence) / 100))
            } else {
                parts.append(min(1, cf))
            }
        }
        if let f = workout.fraction { parts.append(f) }
        var score: Int? = nil
        if !parts.isEmpty {
            score = Int(Rounding.jsRound(parts.reduce(0, +) / Double(parts.count) * 100))
        }
        return DayProgress(steps: steps, water: water, calories: calories, workout: workout, score: score)
    }

    /// Consecutive past days (ending yesterday) whose score is at least `streakMinScore`; today adds one once met and
    /// never breaks the streak while in progress. Days without any log are misses; counting starts at the first
    /// logged day. `loggedDays` are the keys of the fitness log.
    public static func streak(loggedDays: [String], today: LocalDate, isDayMet: (String) -> Bool) -> Int {
        let keys = loggedDays.sorted()
        guard let first = keys.first else { return 0 }
        let logged = Set(keys)
        let todayKey = dayKey(today)
        var n = 0
        var back = 1
        while back <= FitnessConstants.fitnessLogKeepDays {
            let k = dayKey(addDays(today, -back))
            if k < first || !logged.contains(k) || !isDayMet(k) { break }
            n += 1
            back += 1
        }
        if logged.contains(todayKey) && isDayMet(todayKey) { n += 1 }
        return n
    }

    /// Drops detail older than `keep` days; returns the same log when nothing is pruned.
    public static func pruneFitnessLog(_ log: [String: FitnessDayLog], today: LocalDate, keep: Int = FitnessConstants.fitnessLogKeepDays) -> [String: FitnessDayLog] {
        let cut = dayKey(addDays(today, -keep))
        if !log.keys.contains(where: { $0 < cut }) { return log }
        return log.filter { $0.key >= cut }
    }

    /// Score a stored day against the user's targets (used for the streak, week summary and water/step goals).
    public static func progressForKey(_ ctx: DayContext, key: String, calendar: Calendar = .current) -> DayScore {
        let day = ctx.log[key]
        let planned: [PlannedWorkout]
        if let date = parseDayKey(key) {
            planned = plannedForDate(ctx.plans, date: date)
        } else {
            planned = []
        }
        let done = !(day?.workouts ?? []).isEmpty && planned.contains { isWorkoutDone(day, planId: $0.planId, dayId: $0.dayId) }
        let adherence = Nutrition.dietAdherence(meals: ctx.meals, done: day?.mealsDone ?? [], extraKcal: day?.extraKcal ?? 0, targetKcal: ctx.kcalTarget)
        let progress = dayProgress(DayProgressInput(
            steps: stepsForDay(day, sessions: ctx.sessions, key: key, calendar: calendar).steps,
            stepGoal: ctx.stepGoal,
            waterMl: day?.waterMl ?? 0,
            waterTarget: ctx.waterTarget,
            eatenKcal: Nutrition.eatenKcal(meals: ctx.meals, done: day?.mealsDone ?? [], extraKcal: day?.extraKcal ?? 0),
            kcalTarget: ctx.kcalTarget,
            mealsExist: !ctx.meals.isEmpty,
            adherence: adherence,
            workoutPlanned: !planned.isEmpty,
            workoutDone: done
        ))
        return DayScore(progress: progress, adherence: adherence)
    }

    public static func isDayMet(_ ctx: DayContext, key: String, calendar: Calendar = .current) -> Bool {
        (progressForKey(ctx, key: key, calendar: calendar).progress.score ?? 0) >= FitnessConstants.streakMinScore
    }

    // MARK: Weekly summary

    public static func weeklySummary(today: LocalDate, ctx: DayContext, entries: [FitnessEntry], calendar: Calendar = .current) -> WeeklySummary {
        let keys = weekKeys(today)
        let todayKey = dayKey(today)
        let days = keys.map { key -> WeekDay in
            let steps = stepsForDay(ctx.log[key], sessions: ctx.sessions, key: key, calendar: calendar).steps
            let met = (ctx.stepGoal ?? 0) > 0 && steps >= (ctx.stepGoal ?? 0)
            return WeekDay(key: key, steps: steps, metGoal: met, future: key > todayKey, hasData: steps > 0)
        }
        let elapsed = days.filter { !$0.future }
        let avgSteps = elapsed.isEmpty ? 0 : Int(Rounding.jsRound(elapsed.reduce(0) { $0 + $1.steps } / Double(elapsed.count)))

        var workoutsDone = 0
        var workoutsPlanned = 0
        var adherences: [Double] = []
        var waterGoalDays = 0
        for key in keys {
            var planned: [PlannedWorkout] = []
            if let date = parseDayKey(key) { planned = plannedForDate(ctx.plans, date: date) }
            workoutsPlanned += planned.count
            if key > todayKey { continue }
            let day = ctx.log[key]
            workoutsDone += planned.filter { isWorkoutDone(day, planId: $0.planId, dayId: $0.dayId) }.count
            if let target = ctx.waterTarget, target > 0, (day?.waterMl ?? 0) >= target { waterGoalDays += 1 }
            if let present = day {
                if let a = Nutrition.dietAdherence(meals: ctx.meals, done: present.mealsDone ?? [], extraKcal: present.extraKcal ?? 0, targetKcal: ctx.kcalTarget) {
                    adherences.append(Double(a))
                }
            }
        }

        var weighed: [(k: String, w: Double)] = []
        for entry in entries {
            if let weight = entry.weight, weight > 0 { weighed.append((entryKey(entry.date, calendar: calendar), weight)) }
        }
        weighed = StableSort.sorted(weighed) { $0.k < $1.k }
        let inWeek = weighed.filter { $0.k >= keys[0] && $0.k <= keys[6] }
        let before = weighed.last(where: { $0.k < keys[0] })
        var weightChangeKg: Double? = nil
        if let latest = inWeek.last {
            var base: (k: String, w: Double)? = before
            if base == nil && inWeek.count > 1 { base = inWeek.first }
            if let b = base {
                weightChangeKg = Rounding.jsRound((latest.w - b.w) * 10) / 10
            }
        }
        return WeeklySummary(
            avgSteps: avgSteps,
            stepGoalDays: days.filter { $0.metGoal }.count,
            workoutsDone: workoutsDone,
            workoutsPlanned: workoutsPlanned,
            dietAdherence: adherences.isEmpty ? nil : Int(Rounding.jsRound(adherences.reduce(0, +) / Double(adherences.count))),
            waterGoalDays: waterGoalDays,
            weightChangeKg: weightChangeKg,
            days: days
        )
    }

    // MARK: Weight projection

    public static func projectWeight(_ entries: [FitnessEntry], targets: FitnessTargets?, today: LocalDate, calendar: Calendar = .current) -> WeightProjection {
        var weighed: [(k: String, w: Double)] = []
        for entry in entries {
            if let weight = entry.weight, weight > 0 { weighed.append((entryKey(entry.date, calendar: calendar), weight)) }
        }
        weighed = StableSort.sorted(weighed) { $0.k < $1.k }
        var targetKg: Double? = nil
        if let t = targets?.weightKg, t > 0 { targetKg = t }
        let none = WeightProjection(
            currentKg: nil, startKg: nil, targetKg: targetKg, remainingKg: nil, progressFraction: 0,
            slopeKgPerWeek: nil, etaDate: nil, status: .none, far: false
        )
        guard let latest = weighed.last, let first = weighed.first else { return none }
        let currentKg = latest.w
        let startKg = targets?.startWeightKg ?? first.w
        guard let target = targetKg else {
            var out = none
            out.currentKg = currentKg
            out.startKg = startKg
            return out
        }
        let remainingKg = Rounding.jsRound((target - currentKg) * 100) / 100
        let span = target - startKg
        var progressFraction: Double
        if span == 0 {
            progressFraction = abs(remainingKg) <= 0.1 ? 1 : 0
        } else {
            progressFraction = min(1, max(0, (currentKg - startKg) / span))
        }
        var base = WeightProjection(
            currentKg: currentKg, startKg: startKg, targetKg: target, remainingKg: remainingKg,
            progressFraction: progressFraction, slopeKgPerWeek: nil, etaDate: nil, status: .none, far: false
        )
        if abs(remainingKg) <= 0.1 {
            base.progressFraction = 1
            base.status = .reached
            return base
        }

        let todayKey = dayKey(today)
        let recent = weighed.filter { daysBetween($0.k, todayKey) <= FitnessConstants.weightForecastDays && $0.k <= todayKey }
        guard recent.count >= 3, let recentFirst = recent.first, let recentLast = recent.last,
              daysBetween(recentFirst.k, recentLast.k) >= 7 else {
            base.status = .insufficient
            return base
        }

        let xs = recent.map { Double(daysBetween(recentFirst.k, $0.k)) }
        let mx = xs.reduce(0, +) / Double(xs.count)
        let my = recent.reduce(0) { $0 + $1.w } / Double(recent.count)
        var den = 0.0
        var num = 0.0
        for (index, x) in xs.enumerated() {
            den += (x - mx) * (x - mx)
            num += (x - mx) * (recent[index].w - my)
        }
        let slopeKgPerWeek = den == 0 ? 0 : (num / den) * 7
        base.slopeKgPerWeek = Rounding.jsRound(slopeKgPerWeek * 100) / 100
        if abs(slopeKgPerWeek) < 0.05 {
            base.status = .flat
            return base
        }
        let slopeSign: Double = slopeKgPerWeek > 0 ? 1 : (slopeKgPerWeek < 0 ? -1 : 0)
        let remainingSign: Double = remainingKg > 0 ? 1 : (remainingKg < 0 ? -1 : 0)
        if slopeSign != remainingSign {
            base.status = .away
            return base
        }
        let days = Int((remainingKg / slopeKgPerWeek * 7).rounded(.up))
        base.status = .toward
        if days > maxEtaDays {
            base.far = true
            return base
        }
        base.etaDate = addDays(today, days)
        return base
    }

    // MARK: Assistant

    /// Share of the waking window already elapsed, 0...1 (window as minutes since midnight).
    public static func expectedFraction(nowMinute: Int, windowStart: Int, windowEnd: Int) -> Double {
        if windowEnd <= windowStart { return 1 }
        return min(1, max(0, Double(nowMinute - windowStart) / Double(windowEnd - windowStart)))
    }

    /// Same with `HH:mm` strings (a malformed start reads as 0, a malformed end as 1440).
    public static func expectedFraction(now: LocalDateTime, windowStart: String, windowEnd: String) -> Double {
        expectedFraction(
            nowMinute: now.minuteOfDay,
            windowStart: hhmmToMinutes(windowStart) ?? 0,
            windowEnd: hhmmToMinutes(windowEnd) ?? 1440
        )
    }

    /// The single most useful next step, by fixed priority (design spec 19.4).
    public static func nextBestAction(_ i: CoachInput) -> CoachAction {
        let start = i.windowStart ?? "08:00"
        let end = i.windowEnd ?? "21:00"
        let nowMin = i.now.minuteOfDay
        let expected = expectedFraction(now: i.now, windowStart: start, windowEnd: end)

        if !i.hasTargets && !i.hasProfile { return CoachAction(kind: .setup, params: [:], cta: .targets) }
        if i.workoutPlanned && !i.workoutDone {
            let at = hhmmToMinutes(i.workoutTime ?? "17:30") ?? (17 * 60 + 30)
            if nowMin >= at - workoutLeadMin {
                return CoachAction(kind: .workout, params: ["name": i.workoutName ?? ""], cta: .workout)
            }
        }
        if let water = i.waterFraction, water < expected - coachLag {
            return CoachAction(kind: .water, params: [:], cta: .drink)
        }
        if let steps = i.stepsFraction, nowMin >= 12 * 60, steps < expected - coachLag {
            let count = Int(Rounding.jsRound(max(0, i.stepsRemaining)))
            return CoachAction(kind: .steps, params: ["count": String(count)], cta: .walk)
        }
        let due = i.meals.first { meal in
            guard let at = hhmmToMinutes(meal.time) else { return false }
            return !meal.done && nowMin >= at + mealGraceMin
        }
        if let meal = due { return CoachAction(kind: .meal, params: ["meal": meal.name], cta: .meal) }
        if i.allMet { return CoachAction(kind: .done, params: [:], cta: nil) }
        return CoachAction(kind: .idle, params: [:], cta: nil)
    }

    // MARK: Editing helpers

    /// Immutable patch of one day in the log.
    public static func patchDay(_ log: [String: FitnessDayLog], key: String, _ mutate: (inout FitnessDayLog) -> Void) -> [String: FitnessDayLog] {
        var next = log
        var entry = next[key] ?? FitnessDayLog()
        mutate(&entry)
        next[key] = entry
        return next
    }

    /// New plans with one workout day assigned to exactly `weekdays` (the legacy `dayOfWeek` hint is dropped once edited).
    public static func withWeekdays(_ plans: [WorkoutPlan], planId: String, dayId: String, weekdays: [Int]) -> [WorkoutPlan] {
        let clean = Array(Set(weekdays.filter { $0 >= 1 && $0 <= 7 })).sorted()
        return plans.map { plan -> WorkoutPlan in
            if plan.id != planId { return plan }
            var copy = plan
            copy.workoutDays = plan.workoutDays.map { day -> WorkoutDay in
                if day.id != dayId { return day }
                var changed = day
                changed.weekdays = clean
                changed.dayOfWeek = nil
                return changed
            }
            return copy
        }
    }

    /// `weeks` rows of seven days (Mon-Sun), oldest first, the last row being the current week.
    public static func workoutHistory(today: LocalDate, log: [String: FitnessDayLog], plans: [WorkoutPlan], weeks: Int = 4) -> [[HistoryCell]] {
        let todayKey = dayKey(today)
        var rows: [[HistoryCell]] = []
        var w = 0
        while w < weeks {
            let monday = addDays(today, -(today.isoWeekday - 1) - 7 * (weeks - 1 - w))
            var row: [HistoryCell] = []
            for i in 0..<7 {
                let date = addDays(monday, i)
                let key = dayKey(date)
                let planned = plannedForDate(plans, date: date)
                let done = !planned.isEmpty && planned.allSatisfy { isWorkoutDone(log[key], planId: $0.planId, dayId: $0.dayId) }
                row.append(HistoryCell(key: key, planned: !planned.isEmpty, done: done, future: key > todayKey))
            }
            rows.append(row)
            w += 1
        }
        return rows
    }
}
