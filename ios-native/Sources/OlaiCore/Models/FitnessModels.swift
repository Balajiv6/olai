import Foundation

// Fitness models. Mirror `FitnessPrefs`, `ReminderSettings`, `FitnessDayLog`, `FitnessEntry`, `WorkoutPlan`,
// `WalkSession` in client/src/types/index.ts. Everything decodes leniently; structs with an `extras` property
// carry unknown keys through a load and save.

/// A meal slot of the diet plan (`settings.fitness.meals`).
public struct MealSlot: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var name: String
    /// HH:mm
    public var time: String?
    public var kcal: Double
    public var note: String?
    public var extras: [String: JSONValue]

    public init(id: String = "", name: String = "", time: String? = nil, kcal: Double = 0, note: String? = nil, extras: [String: JSONValue] = [:]) {
        self.id = id
        self.name = name
        self.time = time
        self.kcal = kcal
        self.note = note
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["id", "name", "time", "kcal", "note"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        name = c.str("name")
        time = c.strOpt("time")
        kcal = c.dbl("kcal")
        note = c.strOpt("note")
        extras = ExtrasCodec.read(c, known: MealSlot.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(name, "name")
        try c.putIfPresent(time, "time")
        try c.put(kcal, "kcal")
        try c.putIfPresent(note, "note")
        try ExtrasCodec.write(extras, known: MealSlot.knownKeys, to: &c)
    }
}

public struct FitnessProfilePrefs: Codable, Equatable, Sendable {
    /// "male" | "female"
    public var sex: String?
    /// YYYY-MM-DD
    public var birthDate: String?
    public var heightCm: Double?
    /// "sedentary" | "light" | "moderate" | "active" | "veryActive"
    public var activity: String?
    public var extras: [String: JSONValue]

    public init(sex: String? = nil, birthDate: String? = nil, heightCm: Double? = nil, activity: String? = nil, extras: [String: JSONValue] = [:]) {
        self.sex = sex
        self.birthDate = birthDate
        self.heightCm = heightCm
        self.activity = activity
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["sex", "birthDate", "heightCm", "activity"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        sex = c.strOpt("sex")
        birthDate = c.strOpt("birthDate")
        heightCm = c.dblOpt("heightCm")
        activity = c.strOpt("activity")
        extras = ExtrasCodec.read(c, known: FitnessProfilePrefs.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.putIfPresent(sex, "sex")
        try c.putIfPresent(birthDate, "birthDate")
        try c.putIfPresent(heightCm, "heightCm")
        try c.putIfPresent(activity, "activity")
        try ExtrasCodec.write(extras, known: FitnessProfilePrefs.knownKeys, to: &c)
    }
}

public struct FitnessTargets: Codable, Equatable, Sendable {
    public var stepsPerDay: Double?
    public var weightKg: Double?
    public var paceKgPerWeek: Double?
    public var bodyFatPct: Double?
    public var waistCm: Double?
    public var workoutsPerWeek: Double?
    /// nil = automatic (33 ml per kg).
    public var waterMl: Double?
    public var startWeightKg: Double?
    public var startedOn: String?
    public var extras: [String: JSONValue]

    public init(
        stepsPerDay: Double? = nil,
        weightKg: Double? = nil,
        paceKgPerWeek: Double? = nil,
        bodyFatPct: Double? = nil,
        waistCm: Double? = nil,
        workoutsPerWeek: Double? = nil,
        waterMl: Double? = nil,
        startWeightKg: Double? = nil,
        startedOn: String? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.stepsPerDay = stepsPerDay
        self.weightKg = weightKg
        self.paceKgPerWeek = paceKgPerWeek
        self.bodyFatPct = bodyFatPct
        self.waistCm = waistCm
        self.workoutsPerWeek = workoutsPerWeek
        self.waterMl = waterMl
        self.startWeightKg = startWeightKg
        self.startedOn = startedOn
        self.extras = extras
    }

    static let knownKeys: Set<String> = [
        "stepsPerDay", "weightKg", "paceKgPerWeek", "bodyFatPct", "waistCm", "workoutsPerWeek",
        "waterMl", "startWeightKg", "startedOn",
    ]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        stepsPerDay = c.dblOpt("stepsPerDay")
        weightKg = c.dblOpt("weightKg")
        paceKgPerWeek = c.dblOpt("paceKgPerWeek")
        bodyFatPct = c.dblOpt("bodyFatPct")
        waistCm = c.dblOpt("waistCm")
        workoutsPerWeek = c.dblOpt("workoutsPerWeek")
        waterMl = c.dblOpt("waterMl")
        startWeightKg = c.dblOpt("startWeightKg")
        startedOn = c.strOpt("startedOn")
        extras = ExtrasCodec.read(c, known: FitnessTargets.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.putIfPresent(stepsPerDay, "stepsPerDay")
        try c.putIfPresent(weightKg, "weightKg")
        try c.putIfPresent(paceKgPerWeek, "paceKgPerWeek")
        try c.putIfPresent(bodyFatPct, "bodyFatPct")
        try c.putIfPresent(waistCm, "waistCm")
        try c.putIfPresent(workoutsPerWeek, "workoutsPerWeek")
        try c.putIfPresent(waterMl, "waterMl")
        try c.putIfPresent(startWeightKg, "startWeightKg")
        try c.putIfPresent(startedOn, "startedOn")
        try ExtrasCodec.write(extras, known: FitnessTargets.knownKeys, to: &c)
    }
}

public struct FitnessCalorieSettings: Codable, Equatable, Sendable {
    /// "auto" | "manual"
    public var mode: String?
    public var manualKcal: Double?
    public var formulaId: String?
    public var extras: [String: JSONValue]

    public init(mode: String? = nil, manualKcal: Double? = nil, formulaId: String? = nil, extras: [String: JSONValue] = [:]) {
        self.mode = mode
        self.manualKcal = manualKcal
        self.formulaId = formulaId
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["mode", "manualKcal", "formulaId"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        mode = c.strOpt("mode")
        manualKcal = c.dblOpt("manualKcal")
        formulaId = c.strOpt("formulaId")
        extras = ExtrasCodec.read(c, known: FitnessCalorieSettings.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.putIfPresent(mode, "mode")
        try c.putIfPresent(manualKcal, "manualKcal")
        try c.putIfPresent(formulaId, "formulaId")
        try ExtrasCodec.write(extras, known: FitnessCalorieSettings.knownKeys, to: &c)
    }
}

// MARK: Reminder settings

public struct QuietWindow: Codable, Equatable, Sendable {
    public var start: String
    public var end: String

    public init(start: String = "22:00", end: String = "07:00") {
        self.start = start
        self.end = end
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        start = c.str("start", "22:00")
        end = c.str("end", "07:00")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(start, "start")
        try c.put(end, "end")
    }
}

public struct WaterReminder: Codable, Equatable, Sendable {
    public var on: Bool
    public var intervalMin: Int
    public var start: String
    public var end: String

    public init(on: Bool = false, intervalMin: Int = 60, start: String = "08:00", end: String = "21:00") {
        self.on = on
        self.intervalMin = intervalMin
        self.start = start
        self.end = end
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        on = c.bool("on")
        intervalMin = c.int("intervalMin", 60)
        start = c.str("start", "08:00")
        end = c.str("end", "21:00")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(on, "on")
        try c.put(intervalMin, "intervalMin")
        try c.put(start, "start")
        try c.put(end, "end")
    }
}

public struct StandReminder: Codable, Equatable, Sendable {
    public var on: Bool
    public var intervalMin: Int
    public var start: String
    public var end: String
    public var weekdaysOnly: Bool?

    public init(on: Bool = false, intervalMin: Int = 60, start: String = "09:00", end: String = "17:00", weekdaysOnly: Bool? = nil) {
        self.on = on
        self.intervalMin = intervalMin
        self.start = start
        self.end = end
        self.weekdaysOnly = weekdaysOnly
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        on = c.bool("on")
        intervalMin = c.int("intervalMin", 60)
        start = c.str("start", "09:00")
        end = c.str("end", "17:00")
        weekdaysOnly = c.boolOpt("weekdaysOnly")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(on, "on")
        try c.put(intervalMin, "intervalMin")
        try c.put(start, "start")
        try c.put(end, "end")
        try c.putIfPresent(weekdaysOnly, "weekdaysOnly")
    }
}

public struct DailyReminder: Codable, Equatable, Sendable {
    public var on: Bool
    public var times: [String]

    public init(on: Bool = false, times: [String] = ["19:00"]) {
        self.on = on
        self.times = times
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        on = c.bool("on")
        times = c.list("times")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(on, "on")
        try c.put(times, "times")
    }
}

public struct WorkoutReminder: Codable, Equatable, Sendable {
    public var on: Bool
    public var time: String

    public init(on: Bool = false, time: String = "17:30") {
        self.on = on
        self.time = time
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        on = c.bool("on")
        time = c.str("time", "17:30")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(on, "on")
        try c.put(time, "time")
    }
}

public struct MealReminder: Codable, Equatable, Sendable {
    public var on: Bool
    public var leadMin: Int

    public init(on: Bool = false, leadMin: Int = 10) {
        self.on = on
        self.leadMin = leadMin
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        on = c.bool("on")
        leadMin = c.int("leadMin", 10)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(on, "on")
        try c.put(leadMin, "leadMin")
    }
}

/// `settings.fitness.reminders`. Every part is optional, like the web type.
public struct ReminderSettings: Codable, Equatable, Sendable {
    public var master: Bool?
    public var quiet: QuietWindow?
    public var water: WaterReminder?
    public var stand: StandReminder?
    public var daily: DailyReminder?
    public var workout: WorkoutReminder?
    public var meal: MealReminder?
    public var extras: [String: JSONValue]

    public init(
        master: Bool? = nil,
        quiet: QuietWindow? = nil,
        water: WaterReminder? = nil,
        stand: StandReminder? = nil,
        daily: DailyReminder? = nil,
        workout: WorkoutReminder? = nil,
        meal: MealReminder? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.master = master
        self.quiet = quiet
        self.water = water
        self.stand = stand
        self.daily = daily
        self.workout = workout
        self.meal = meal
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["master", "quiet", "water", "stand", "daily", "workout", "meal"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        master = c.boolOpt("master")
        quiet = c.opt("quiet")
        water = c.opt("water")
        stand = c.opt("stand")
        daily = c.opt("daily")
        workout = c.opt("workout")
        meal = c.opt("meal")
        extras = ExtrasCodec.read(c, known: ReminderSettings.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.putIfPresent(master, "master")
        try c.putIfPresent(quiet, "quiet")
        try c.putIfPresent(water, "water")
        try c.putIfPresent(stand, "stand")
        try c.putIfPresent(daily, "daily")
        try c.putIfPresent(workout, "workout")
        try c.putIfPresent(meal, "meal")
        try ExtrasCodec.write(extras, known: ReminderSettings.knownKeys, to: &c)
    }
}

/// `settings.fitness`.
public struct FitnessPrefs: Codable, Equatable, Sendable {
    public var profile: FitnessProfilePrefs?
    public var targets: FitnessTargets?
    public var calories: FitnessCalorieSettings?
    public var glassMl: Double?
    /// nil = never configured; an empty array = the user removed every meal.
    public var meals: [MealSlot]?
    public var reminders: ReminderSettings?
    public var extras: [String: JSONValue]

    public init(
        profile: FitnessProfilePrefs? = nil,
        targets: FitnessTargets? = nil,
        calories: FitnessCalorieSettings? = nil,
        glassMl: Double? = nil,
        meals: [MealSlot]? = nil,
        reminders: ReminderSettings? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.profile = profile
        self.targets = targets
        self.calories = calories
        self.glassMl = glassMl
        self.meals = meals
        self.reminders = reminders
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["profile", "targets", "calories", "glassMl", "meals", "reminders"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        profile = c.opt("profile")
        targets = c.opt("targets")
        calories = c.opt("calories")
        glassMl = c.dblOpt("glassMl")
        meals = c.listOpt("meals")
        reminders = c.opt("reminders")
        extras = ExtrasCodec.read(c, known: FitnessPrefs.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.putIfPresent(profile, "profile")
        try c.putIfPresent(targets, "targets")
        try c.putIfPresent(calories, "calories")
        try c.putIfPresent(glassMl, "glassMl")
        try c.putIfPresent(meals, "meals")
        try c.putIfPresent(reminders, "reminders")
        try ExtrasCodec.write(extras, known: FitnessPrefs.knownKeys, to: &c)
    }
}

// MARK: Daily log, measurements, workouts, walks (typed views of AppData sections)

public struct WorkoutRef: Codable, Equatable, Hashable, Sendable {
    public var planId: String
    public var dayId: String

    public init(planId: String = "", dayId: String = "") {
        self.planId = planId
        self.dayId = dayId
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        planId = c.str("planId")
        dayId = c.str("dayId")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(planId, "planId")
        try c.put(dayId, "dayId")
    }
}

/// One small record per local day, keyed `YYYY-MM-DD` in `AppData.fitnessLog`.
public struct FitnessDayLog: Codable, Equatable, Sendable {
    /// Manual step total.
    public var steps: Double?
    public var healthSteps: Double?
    public var waterMl: Double?
    public var mealsDone: [String]?
    public var extraKcal: Double?
    public var workouts: [WorkoutRef]?
    public var extras: [String: JSONValue]

    public init(
        steps: Double? = nil,
        healthSteps: Double? = nil,
        waterMl: Double? = nil,
        mealsDone: [String]? = nil,
        extraKcal: Double? = nil,
        workouts: [WorkoutRef]? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.steps = steps
        self.healthSteps = healthSteps
        self.waterMl = waterMl
        self.mealsDone = mealsDone
        self.extraKcal = extraKcal
        self.workouts = workouts
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["steps", "healthSteps", "waterMl", "mealsDone", "extraKcal", "workouts"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        steps = c.dblOpt("steps")
        healthSteps = c.dblOpt("healthSteps")
        waterMl = c.dblOpt("waterMl")
        mealsDone = c.listOpt("mealsDone")
        extraKcal = c.dblOpt("extraKcal")
        workouts = c.listOpt("workouts")
        extras = ExtrasCodec.read(c, known: FitnessDayLog.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.putIfPresent(steps, "steps")
        try c.putIfPresent(healthSteps, "healthSteps")
        try c.putIfPresent(waterMl, "waterMl")
        try c.putIfPresent(mealsDone, "mealsDone")
        try c.putIfPresent(extraKcal, "extraKcal")
        try c.putIfPresent(workouts, "workouts")
        try ExtrasCodec.write(extras, known: FitnessDayLog.knownKeys, to: &c)
    }
}

/// A body measurement entry (`fitnessEntries`). Lengths are in inches, weight in kg (web convention).
/// Measurements the core does not use (shoulder, chest, ...) are carried in `extras`.
public struct FitnessEntry: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var person: String
    public var category: String?
    /// ISO date (YYYY-MM-DD) or a full ISO timestamp.
    public var date: String
    public var age: Double?
    /// "male" | "female"
    public var gender: String?
    /// Inches.
    public var height: Double?
    /// Kg.
    public var weight: Double?
    public var neck: Double?
    public var waist: Double?
    public var hips: Double?
    public var bmi: Double?
    public var bodyFat: Double?
    public var extras: [String: JSONValue]

    public init(
        id: String = "",
        person: String = "",
        category: String? = nil,
        date: String = "",
        age: Double? = nil,
        gender: String? = nil,
        height: Double? = nil,
        weight: Double? = nil,
        neck: Double? = nil,
        waist: Double? = nil,
        hips: Double? = nil,
        bmi: Double? = nil,
        bodyFat: Double? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.id = id
        self.person = person
        self.category = category
        self.date = date
        self.age = age
        self.gender = gender
        self.height = height
        self.weight = weight
        self.neck = neck
        self.waist = waist
        self.hips = hips
        self.bmi = bmi
        self.bodyFat = bodyFat
        self.extras = extras
    }

    static let knownKeys: Set<String> = [
        "id", "person", "category", "date", "age", "gender", "height", "weight", "neck", "waist", "hips", "bmi", "bodyFat",
    ]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        person = c.str("person")
        category = c.strOpt("category")
        date = c.str("date")
        age = c.dblOpt("age")
        gender = c.strOpt("gender")
        height = c.dblOpt("height")
        weight = c.dblOpt("weight")
        neck = c.dblOpt("neck")
        waist = c.dblOpt("waist")
        hips = c.dblOpt("hips")
        bmi = c.dblOpt("bmi")
        bodyFat = c.dblOpt("bodyFat")
        extras = ExtrasCodec.read(c, known: FitnessEntry.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(person, "person")
        try c.putIfPresent(category, "category")
        try c.put(date, "date")
        try c.putIfPresent(age, "age")
        try c.putIfPresent(gender, "gender")
        try c.putIfPresent(height, "height")
        try c.putIfPresent(weight, "weight")
        try c.putIfPresent(neck, "neck")
        try c.putIfPresent(waist, "waist")
        try c.putIfPresent(hips, "hips")
        try c.putIfPresent(bmi, "bmi")
        try c.putIfPresent(bodyFat, "bodyFat")
        try ExtrasCodec.write(extras, known: FitnessEntry.knownKeys, to: &c)
    }
}

public struct WorkoutDay: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var name: String
    /// Legacy English weekday hint ("Sunday").
    public var dayOfWeek: String?
    /// ISO weekdays this day is planned on (1 = Monday ... 7 = Sunday).
    public var weekdays: [Int]?
    /// Exercises are opaque to the core except for their count.
    public var exercises: [JSONValue]
    public var extras: [String: JSONValue]

    public init(
        id: String = "",
        name: String = "",
        dayOfWeek: String? = nil,
        weekdays: [Int]? = nil,
        exercises: [JSONValue] = [],
        extras: [String: JSONValue] = [:]
    ) {
        self.id = id
        self.name = name
        self.dayOfWeek = dayOfWeek
        self.weekdays = weekdays
        self.exercises = exercises
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["id", "name", "dayOfWeek", "weekdays", "exercises"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        name = c.str("name")
        dayOfWeek = c.strOpt("dayOfWeek")
        weekdays = c.listOpt("weekdays")
        exercises = c.list("exercises")
        extras = ExtrasCodec.read(c, known: WorkoutDay.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(name, "name")
        try c.putIfPresent(dayOfWeek, "dayOfWeek")
        try c.putIfPresent(weekdays, "weekdays")
        try c.put(exercises, "exercises")
        try ExtrasCodec.write(extras, known: WorkoutDay.knownKeys, to: &c)
    }
}

public struct WorkoutPlan: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var person: String
    public var planName: String
    public var workoutDays: [WorkoutDay]
    public var extras: [String: JSONValue]

    public init(id: String = "", person: String = "", planName: String = "", workoutDays: [WorkoutDay] = [], extras: [String: JSONValue] = [:]) {
        self.id = id
        self.person = person
        self.planName = planName
        self.workoutDays = workoutDays
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["id", "person", "planName", "workoutDays"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        person = c.str("person")
        planName = c.str("planName")
        workoutDays = c.list("workoutDays")
        extras = ExtrasCodec.read(c, known: WorkoutPlan.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(person, "person")
        try c.put(planName, "planName")
        try c.put(workoutDays, "workoutDays")
        try ExtrasCodec.write(extras, known: WorkoutPlan.knownKeys, to: &c)
    }
}

/// A recorded walk (`walkSessions`). The route and other details are carried in `extras`.
public struct WalkSession: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    /// ISO timestamp.
    public var startTime: String
    public var steps: Double
    public var healthKitSteps: Double?
    public var extras: [String: JSONValue]

    public init(id: String = "", startTime: String = "", steps: Double = 0, healthKitSteps: Double? = nil, extras: [String: JSONValue] = [:]) {
        self.id = id
        self.startTime = startTime
        self.steps = steps
        self.healthKitSteps = healthKitSteps
        self.extras = extras
    }

    static let knownKeys: Set<String> = ["id", "startTime", "steps", "healthKitSteps"]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        startTime = c.str("startTime")
        steps = c.dbl("steps")
        healthKitSteps = c.dblOpt("healthKitSteps")
        extras = ExtrasCodec.read(c, known: WalkSession.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(startTime, "startTime")
        try c.put(steps, "steps")
        try c.putIfPresent(healthKitSteps, "healthKitSteps")
        try ExtrasCodec.write(extras, known: WalkSession.knownKeys, to: &c)
    }
}
