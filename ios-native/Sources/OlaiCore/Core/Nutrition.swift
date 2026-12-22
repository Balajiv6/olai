import Foundation

// Port of client/src/constants/fitness.ts, utils/nutrition/formulas.ts, utils/nutrition/calories.ts and
// utils/fitnessCalc.ts.

public enum FitnessConstants {
    /// Daily steps goal default; `settings.fitness.targets.stepsPerDay` overrides it.
    public static let dailyStepGoal = 10000.0
    public static let defaultGlassMl = 250.0
    public static let waterMlPerKg = 33.0
    public static let waterMinMl = 1500.0
    public static let waterMaxMl = 4000.0
    public static let kcalPerKg = 7700.0
    public static let floorKcalMale = 1500
    public static let floorKcalFemale = 1200
    /// A day counts toward the streak when its score is at least this many percent.
    public static let streakMinScore = 80
    public static let maxMeals = 8
    public static let weightForecastDays = 28
    public static let reminderBudget = 60
    /// Days of per-day detail kept in `fitnessLog`.
    public static let fitnessLogKeepDays = 400

    /// Meal templates (3, 4 or 5 meals a day): slot ids with their default clock time.
    public static func defaultMeals(count: Int) -> [(id: String, time: String)] {
        switch count {
        case 3:
            return [("breakfast", "08:00"), ("lunch", "13:00"), ("dinner", "19:30")]
        case 5:
            return [("breakfast", "08:00"), ("snack", "10:30"), ("lunch", "13:00"), ("snack", "16:30"), ("dinner", "19:30")]
        default:
            return [("breakfast", "08:00"), ("lunch", "13:00"), ("snack", "16:30"), ("dinner", "19:30")]
        }
    }

    /// The reminder defaults (everything off).
    public static let defaultReminders = ReminderSettings(
        master: false,
        quiet: QuietWindow(start: "22:00", end: "07:00"),
        water: WaterReminder(on: false, intervalMin: 60, start: "08:00", end: "21:00"),
        stand: StandReminder(on: false, intervalMin: 60, start: "09:00", end: "17:00", weekdaysOnly: false),
        daily: DailyReminder(on: false, times: ["19:00"]),
        workout: WorkoutReminder(on: false, time: "17:30"),
        meal: MealReminder(on: false, leadMin: 10)
    )
}

public enum FitnessSex: String, Sendable {
    case male
    case female
}

public enum ActivityLevel: String, CaseIterable, Sendable {
    case sedentary
    case light
    case moderate
    case active
    case veryActive

    public var factor: Double {
        switch self {
        case .sedentary: return 1.2
        case .light: return 1.375
        case .moderate: return 1.55
        case .active: return 1.725
        case .veryActive: return 1.9
        }
    }
}

/// BMR formulas available to `Nutrition.calcCalorieTarget`.
public enum BmrFormulaId: String, CaseIterable, Sendable {
    case mifflinStJeor = "mifflin-st-jeor"
    case katchMcArdle = "katch-mcardle"
}

/// Inputs of the calorie maths. Every field is optional ("Partial" in the web app); a missing one is reported.
public struct FitnessProfile: Equatable, Sendable {
    public var sex: FitnessSex?
    public var age: Double?
    public var heightCm: Double?
    public var weightKg: Double?
    public var bodyFatPct: Double?
    public var activity: ActivityLevel?

    public init(
        sex: FitnessSex? = nil,
        age: Double? = nil,
        heightCm: Double? = nil,
        weightKg: Double? = nil,
        bodyFatPct: Double? = nil,
        activity: ActivityLevel? = nil
    ) {
        self.sex = sex
        self.age = age
        self.heightCm = heightCm
        self.weightKg = weightKg
        self.bodyFatPct = bodyFatPct
        self.activity = activity
    }
}

public struct CalorieGoal: Equatable, Sendable {
    public var targetWeightKg: Double?
    /// Magnitude, > 0.
    public var paceKgPerWeek: Double?

    public init(targetWeightKg: Double? = nil, paceKgPerWeek: Double? = nil) {
        self.targetWeightKg = targetWeightKg
        self.paceKgPerWeek = paceKgPerWeek
    }
}

public struct CalorieOptions: Equatable, Sendable {
    public var formulaId: String?
    public var kcalPerKg: Double?
    public var maxDeficitFraction: Double?
    public var maxLossKgPerWeek: Double?
    public var maxLossFractionPerWeek: Double?
    public var maxGainKgPerWeek: Double?
    public var floorKcalMale: Int?
    public var floorKcalFemale: Int?

    public init(
        formulaId: String? = nil,
        kcalPerKg: Double? = nil,
        maxDeficitFraction: Double? = nil,
        maxLossKgPerWeek: Double? = nil,
        maxLossFractionPerWeek: Double? = nil,
        maxGainKgPerWeek: Double? = nil,
        floorKcalMale: Int? = nil,
        floorKcalFemale: Int? = nil
    ) {
        self.formulaId = formulaId
        self.kcalPerKg = kcalPerKg
        self.maxDeficitFraction = maxDeficitFraction
        self.maxLossKgPerWeek = maxLossKgPerWeek
        self.maxLossFractionPerWeek = maxLossFractionPerWeek
        self.maxGainKgPerWeek = maxGainKgPerWeek
        self.floorKcalMale = floorKcalMale
        self.floorKcalFemale = floorKcalFemale
    }
}

public struct Macros: Equatable, Sendable {
    public var proteinG: Int
    public var carbsG: Int
    public var fatG: Int
}

public enum CalorieDirection: String, Sendable {
    case lose
    case maintain
    case gain
}

public enum MissingField: String, Sendable {
    case sex
    case age
    case heightCm
    case weightKg
    case activity
    case bodyFatPct
}

public enum CalorieClamp: String, Sendable {
    case rate
    case deficit
    case floor
}

public enum TargetBmiWarning: String, Sendable {
    case targetBmiLow
    case targetBmiHigh
}

public struct CalorieTarget: Equatable, Sendable {
    public var bmr: Int
    public var tdee: Int
    public var targetKcal: Int
    /// targetKcal - tdee (negative when losing weight).
    public var dailyDeltaKcal: Int
    public var direction: CalorieDirection
    public var appliedPaceKgPerWeek: Double
    public var clamped: [CalorieClamp]
    public var floorKcal: Int
    public var macros: Macros
    public var formulaId: String
    public var warnings: [TargetBmiWarning]
}

public enum CalorieResult: Equatable, Sendable {
    case ok(CalorieTarget)
    case missing([MissingField])

    /// The target when the calculation succeeded.
    public var target: CalorieTarget? {
        if case .ok(let value) = self { return value }
        return nil
    }
}

public enum Nutrition {
    /// Adherence: within +-10% of the target costs nothing, then the score falls to 0 over a further 30%.
    public static let adherenceBand = 0.1
    public static let adherenceFalloff = 0.3
    /// Deadband around the target weight: closer than this means maintain.
    public static let maintainDeadbandKg = 0.5
    public static let defaultLosePace = 0.5
    public static let defaultGainPace = 0.25
    public static let defaultFormula = BmrFormulaId.mifflinStJeor

    private static func pos(_ n: Double?) -> Bool {
        guard let value = n else { return false }
        return value.isFinite && value > 0
    }

    private static func round10(_ n: Double) -> Double {
        Rounding.jsRound(n / 10) * 10
    }

    private static func clamp(_ n: Double, _ lo: Double, _ hi: Double) -> Double {
        min(hi, max(lo, n))
    }

    // MARK: BMR

    /// Mifflin-St Jeor, kcal/day; nil when a required input is missing or not a positive finite number.
    public static func mifflinStJeor(_ p: FitnessProfile) -> Double? {
        guard let sex = p.sex, pos(p.age), pos(p.heightCm), pos(p.weightKg) else { return nil }
        let age = p.age ?? 0
        let height = p.heightCm ?? 0
        let weight = p.weightKg ?? 0
        return 10 * weight + 6.25 * height - 5 * age + (sex == .male ? 5 : -161)
    }

    /// Katch-McArdle, kcal/day; nil when weight or body fat is missing or invalid.
    public static func katchMcArdle(_ p: FitnessProfile) -> Double? {
        guard pos(p.weightKg), pos(p.bodyFatPct) else { return nil }
        let weight = p.weightKg ?? 0
        let fat = p.bodyFatPct ?? 0
        if fat >= 100 { return nil }
        return 370 + 21.6 * (weight * (1 - fat / 100))
    }

    public static func bmr(_ formula: BmrFormulaId, _ profile: FitnessProfile) -> Double? {
        switch formula {
        case .mifflinStJeor: return mifflinStJeor(profile)
        case .katchMcArdle: return katchMcArdle(profile)
        }
    }

    // MARK: Macros, water

    public static func calcMacros(targetKcal: Double, weightKg: Double, direction: CalorieDirection) -> Macros {
        let kcal = pos(targetKcal) ? targetKcal : 0
        let kg = pos(weightKg) ? weightKg : 0
        let perKg = direction == .maintain ? 1.2 : 1.6
        let protein = min(perKg * kg, (kcal * 0.35) / 4)
        let fat = (kcal * 0.25) / 9
        let carbs = max(0, (kcal - protein * 4 - fat * 9) / 4)
        return Macros(
            proteinG: Int(Rounding.jsRound(protein)),
            carbsG: Int(Rounding.jsRound(carbs)),
            fatG: Int(Rounding.jsRound(fat))
        )
    }

    /// Daily water target in ml: `mlPerKg` per kg, rounded to 50, clamped to 1500...4000.
    public static func calcWaterTarget(weightKg: Double, mlPerKg: Double = FitnessConstants.waterMlPerKg) -> Double {
        let raw = pos(weightKg) && pos(mlPerKg) ? weightKg * mlPerKg : 0
        return clamp(Rounding.jsRound(raw / 50) * 50, FitnessConstants.waterMinMl, FitnessConstants.waterMaxMl)
    }

    // MARK: Calorie target

    public static func calcCalorieTarget(
        _ profile: FitnessProfile,
        goal: CalorieGoal = CalorieGoal(),
        options: CalorieOptions = CalorieOptions()
    ) -> CalorieResult {
        var formula = defaultFormula
        if let requested = options.formulaId, let known = BmrFormulaId(rawValue: requested) {
            formula = known
        }
        let rawBmr = bmr(formula, profile)
        let factor = profile.activity?.factor
        guard let rawBmrValue = rawBmr, let activityFactor = factor else {
            var missing: [MissingField] = []
            if formula == .katchMcArdle {
                if !pos(profile.weightKg) { missing.append(.weightKg) }
                if !pos(profile.bodyFatPct) || (profile.bodyFatPct ?? 0) >= 100 { missing.append(.bodyFatPct) }
            } else {
                if profile.sex == nil { missing.append(.sex) }
                if !pos(profile.age) { missing.append(.age) }
                if !pos(profile.heightCm) { missing.append(.heightCm) }
                if !pos(profile.weightKg) { missing.append(.weightKg) }
            }
            if factor == nil { missing.append(.activity) }
            return .missing(missing)
        }

        let weightKg = profile.weightKg ?? 0
        let kcalPerKg = options.kcalPerKg ?? FitnessConstants.kcalPerKg
        let maxDeficit = options.maxDeficitFraction ?? 0.25
        let maxLoss = options.maxLossKgPerWeek ?? 1
        let maxLossFraction = options.maxLossFractionPerWeek ?? 0.01
        let maxGain = options.maxGainKgPerWeek ?? 0.5
        let floorMale = options.floorKcalMale ?? FitnessConstants.floorKcalMale
        let floorFemale = options.floorKcalFemale ?? FitnessConstants.floorKcalFemale
        // Katch-McArdle needs no sex, so it may be missing: then use the lower floor rather than assuming male.
        var floorKcal = min(floorMale, floorFemale)
        if profile.sex == .male {
            floorKcal = floorMale
        } else if profile.sex == .female {
            floorKcal = floorFemale
        }

        let bmrRounded = Rounding.jsRound(rawBmrValue)
        let tdee = Rounding.jsRound(rawBmrValue * activityFactor)
        var diff = 0.0
        if let target = goal.targetWeightKg, pos(target) { diff = target - weightKg }
        let direction: CalorieDirection = abs(diff) < maintainDeadbandKg ? .maintain : (diff < 0 ? .lose : .gain)
        var clamped: [CalorieClamp] = []

        var pace = 0.0
        var delta = 0.0
        var targetKcal = tdee
        if direction != .maintain {
            var wanted = direction == .lose ? defaultLosePace : defaultGainPace
            if let requested = goal.paceKgPerWeek, pos(requested) { wanted = requested }
            let cap = direction == .lose ? min(maxLoss, maxLossFraction * weightKg) : maxGain
            pace = min(wanted, cap)
            if pace < wanted { clamped.append(.rate) }
            delta = (pace * kcalPerKg) / 7
            if direction == .lose && delta > maxDeficit * tdee {
                delta = maxDeficit * tdee
                clamped.append(.deficit)
            }
            delta = Rounding.jsRound(delta)
            targetKcal = round10(direction == .lose ? tdee - delta : tdee + delta)
            if direction == .lose && targetKcal < Double(floorKcal) {
                targetKcal = Double(floorKcal)
                clamped.append(.floor)
            }
        } else if targetKcal < Double(floorKcal) {
            targetKcal = Double(floorKcal)
            clamped.append(.floor)
        }

        var warnings: [TargetBmiWarning] = []
        if let target = goal.targetWeightKg, pos(target), let height = profile.heightCm, pos(height) {
            let m = height / 100
            let bmi = target / (m * m)
            if bmi < 18.5 {
                warnings.append(.targetBmiLow)
            } else if bmi > 30 {
                warnings.append(.targetBmiHigh)
            }
        }

        let target = CalorieTarget(
            bmr: Int(bmrRounded),
            tdee: Int(tdee),
            targetKcal: Int(targetKcal),
            dailyDeltaKcal: Int(targetKcal) - Int(tdee),
            direction: direction,
            appliedPaceKgPerWeek: Rounding.jsRound(pace * 100) / 100,
            clamped: clamped,
            floorKcal: floorKcal,
            macros: calcMacros(targetKcal: targetKcal, weightKg: weightKg, direction: direction),
            formulaId: formula.rawValue,
            warnings: warnings
        )
        return .ok(target)
    }

    // MARK: Meals

    private static func slotWeight(_ slot: String) -> Double {
        switch slot {
        case "breakfast": return 25
        case "lunch": return 30
        case "snack": return 10
        case "dinner": return 30
        default: return 10
        }
    }

    /// kcal per slot id (breakfast/lunch/snack/dinner); multiples of 10, the last slot absorbs the remainder so
    /// the sum equals the target.
    public static func suggestMealSplit(targetKcal: Double, slots: [String]) -> [Int] {
        if slots.isEmpty { return [] }
        let total = pos(targetKcal) ? Rounding.jsRound(targetKcal) : 0
        let snackCount = slots.filter { $0 == "snack" }.count
        let weights = slots.map { slot -> Double in
            slot == "snack" && snackCount > 1 ? slotWeight("snack") / 2 : slotWeight(slot)
        }
        let sum = weights.reduce(0, +)
        var out = weights.map { round10(total * $0 / sum) }
        let head = out.dropLast().reduce(0, +)
        out[out.count - 1] = max(0, total - head)
        return out.map { Int($0) }
    }

    /// Kcal eaten by ticked meals plus extras.
    public static func eatenKcal(meals: [MealSlot], done: [String], extraKcal: Double = 0) -> Double {
        let ticked = meals.filter { done.contains($0.id) }.reduce(0) { $0 + $1.kcal }
        return ticked + (extraKcal.isFinite && extraKcal > 0 ? extraKcal : 0)
    }

    /// Day adherence 0...100 from "meals ticked" and "kcal near the target"; nil when neither can be judged.
    public static func dietAdherence(meals: [MealSlot], done: [String], extraKcal: Double = 0, targetKcal: Double?) -> Int? {
        var parts: [Double] = []
        if !meals.isEmpty {
            parts.append(Double(meals.filter { done.contains($0.id) }.count) / Double(meals.count) * 100)
        }
        let eaten = eatenKcal(meals: meals, done: done, extraKcal: extraKcal)
        if let target = targetKcal, pos(target), eaten > 0 {
            let deviation = abs(eaten / target - 1)
            parts.append(clamp(100 - max(0, deviation - adherenceBand) * (100 / adherenceFalloff), 0, 100))
        }
        if parts.isEmpty { return nil }
        return Int(Rounding.jsRound(parts.reduce(0, +) / Double(parts.count)))
    }
}

// MARK: Body measurements (fitnessCalc.ts)

public enum FitnessTone: String, Sendable {
    case info
    case ok
    case warn
    case bad
}

public enum FitnessCalc {
    public static func inToCm(_ inches: Double) -> Double { inches * 2.54 }

    /// BMI from height in inches and weight in kg (one decimal); nil when either is missing or not positive.
    public static func calcBmi(heightIn: Double?, weight: Double?) -> Double? {
        guard let h = heightIn, let w = weight, h > 0, w != 0 else { return nil }
        let heightCm = inToCm(h)
        return Rounding.jsRound(w / pow(heightCm / 100, 2) * 10) / 10
    }

    /// U.S. Navy circumference method; all lengths in inches. nil when an input is missing.
    public static func calcBodyFat(gender: String?, heightIn: Double?, waistIn: Double?, neckIn: Double?, hipsIn: Double?) -> Double? {
        guard let g = gender, !g.isEmpty, let h = heightIn, let waist = waistIn, let neck = neckIn, h != 0, waist != 0, neck != 0, h > 0 else {
            return nil
        }
        let heightCm = inToCm(h)
        let waistCm = inToCm(waist)
        let neckCm = inToCm(neck)
        if g == "male" {
            let diff = waistCm - neckCm
            if diff <= 0 { return nil }
            let bf = 86.010 * log10(diff) - 70.041 * log10(heightCm) + 36.76
            return Rounding.jsRound(bf * 10) / 10
        }
        guard let hips = hipsIn, hips != 0 else { return nil }
        let hipsCm = inToCm(hips)
        let diff = waistCm + hipsCm - neckCm
        if diff <= 0 { return nil }
        let bf = 163.205 * log10(diff) - 97.684 * log10(heightCm) - 78.387
        return Rounding.jsRound(bf * 10) / 10
    }

    /// The entry with BMI and body fat recalculated from its measurements.
    public static func recalc(_ entry: FitnessEntry) -> FitnessEntry {
        var copy = entry
        copy.bmi = calcBmi(heightIn: entry.height, weight: entry.weight)
        copy.bodyFat = calcBodyFat(gender: entry.gender, heightIn: entry.height, waistIn: entry.waist, neckIn: entry.neck, hipsIn: entry.hips)
        return copy
    }

    /// Chip tone for a BMI value (text always accompanies it).
    public static func bmiTone(_ bmi: Double) -> FitnessTone {
        bmi < 18.5 ? .info : bmi < 25 ? .ok : bmi < 30 ? .warn : .bad
    }

    /// Chip tone for a body-fat percentage.
    public static func bodyFatTone(_ bodyFat: Double) -> FitnessTone {
        bodyFat < 14 ? .info : bodyFat < 21 ? .ok : bodyFat < 31 ? .warn : .bad
    }

    /// Which inputs are missing so body fat could not be calculated.
    public static func missingBodyFatFields(_ e: FitnessEntry) -> [String] {
        var missing: [String] = []
        if (e.gender ?? "").isEmpty { missing.append("gender") }
        if (e.height ?? 0) == 0 { missing.append("height") }
        if (e.waist ?? 0) == 0 { missing.append("waist") }
        if (e.neck ?? 0) == 0 { missing.append("neck") }
        if e.gender == "female" && (e.hips ?? 0) == 0 { missing.append("hips") }
        return missing
    }

    /// Weight change of an entry vs the nearest earlier entry that has a weight (1 decimal); nil when not comparable.
    public static func weightDelta(_ entries: [FitnessEntry], entry: FitnessEntry) -> Double? {
        guard let weight = entry.weight, weight != 0 else { return nil }
        let earlier = entries.filter { ($0.weight ?? 0) > 0 && $0.date < entry.date }
        guard let previous = earlier.max(by: { $0.date < $1.date }), let previousWeight = previous.weight else { return nil }
        return Rounding.jsRound((weight - previousWeight) * 10) / 10
    }
}
