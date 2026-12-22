import Foundation
import OlaiCore

/// Everything the Fitness screen shows for one day, computed from `AppData` by the Core. `now` is a parameter.
struct FitnessModel {
    let today: LocalDate
    let key: String
    let prefs: FitnessPrefs
    let targets: FitnessTargets
    let profile: FitnessProfile
    let stepGoal: Double
    let waterTarget: Double?
    let calorie: CalorieResult
    let kcalTarget: Double?
    let ctx: DayContext
    let dayLog: FitnessDayLog?
    let score: DayScore
    let planned: [PlannedWorkout]
    let workoutDone: Bool
    let steps: StepsForDay
    let weight: WeightProjection
    let week: WeeklySummary
    let streak: Int
    let hasTargets: Bool
    let meals: [MealSlot]
    let glassMl: Double
    let entries: [FitnessEntry]
    let plans: [WorkoutPlan]

    var progress: DayProgress { score.progress }

    init(data: AppData, now: Date) {
        self.init(
            data: data,
            now: now,
            entries: data.fitnessEntries,
            plans: data.workoutPlans,
            sessions: data.walkSessions,
            log: data.fitnessLog
        )
    }

    /// Takes the decoded sections explicitly so the store can pass its cached copies.
    init(
        data: AppData,
        now: Date,
        entries: [FitnessEntry],
        plans: [WorkoutPlan],
        sessions: [WalkSession],
        log: [String: FitnessDayLog]
    ) {
        let today = LocalDate(date: now)
        let key = FitnessHub.dayKey(today)
        let prefs = data.settings.fitness ?? FitnessPrefs()
        let targets = prefs.targets ?? FitnessTargets()
        let meals = prefs.meals ?? []

        let profile = FitnessHub.resolveProfile(prefs, entries: entries, today: today)
        let stepGoal = targets.stepsPerDay ?? FitnessConstants.dailyStepGoal
        var waterTarget: Double? = targets.waterMl
        if waterTarget == nil, let weightKg = profile.weightKg, weightKg > 0 {
            waterTarget = Nutrition.calcWaterTarget(weightKg: weightKg)
        }
        let calorie = Nutrition.calcCalorieTarget(
            profile,
            goal: CalorieGoal(targetWeightKg: targets.weightKg, paceKgPerWeek: targets.paceKgPerWeek),
            options: CalorieOptions(formulaId: prefs.calories?.formulaId)
        )
        var kcalTarget: Double? = calorie.target.map { Double($0.targetKcal) }
        if prefs.calories?.mode == "manual", let manual = prefs.calories?.manualKcal, manual > 0 {
            kcalTarget = manual
        }

        let ctx = DayContext(
            log: log,
            sessions: sessions,
            plans: plans,
            meals: meals,
            stepGoal: stepGoal,
            waterTarget: waterTarget,
            kcalTarget: kcalTarget
        )
        let dayLog = log[key]
        let planned = FitnessHub.plannedForDate(plans, date: today)

        self.today = today
        self.key = key
        self.prefs = prefs
        self.targets = targets
        self.profile = profile
        self.stepGoal = stepGoal
        self.waterTarget = waterTarget
        self.calorie = calorie
        self.kcalTarget = kcalTarget
        self.ctx = ctx
        self.dayLog = dayLog
        self.score = FitnessHub.progressForKey(ctx, key: key)
        self.planned = planned
        self.workoutDone = !planned.isEmpty && planned.allSatisfy { FitnessHub.isWorkoutDone(dayLog, planId: $0.planId, dayId: $0.dayId) }
        self.steps = FitnessHub.stepsForDay(dayLog, sessions: sessions, key: key)
        self.weight = FitnessHub.projectWeight(entries, targets: targets, today: today)
        self.week = FitnessHub.weeklySummary(today: today, ctx: ctx, entries: entries)
        self.streak = FitnessHub.streak(loggedDays: Array(log.keys), today: today, isDayMet: { FitnessHub.isDayMet(ctx, key: $0) })
        self.hasTargets = FitnessModel.anyTarget(targets)
        self.meals = meals
        self.glassMl = (prefs.glassMl ?? 0) > 0 ? (prefs.glassMl ?? FitnessConstants.defaultGlassMl) : FitnessConstants.defaultGlassMl
        self.entries = entries
        self.plans = plans
    }

    static func anyTarget(_ t: FitnessTargets) -> Bool {
        t.stepsPerDay != nil || t.weightKg != nil || t.paceKgPerWeek != nil || t.bodyFatPct != nil
            || t.waistCm != nil || t.workoutsPerWeek != nil || t.waterMl != nil
    }

    var mealsDone: [String] { dayLog?.mealsDone ?? [] }
    var extraKcal: Double { dayLog?.extraKcal ?? 0 }
    var waterMl: Double { dayLog?.waterMl ?? 0 }

    /// Entries that have a weight, oldest first.
    var weighIns: [FitnessEntry] {
        entries
            .filter { ($0.weight ?? 0) > 0 }
            .sorted { FitnessHub.entryKey($0.date) < FitnessHub.entryKey($1.date) }
    }

    /// The workout reminder time (default 17:30), used for the plan timeline and the coach.
    var workoutTime: String {
        prefs.reminders?.workout?.time ?? "17:30"
    }

    var workoutWeekdays: [Int] {
        var days: [Int] = []
        let schedule = FitnessHub.buildWeekSchedule(plans)
        for weekday in 1...7 where !(schedule[weekday] ?? []).isEmpty {
            days.append(weekday)
        }
        return days
    }

    func coachInput(now: Date) -> CoachInput {
        let coachMeals: [CoachMeal] = meals.map { meal in
            CoachMeal(id: meal.id, name: meal.name, time: meal.time, done: mealsDone.contains(meal.id))
        }
        return CoachInput(
            now: LocalDateTime(date: now),
            hasTargets: hasTargets,
            hasProfile: profile.sex != nil || profile.age != nil || profile.heightCm != nil || profile.weightKg != nil,
            workoutPlanned: !planned.isEmpty,
            workoutDone: workoutDone,
            workoutName: planned.first?.name,
            workoutTime: workoutTime,
            waterFraction: progress.water.fraction,
            stepsFraction: progress.steps.fraction,
            stepsRemaining: max(0, stepGoal - steps.steps),
            meals: coachMeals,
            allMet: FitnessHub.isDayMet(ctx, key: key)
        )
    }
}

/// Fitness actions on the shared store. All maths is in `OlaiCore` (`FitnessHub`, `Nutrition`, `Reminders`).
extension AppStore {
    func updateFitnessPrefs(_ change: (inout FitnessPrefs) -> Void) {
        update { data in
            var prefs = data.settings.fitness ?? FitnessPrefs()
            change(&prefs)
            data.settings.fitness = prefs
        }
    }

    /// Edits one day of the fitness log and prunes detail older than the retention window.
    func patchFitnessDay(key: String, today: LocalDate? = nil, _ mutate: (inout FitnessDayLog) -> Void) {
        // The store's clock is the only clock (a default argument cannot reference `self`).
        let pruneDay: LocalDate = today ?? self.today
        update { data in
            let patched = FitnessHub.patchDay(data.fitnessLog, key: key, mutate)
            data.fitnessLog = FitnessHub.pruneFitnessLog(patched, today: pruneDay)
        }
    }

    func addWater(ml: Double, key: String) {
        patchFitnessDay(key: key) { day in
            day.waterMl = max(0, (day.waterMl ?? 0) + ml)
        }
    }

    func setManualSteps(_ steps: Double?, key: String) {
        patchFitnessDay(key: key) { day in
            day.steps = steps
        }
    }

    func setHealthSteps(_ steps: Double, key: String) {
        patchFitnessDay(key: key) { day in
            day.healthSteps = steps
        }
    }

    func toggleMeal(id: String, key: String) {
        patchFitnessDay(key: key) { day in
            var done = day.mealsDone ?? []
            if let index = done.firstIndex(of: id) {
                done.remove(at: index)
            } else {
                done.append(id)
            }
            day.mealsDone = done
        }
    }

    func setExtraKcal(_ kcal: Double?, key: String) {
        patchFitnessDay(key: key) { day in
            day.extraKcal = kcal
        }
    }

    func toggleWorkout(planId: String, dayId: String, key: String) {
        patchFitnessDay(key: key) { day in
            var list = day.workouts ?? []
            if let index = list.firstIndex(where: { $0.planId == planId && $0.dayId == dayId }) {
                list.remove(at: index)
            } else {
                list.append(WorkoutRef(planId: planId, dayId: dayId))
            }
            day.workouts = list
        }
    }

    func setMeals(_ meals: [MealSlot]) {
        updateFitnessPrefs { $0.meals = meals }
    }

    /// Records a weigh-in, copying person, height, age and gender from the latest measurement.
    func addWeighIn(kg: Double, on day: LocalDate, id: String = UUID().uuidString.lowercased()) {
        let existing = fitnessEntries
        let latest = existing.sorted { FitnessHub.entryKey($0.date) < FitnessHub.entryKey($1.date) }.last
        let entry = FitnessEntry(
            id: id,
            person: latest?.person ?? "",
            category: latest?.category,
            date: day.isoString,
            age: latest?.age,
            gender: latest?.gender,
            height: latest?.height,
            weight: kg
        )
        update { $0.fitnessEntries = existing + [FitnessCalc.recalc(entry)] }
    }

    func removeWeighIn(id: String) {
        update { $0.fitnessEntries = $0.fitnessEntries.filter { $0.id != id } }
    }

    func setWorkoutWeekdays(planId: String, dayId: String, weekdays: [Int]) {
        update { $0.workoutPlans = FitnessHub.withWeekdays($0.workoutPlans, planId: planId, dayId: dayId, weekdays: weekdays) }
    }

    /// Adds a workout day (to the first plan, or a new plan) planned on the given ISO weekdays.
    func addWorkoutDay(name: String, weekdays: [Int], exercises: [JSONValue]) {
        update { data in
            var plans = data.workoutPlans
            let day = WorkoutDay(
                id: UUID().uuidString.lowercased(),
                name: name,
                weekdays: weekdays,
                exercises: exercises
            )
            if plans.isEmpty {
                plans = [WorkoutPlan(id: UUID().uuidString.lowercased(), person: "", planName: name, workoutDays: [day])]
            } else {
                plans[0].workoutDays.append(day)
            }
            data.workoutPlans = plans
        }
    }
}

extension AppStore {
    /// The Fitness model for `now`, built from the cached typed sections.
    func fitnessModel(now: Date) -> FitnessModel {
        FitnessModel(
            data: data,
            now: now,
            entries: fitnessEntries,
            plans: workoutPlans,
            sessions: walkSessions,
            log: fitnessLog
        )
    }
}
