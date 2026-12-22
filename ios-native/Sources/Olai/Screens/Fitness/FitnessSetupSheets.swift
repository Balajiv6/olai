import SwiftUI
import UIKit
import UserNotifications
import OlaiCore

// MARK: - Targets

struct TargetsSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var sex: FitnessSex?
    @State private var hasBirth: Bool
    @State private var birth: Date
    @State private var heightText: String
    @State private var activity: ActivityLevel?
    @State private var stepsText: String
    @State private var weightText: String
    @State private var pace: Double?
    @State private var workoutsPerWeek: Int
    @State private var waterAuto: Bool
    @State private var waterText: String
    @State private var kcalManual: Bool
    @State private var kcalText: String

    init() {
        // The real values are loaded in `onAppear` (the store is not available in init); these are neutral defaults.
        _sex = State(initialValue: nil)
        _hasBirth = State(initialValue: false)
        _birth = State(initialValue: Calendar.current.date(byAdding: .year, value: -30, to: Date()) ?? Date())
        _heightText = State(initialValue: "")
        _activity = State(initialValue: nil)
        _stepsText = State(initialValue: "")
        _weightText = State(initialValue: "")
        _pace = State(initialValue: nil)
        _workoutsPerWeek = State(initialValue: 0)
        _waterAuto = State(initialValue: true)
        _waterText = State(initialValue: "")
        _kcalManual = State(initialValue: false)
        _kcalText = State(initialValue: "")
    }

    private func number(_ text: String) -> Double? {
        let cleaned = text.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)
        guard let value = Double(cleaned), value > 0 else { return nil }
        return value
    }

    private func activityName(_ level: ActivityLevel) -> String {
        switch level {
        case .sedentary: return tr("fitness.activitySedentary")
        case .light: return tr("fitness.activityLight")
        case .moderate: return tr("fitness.activityModerate")
        case .active: return tr("fitness.activityActive")
        case .veryActive: return tr("fitness.activityVeryActive")
        }
    }

    /// The prefs as edited so far (used for the live calorie card and for saving).
    private func draftPrefs(base: FitnessPrefs) -> FitnessPrefs {
        var prefs = base
        var profile = prefs.profile ?? FitnessProfilePrefs()
        profile.sex = sex?.rawValue
        profile.birthDate = hasBirth ? ScreenDates.isoDay(birth) : nil
        profile.heightCm = number(heightText)
        profile.activity = activity?.rawValue
        prefs.profile = profile

        var targets = prefs.targets ?? FitnessTargets()
        targets.stepsPerDay = number(stepsText)
        targets.weightKg = number(weightText)
        targets.paceKgPerWeek = pace
        targets.workoutsPerWeek = workoutsPerWeek > 0 ? Double(workoutsPerWeek) : nil
        targets.waterMl = waterAuto ? nil : number(waterText)
        prefs.targets = targets

        var calories = prefs.calories ?? FitnessCalorieSettings()
        if kcalManual, let manual = number(kcalText) {
            calories.mode = "manual"
            calories.manualKcal = manual
        } else {
            calories.mode = nil
            calories.manualKcal = nil
        }
        prefs.calories = calories
        return prefs
    }

    var body: some View {
        let base = store.data.settings.fitness ?? FitnessPrefs()
        let today = LocalDate(date: Date())
        let draft = draftPrefs(base: base)
        let profile = FitnessHub.resolveProfile(draft, entries: store.fitnessEntries, today: today)
        let result = Nutrition.calcCalorieTarget(
            profile,
            goal: CalorieGoal(targetWeightKg: draft.targets?.weightKg, paceKgPerWeek: draft.targets?.paceKgPerWeek),
            options: CalorieOptions(formulaId: draft.calories?.formulaId)
        )

        NavigationStack {
            Form {
                Section(tr("fitness.aboutYou")) {
                    Picker(tr("fitness.sex"), selection: $sex) {
                        Text(tr("planner.notSet")).tag(FitnessSex?.none)
                        Text(tr("fitness.sexMale")).tag(Optional(FitnessSex.male))
                        Text(tr("fitness.sexFemale")).tag(Optional(FitnessSex.female))
                    }
                    Toggle(tr("fitness.birthDate"), isOn: $hasBirth)
                    if hasBirth {
                        DatePicker(tr("fitness.birthDate"), selection: $birth, in: ...Date(), displayedComponents: .date)
                    }
                    TextField(tr("fitness.heightCm"), text: $heightText)
                        .keyboardType(.decimalPad)
                    Picker(tr("fitness.activity"), selection: $activity) {
                        Text(tr("planner.notSet")).tag(ActivityLevel?.none)
                        ForEach(ActivityLevel.allCases, id: \.self) { level in
                            Text(activityName(level)).tag(Optional(level))
                        }
                    }
                }

                Section(tr("fitness.targetsSection")) {
                    TextField(tr("fitness.stepsPerDay"), text: $stepsText)
                        .keyboardType(.numberPad)
                    TextField(tr("fitness.targetWeight"), text: $weightText)
                        .keyboardType(.decimalPad)
                    Picker(tr("fitness.pace"), selection: $pace) {
                        Text(tr("planner.notSet")).tag(Double?.none)
                        Text(tr("fitness.paceGentle")).tag(Optional(0.25))
                        Text(tr("fitness.paceSteady")).tag(Optional(0.5))
                        Text(tr("fitness.paceBrisk")).tag(Optional(0.75))
                    }
                    Stepper(value: $workoutsPerWeek, in: 0...7) {
                        Text(trf("fitness.workoutsPerWeek", workoutsPerWeek))
                    }
                    Toggle(tr("fitness.waterAuto"), isOn: $waterAuto)
                    if !waterAuto {
                        TextField(tr("fitness.waterMl"), text: $waterText)
                            .keyboardType(.numberPad)
                    }
                }

                Section(tr("fitness.caloriesSection")) {
                    calorieCard(result)
                    Toggle(tr("fitness.kcalManual"), isOn: $kcalManual)
                    if kcalManual {
                        TextField(tr("fitness.kcalField"), text: $kcalText)
                            .keyboardType(.numberPad)
                    }
                    Text(tr("fitness.estimateNote"))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textMuted)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.targetsTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.cancel")) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.save")) { save(base: base, today: today) }
                }
            }
            .onAppear { load(base) }
        }
    }

    @ViewBuilder
    private func calorieCard(_ result: CalorieResult) -> some View {
        switch result {
        case .ok(let target):
            VStack(alignment: .leading, spacing: Spacing.sm) {
                FactRow(label: tr("fitness.bmr"), value: trf("fitness.kcalValue", FitnessFormat.count(Double(target.bmr))))
                FactRow(label: tr("fitness.tdee"), value: trf("fitness.kcalValue", FitnessFormat.count(Double(target.tdee))))
                FactRow(label: tr("fitness.kcalTarget"), value: trf("fitness.kcalValue", FitnessFormat.count(Double(target.targetKcal))), valueTint: Theme.accentText)
                HStack(spacing: Spacing.sm) {
                    Chip(text: trf("fitness.macroProtein", target.macros.proteinG), systemImage: nil, tone: Theme.brand)
                    Chip(text: trf("fitness.macroCarbs", target.macros.carbsG), systemImage: nil, tone: Theme.warning)
                    Chip(text: trf("fitness.macroFat", target.macros.fatG), systemImage: nil, tone: Theme.brandDeep)
                }
                if target.clamped.contains(.floor) {
                    Chip(text: tr("fitness.clampFloor"), systemImage: "shield.lefthalf.filled", tone: Theme.warning)
                }
                if target.clamped.contains(.rate) || target.clamped.contains(.deficit) {
                    Chip(text: tr("fitness.clampRate"), systemImage: "speedometer", tone: Theme.warning)
                }
                ForEach(target.warnings, id: \.self) { warning in
                    Label(
                        warning == .targetBmiLow ? tr("fitness.bmiLow") : tr("fitness.bmiHigh"),
                        systemImage: "exclamationmark.triangle"
                    )
                    .font(Typo.caption)
                    .foregroundStyle(Theme.warning)
                }
            }
        case .missing(let fields):
            Text(trf("fitness.missingFields", fields.map { missingName($0) }.joined(separator: ", ")))
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
        }
    }

    private func missingName(_ field: MissingField) -> String {
        switch field {
        case .sex: return tr("fitness.sex")
        case .age: return tr("fitness.birthDate")
        case .heightCm: return tr("fitness.heightCm")
        case .weightKg: return tr("fitness.weightKg")
        case .activity: return tr("fitness.activity")
        case .bodyFatPct: return tr("fitness.bodyFat")
        }
    }

    private func load(_ prefs: FitnessPrefs) {
        let profile = prefs.profile
        let targets = prefs.targets
        sex = profile?.sex.flatMap { FitnessSex(rawValue: $0) }
        if let text = profile?.birthDate, let date = ScreenDates.date(fromISODay: text) {
            hasBirth = true
            birth = date
        }
        heightText = profile?.heightCm.map { trimmed($0) } ?? ""
        activity = profile?.activity.flatMap { ActivityLevel(rawValue: $0) }
        stepsText = targets?.stepsPerDay.map { trimmed($0) } ?? ""
        weightText = targets?.weightKg.map { trimmed($0) } ?? ""
        pace = targets?.paceKgPerWeek
        workoutsPerWeek = Int(targets?.workoutsPerWeek ?? 0)
        if let water = targets?.waterMl {
            waterAuto = false
            waterText = trimmed(water)
        }
        if prefs.calories?.mode == "manual", let manual = prefs.calories?.manualKcal {
            kcalManual = true
            kcalText = trimmed(manual)
        }
    }

    private func trimmed(_ value: Double) -> String {
        value == value.rounded() ? String(Int(value)) : String(value)
    }

    private func save(base: FitnessPrefs, today: LocalDate) {
        var prefs = draftPrefs(base: base)
        // Remember where a weight goal started, so the progress bar has a beginning.
        if var targets = prefs.targets, targets.weightKg != nil, targets.startWeightKg == nil {
            let profile = FitnessHub.resolveProfile(prefs, entries: store.fitnessEntries, today: today)
            if let current = profile.weightKg {
                targets.startWeightKg = current
                targets.startedOn = today.isoString
                prefs.targets = targets
            }
        }
        store.updateFitnessPrefs { $0 = prefs }
        Haptics.success()
        dismiss()
    }
}

// MARK: - Reminders

struct RemindersSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    @State private var settings: ReminderSettings = FitnessConstants.defaultReminders
    @State private var loaded = false
    @State private var authorization: UNAuthorizationStatus = .notDetermined
    @State private var result: ReminderThinResult?

    private let intervals: [Int] = [30, 45, 60, 90, 120]

    private var model: FitnessModel { store.fitnessModel(now: Date()) }

    private func binding<T>(_ get: @escaping (ReminderSettings) -> T, _ set: @escaping (inout ReminderSettings, T) -> Void) -> Binding<T> {
        Binding<T>(
            get: { get(settings) },
            set: { newValue in
                set(&settings, newValue)
                commit()
            }
        )
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle(tr("fitness.remMaster"), isOn: binding({ $0.master ?? false }, { $0.master = $1 }))
                    Text(statusText)
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                    if authorization == .notDetermined {
                        Button(tr("fitness.remAllow")) {
                            Task {
                                _ = await ReminderScheduler.requestPermission()
                                authorization = await ReminderScheduler.authorizationStatus()
                                commit()
                            }
                        }
                        .frame(minHeight: 44)
                    } else if authorization == .denied {
                        Button(tr("planner.openSettings")) {
                            if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                        }
                        .frame(minHeight: 44)
                    }
                }

                Section {
                    waterRow
                    standRow
                    dailyRow
                    workoutRow
                    mealRow
                }
                .disabled(!(settings.master ?? false))

                Section(tr("fitness.quietHours")) {
                    DatePicker(
                        tr("fitness.quietFrom"),
                        selection: timeBinding({ $0.quiet?.start ?? "22:00" }, { $0.quiet = QuietWindow(start: $1, end: $0.quiet?.end ?? "07:00") }),
                        displayedComponents: .hourAndMinute
                    )
                    DatePicker(
                        tr("fitness.quietTo"),
                        selection: timeBinding({ $0.quiet?.end ?? "07:00" }, { $0.quiet = QuietWindow(start: $0.quiet?.start ?? "22:00", end: $1) }),
                        displayedComponents: .hourAndMinute
                    )
                }

                Section {
                    if let result {
                        Text(trf("fitness.remScheduled", result.items.count, FitnessConstants.reminderBudget))
                            .font(Typo.caption.weight(.semibold))
                        if !result.thinned.isEmpty || result.capped > 0 {
                            Label(tr("fitness.remThinned"), systemImage: "info.circle")
                                .font(Typo.caption)
                                .foregroundStyle(Theme.warning)
                        }
                    }
                    Text(tr("fitness.remNote"))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textMuted)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.reminders"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
            .task {
                if !loaded {
                    settings = store.data.settings.fitness?.reminders ?? FitnessConstants.defaultReminders
                    loaded = true
                }
                authorization = await ReminderScheduler.authorizationStatus()
                refreshPlan()
            }
        }
    }

    private var statusText: String {
        switch authorization {
        case .authorized, .provisional, .ephemeral: return tr("fitness.remAllowed")
        case .denied: return tr("fitness.remDenied")
        default: return tr("fitness.remNotAsked")
        }
    }

    // MARK: Rows

    private var waterRow: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Toggle(tr("fitness.remWater"), isOn: binding({ $0.water?.on ?? false }, { s, on in
                var value = s.water ?? WaterReminder()
                value.on = on
                s.water = value
            }))
            if settings.water?.on == true {
                intervalPicker(binding({ $0.water?.intervalMin ?? 60 }, { s, v in
                    var value = s.water ?? WaterReminder()
                    value.intervalMin = v
                    s.water = value
                }))
                windowPickers(
                    start: timeBinding({ $0.water?.start ?? "08:00" }, { s, v in
                        var value = s.water ?? WaterReminder()
                        value.start = v
                        s.water = value
                    }),
                    end: timeBinding({ $0.water?.end ?? "21:00" }, { s, v in
                        var value = s.water ?? WaterReminder()
                        value.end = v
                        s.water = value
                    })
                )
            }
        }
    }

    private var standRow: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Toggle(tr("fitness.remStand"), isOn: binding({ $0.stand?.on ?? false }, { s, on in
                var value = s.stand ?? StandReminder()
                value.on = on
                s.stand = value
            }))
            if settings.stand?.on == true {
                intervalPicker(binding({ $0.stand?.intervalMin ?? 60 }, { s, v in
                    var value = s.stand ?? StandReminder()
                    value.intervalMin = v
                    s.stand = value
                }))
                windowPickers(
                    start: timeBinding({ $0.stand?.start ?? "09:00" }, { s, v in
                        var value = s.stand ?? StandReminder()
                        value.start = v
                        s.stand = value
                    }),
                    end: timeBinding({ $0.stand?.end ?? "17:00" }, { s, v in
                        var value = s.stand ?? StandReminder()
                        value.end = v
                        s.stand = value
                    })
                )
                Toggle(tr("fitness.remWeekdaysOnly"), isOn: binding({ $0.stand?.weekdaysOnly ?? false }, { s, on in
                    var value = s.stand ?? StandReminder()
                    value.weekdaysOnly = on
                    s.stand = value
                }))
            }
        }
    }

    private var dailyRow: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Toggle(tr("fitness.remDaily"), isOn: binding({ $0.daily?.on ?? false }, { s, on in
                var value = s.daily ?? DailyReminder()
                value.on = on
                s.daily = value
            }))
            if settings.daily?.on == true {
                DatePicker(
                    tr("planner.time"),
                    selection: timeBinding({ $0.daily?.times.first ?? "19:00" }, { s, v in
                        var value = s.daily ?? DailyReminder()
                        value.times = [v]
                        s.daily = value
                    }),
                    displayedComponents: .hourAndMinute
                )
            }
        }
    }

    private var workoutRow: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Toggle(tr("fitness.remWorkout"), isOn: binding({ $0.workout?.on ?? false }, { s, on in
                var value = s.workout ?? WorkoutReminder()
                value.on = on
                s.workout = value
            }))
            if settings.workout?.on == true {
                DatePicker(
                    tr("planner.time"),
                    selection: timeBinding({ $0.workout?.time ?? "17:30" }, { s, v in
                        var value = s.workout ?? WorkoutReminder()
                        value.time = v
                        s.workout = value
                    }),
                    displayedComponents: .hourAndMinute
                )
                if model.workoutWeekdays.isEmpty {
                    Text(tr("fitness.remNoWorkoutDays"))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textMuted)
                }
            }
        }
    }

    private var mealRow: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            Toggle(tr("fitness.remMeal"), isOn: binding({ $0.meal?.on ?? false }, { s, on in
                var value = s.meal ?? MealReminder()
                value.on = on
                s.meal = value
            }))
            if settings.meal?.on == true {
                Picker(tr("fitness.remLead"), selection: binding({ $0.meal?.leadMin ?? 10 }, { s, v in
                    var value = s.meal ?? MealReminder()
                    value.leadMin = v
                    s.meal = value
                })) {
                    ForEach([0, 5, 10, 15], id: \.self) { minutes in
                        Text(trf("fitness.remMinutesBefore", minutes)).tag(minutes)
                    }
                }
                if model.meals.isEmpty {
                    Text(tr("fitness.remNoMeals"))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textMuted)
                }
            }
        }
    }

    private func intervalPicker(_ selection: Binding<Int>) -> some View {
        Picker(tr("fitness.remEvery"), selection: selection) {
            ForEach(intervals, id: \.self) { minutes in
                Text(trf("fitness.remMinutes", minutes)).tag(minutes)
            }
        }
    }

    private func windowPickers(start: Binding<Date>, end: Binding<Date>) -> some View {
        VStack(spacing: Spacing.xs) {
            DatePicker(tr("fitness.quietFrom"), selection: start, displayedComponents: .hourAndMinute)
            DatePicker(tr("fitness.quietTo"), selection: end, displayedComponents: .hourAndMinute)
        }
    }

    /// A time-of-day picker bound to an "HH:mm" string inside the settings.
    private func timeBinding(_ get: @escaping (ReminderSettings) -> String, _ set: @escaping (inout ReminderSettings, String) -> Void) -> Binding<Date> {
        Binding<Date>(
            get: { ScreenDates.date(fromHHMM: get(settings)) },
            set: { newValue in
                set(&settings, ScreenDates.hhmm(newValue))
                commit()
            }
        )
    }

    // MARK: Save and schedule

    private func refreshPlan() {
        result = ReminderScheduler.plan(
            settings: settings.master == true ? settings : nil,
            meals: model.meals,
            workoutWeekdays: model.workoutWeekdays,
            now: Date()
        )
    }

    private func commit() {
        let snapshot = settings
        store.updateFitnessPrefs { $0.reminders = snapshot }
        refreshPlan()
        let meals = model.meals
        let weekdays = model.workoutWeekdays
        Task {
            await ReminderScheduler.sync(settings: snapshot, meals: meals, workoutWeekdays: weekdays)
        }
    }
}
