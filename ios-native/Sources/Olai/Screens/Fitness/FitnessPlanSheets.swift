import SwiftUI
import OlaiCore

// MARK: - Diet

private struct MealEditTarget: Identifiable {
    let id = UUID()
    let meal: MealSlot
    let isNew: Bool
}

/// Pure helper (tested): the meals a "3, 4 or 5 meals" template creates, with the day's calories split by the Core.
enum MealTemplates {
    static func meals(count: Int, targetKcal: Double?, name: (String) -> String) -> [MealSlot] {
        let slots = FitnessConstants.defaultMeals(count: count)
        let ids = slots.map { $0.id }
        let split: [Int]
        if let target = targetKcal, target > 0 {
            split = Nutrition.suggestMealSplit(targetKcal: target, slots: ids)
        } else {
            split = Array(repeating: 0, count: slots.count)
        }
        var used = Set<String>()
        var out: [MealSlot] = []
        for (index, slot) in slots.enumerated() {
            var id = slot.id
            if used.contains(id) { id = "\(slot.id)-\(index + 1)" }
            used.insert(id)
            out.append(MealSlot(id: id, name: name(slot.id), time: slot.time, kcal: Double(split[index])))
        }
        return out
    }
}

struct DietSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var editing: MealEditTarget?
    @State private var extraText = ""
    @State private var pendingTemplate: Int?

    private var model: FitnessModel { store.fitnessModel(now: Date()) }

    private func mealName(_ base: String) -> String {
        switch base {
        case "breakfast": return tr("fitness.mealBreakfast")
        case "lunch": return tr("fitness.mealLunch")
        case "dinner": return tr("fitness.mealDinner")
        default: return tr("fitness.mealSnack")
        }
    }

    var body: some View {
        let model = self.model
        let planTotal = model.meals.reduce(0) { $0 + $1.kcal }
        let adherence = Nutrition.dietAdherence(
            meals: model.meals,
            done: model.mealsDone,
            extraKcal: model.extraKcal,
            targetKcal: model.kcalTarget
        )

        NavigationStack {
            Form {
                Section {
                    if let kcal = model.kcalTarget {
                        Text(trf("fitness.dietTarget", FitnessFormat.count(kcal)))
                            .font(Typo.headline)
                        if let macros = model.calorie.target?.macros {
                            HStack(spacing: Spacing.sm) {
                                Chip(text: trf("fitness.macroProtein", macros.proteinG), systemImage: nil, tone: Theme.brand)
                                Chip(text: trf("fitness.macroCarbs", macros.carbsG), systemImage: nil, tone: Theme.warning)
                                Chip(text: trf("fitness.macroFat", macros.fatG), systemImage: nil, tone: Theme.brandDeep)
                            }
                        }
                        Text(tr("fitness.estimateNote"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                    } else {
                        Text(tr("fitness.dietNoTarget"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }

                Section(tr("fitness.mealsSection")) {
                    ForEach(model.meals) { meal in
                        HStack(spacing: Spacing.sm) {
                            Button {
                                Haptics.tap()
                                store.toggleMeal(id: meal.id, key: model.key)
                            } label: {
                                Image(systemName: model.mealsDone.contains(meal.id) ? "checkmark.circle.fill" : "circle")
                                    .font(.title2)
                                    .foregroundStyle(model.mealsDone.contains(meal.id) ? Theme.success : Theme.textMuted)
                                    .frame(width: 44, height: 44)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(Text(trf("fitness.markDone", meal.name)))

                            Button {
                                editing = MealEditTarget(meal: meal, isNew: false)
                            } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(meal.name)
                                        .font(Typo.body.weight(.semibold))
                                        .foregroundStyle(Theme.textPrimary)
                                    Text([ScreenDates.timeText(meal.time), meal.kcal > 0 ? trf("fitness.kcalValue", FitnessFormat.count(meal.kcal)) : ""]
                                        .filter { !$0.isEmpty }.joined(separator: " / "))
                                        .font(Typo.caption)
                                        .foregroundStyle(Theme.textSecondary)
                                }
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                        .frame(minHeight: 56)
                    }
                    .onDelete { offsets in
                        var list = model.meals
                        list.remove(atOffsets: offsets)
                        store.setMeals(list)
                    }

                    if model.meals.count < FitnessConstants.maxMeals {
                        Button {
                            let blank = MealSlot(id: UUID().uuidString.lowercased(), name: "", time: "12:00", kcal: 0)
                            editing = MealEditTarget(meal: blank, isNew: true)
                        } label: {
                            Label(tr("fitness.addMeal"), systemImage: "plus")
                                .frame(minHeight: 44)
                        }
                    }
                }

                Section(tr("fitness.templates")) {
                    HStack(spacing: Spacing.sm) {
                        ForEach([3, 4, 5], id: \.self) { count in
                            Button {
                                if model.meals.isEmpty {
                                    applyTemplate(count, model: model)
                                } else {
                                    pendingTemplate = count
                                }
                            } label: {
                                Text(trf("fitness.templateMeals", count))
                                    .font(Typo.caption.weight(.semibold))
                                    .frame(maxWidth: .infinity, minHeight: 44)
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }

                Section(tr("fitness.todaySection")) {
                    if let target = model.kcalTarget {
                        FactRow(label: tr("fitness.planTotal"), value: trf("fitness.planTotalValue", FitnessFormat.count(planTotal), FitnessFormat.count(target)))
                    } else {
                        FactRow(label: tr("fitness.planTotal"), value: trf("fitness.kcalValue", FitnessFormat.count(planTotal)))
                    }
                    HStack {
                        Text(tr("fitness.extraKcal"))
                            .font(Typo.body)
                        TextField("0", text: $extraText)
                            .keyboardType(.numberPad)
                            .multilineTextAlignment(.trailing)
                            .onSubmit { commitExtra(model.key) }
                    }
                    .frame(minHeight: 44)
                    FactRow(label: tr("fitness.eatenToday"), value: trf("fitness.kcalValue", FitnessFormat.count(model.progress.calories.value)))
                    if let adherence {
                        FactRow(label: tr("fitness.adherence"), value: "\(adherence)%")
                    }
                    if model.progress.calories.over {
                        Label(trf("fitness.overBy", model.progress.calories.overBy), systemImage: "exclamationmark.circle")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.warning)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.dietTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.close")) {
                        commitExtra(model.key)
                        dismiss()
                    }
                }
            }
            .onAppear {
                if model.extraKcal > 0 { extraText = String(Int(model.extraKcal)) }
            }
            .sheet(item: $editing) { target in
                MealEditSheet(meal: target.meal, isNew: target.isNew)
                    .ppSheet(detents: [.medium])
            }
            .confirmationDialog(tr("fitness.replaceMealsTitle"), isPresented: Binding<Bool>(
                get: { pendingTemplate != nil },
                set: { if !$0 { pendingTemplate = nil } }
            ), titleVisibility: .visible) {
                Button(tr("fitness.replace"), role: .destructive) {
                    if let count = pendingTemplate { applyTemplate(count, model: model) }
                    pendingTemplate = nil
                }
                Button(tr("common.cancel"), role: .cancel) { pendingTemplate = nil }
            } message: {
                Text(tr("fitness.replaceMealsMessage"))
            }
        }
    }

    private func applyTemplate(_ count: Int, model: FitnessModel) {
        store.setMeals(MealTemplates.meals(count: count, targetKcal: model.kcalTarget, name: { mealName($0) }))
        Haptics.success()
    }

    private func commitExtra(_ key: String) {
        let cleaned = extraText.trimmingCharacters(in: .whitespaces)
        if cleaned.isEmpty {
            store.setExtraKcal(nil, key: key)
        } else if let value = Double(cleaned), value >= 0 {
            store.setExtraKcal(value, key: key)
        }
    }
}

private struct MealEditSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let original: MealSlot
    let isNew: Bool

    @State private var name: String
    @State private var time: Date
    @State private var kcalText: String

    init(meal: MealSlot, isNew: Bool) {
        original = meal
        self.isNew = isNew
        _name = State(initialValue: meal.name)
        _time = State(initialValue: ScreenDates.date(fromHHMM: meal.time, fallback: "12:00"))
        _kcalText = State(initialValue: meal.kcal > 0 ? String(Int(meal.kcal)) : "")
    }

    var body: some View {
        NavigationStack {
            Form {
                TextField(tr("fitness.mealName"), text: $name)
                DatePicker(tr("planner.time"), selection: $time, displayedComponents: .hourAndMinute)
                TextField(tr("fitness.kcalField"), text: $kcalText)
                    .keyboardType(.numberPad)
                if !isNew {
                    Button(tr("common.delete"), role: .destructive) {
                        store.setMeals((store.data.settings.fitness?.meals ?? []).filter { $0.id != original.id })
                        dismiss()
                    }
                    .frame(minHeight: 44)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(isNew ? tr("fitness.addMeal") : tr("planner.edit"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.cancel")) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.save")) { save() }
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }

    private func save() {
        var meal = original
        meal.name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        meal.time = ScreenDates.hhmm(time)
        meal.kcal = Double(kcalText.trimmingCharacters(in: .whitespaces)) ?? 0
        var list = store.data.settings.fitness?.meals ?? []
        if let index = list.firstIndex(where: { $0.id == meal.id }) {
            list[index] = meal
        } else {
            list.append(meal)
        }
        store.setMeals(list)
        Haptics.success()
        dismiss()
    }
}

// MARK: - Workout

struct WorkoutSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var weekday = LocalDate(date: Date()).isoWeekday
    @State private var showNew = false

    private var model: FitnessModel { store.fitnessModel(now: Date()) }

    private func weekdayName(_ iso: Int) -> String {
        let symbols = Calendar.current.shortWeekdaySymbols
        // Calendar symbols start on Sunday: ISO 7 -> index 0.
        return symbols[iso % 7]
    }

    private func narrowName(_ iso: Int) -> String {
        let symbols = Calendar.current.veryShortWeekdaySymbols
        return symbols[iso % 7]
    }

    private func dateKey(for iso: Int, model: FitnessModel) -> String {
        FitnessHub.dayKey(model.today.mondayOfWeek.adding(days: iso - 1))
    }

    var body: some View {
        let model = self.model
        let schedule = FitnessHub.buildWeekSchedule(model.plans)
        let selectedKey = dateKey(for: weekday, model: model)
        let isFuture = selectedKey > model.key

        NavigationStack {
            Form {
                Section {
                    HStack(spacing: Spacing.xs) {
                        ForEach(1...7, id: \.self) { iso in
                            let planned = !(schedule[iso] ?? []).isEmpty
                            let key = dateKey(for: iso, model: model)
                            let done = planned && (schedule[iso] ?? []).allSatisfy {
                                FitnessHub.isWorkoutDone(model.ctx.log[key], planId: $0.planId, dayId: $0.dayId)
                            }
                            Button {
                                Haptics.selection()
                                weekday = iso
                            } label: {
                                VStack(spacing: 2) {
                                    Text(narrowName(iso))
                                        .font(Typo.caption.weight(.semibold))
                                    Image(systemName: done ? "checkmark.circle.fill" : (planned ? "circle.fill" : "circle"))
                                        .font(.system(size: 8))
                                }
                                .foregroundStyle(weekday == iso ? Theme.onAccent : Theme.textPrimary)
                                .frame(maxWidth: .infinity, minHeight: 48)
                                .background(
                                    RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                                        .fill(weekday == iso ? AnyShapeStyle(Theme.brandGradient) : AnyShapeStyle(Color.clear))
                                )
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(Text(weekdayName(iso)))
                            .accessibilityValue(Text(done ? tr("fitness.workoutDone") : (planned ? tr("fitness.workoutPlanned") : tr("fitness.restDay"))))
                            .accessibilityAddTraits(weekday == iso ? .isSelected : [])
                        }
                    }
                }

                Section(weekdayName(weekday)) {
                    let items = schedule[weekday] ?? []
                    if items.isEmpty {
                        Label(tr("fitness.restDay"), systemImage: "moon.zzz")
                            .foregroundStyle(Theme.textSecondary)
                    }
                    ForEach(items, id: \.self) { workout in
                        let done = FitnessHub.isWorkoutDone(model.ctx.log[selectedKey], planId: workout.planId, dayId: workout.dayId)
                        VStack(alignment: .leading, spacing: Spacing.xs) {
                            Text(workout.name)
                                .font(Typo.headline)
                            Text(trf("fitness.exercisesCount", workout.exercises))
                                .font(Typo.caption)
                                .foregroundStyle(Theme.textSecondary)
                            ForEach(exerciseLines(planId: workout.planId, dayId: workout.dayId, model: model), id: \.self) { line in
                                Text(line)
                                    .font(.caption2)
                                    .foregroundStyle(Theme.textMuted)
                            }
                            Button {
                                store.toggleWorkout(planId: workout.planId, dayId: workout.dayId, key: selectedKey)
                                Haptics.success()
                            } label: {
                                Label(done ? tr("fitness.doneUndo") : tr("fitness.markDoneShort"), systemImage: done ? "arrow.uturn.backward" : "checkmark")
                                    .frame(maxWidth: .infinity, minHeight: 44)
                            }
                            .buttonStyle(.bordered)
                            .disabled(isFuture)
                        }
                    }
                }

                if !model.plans.isEmpty {
                    Section(tr("fitness.assignSection")) {
                        ForEach(model.plans) { plan in
                            ForEach(plan.workoutDays) { day in
                                Toggle(
                                    day.name.isEmpty ? plan.planName : day.name,
                                    isOn: Binding<Bool>(
                                        get: { FitnessHub.weekdaysOf(day).contains(weekday) },
                                        set: { on in
                                            var days = FitnessHub.weekdaysOf(day)
                                            if on {
                                                if !days.contains(weekday) { days.append(weekday) }
                                            } else {
                                                days.removeAll { $0 == weekday }
                                            }
                                            store.setWorkoutWeekdays(planId: plan.id, dayId: day.id, weekdays: days)
                                        }
                                    )
                                )
                                .frame(minHeight: 44)
                            }
                        }
                    }
                }

                Section {
                    Button {
                        showNew = true
                    } label: {
                        Label(tr("fitness.newWorkout"), systemImage: "plus")
                            .frame(minHeight: 44)
                    }
                }

                historySection(model)
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.workoutTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
            .sheet(isPresented: $showNew) {
                NewWorkoutSheet(initialWeekday: weekday)
                    .ppSheet(detents: [.large])
            }
        }
    }

    @ViewBuilder
    private func historySection(_ model: FitnessModel) -> some View {
        let history = FitnessHub.workoutHistory(today: model.today, log: model.ctx.log, plans: model.plans, weeks: 4)
        if model.plans.isEmpty == false {
            Section(tr("fitness.history4Weeks")) {
                ForEach(Array(history.enumerated()), id: \.offset) { _, row in
                    HStack(spacing: Spacing.xs) {
                        ForEach(row, id: \.key) { cell in
                            Image(systemName: cell.done ? "checkmark.circle.fill" : (cell.planned ? "circle.dashed" : "minus"))
                                .foregroundStyle(cell.done ? Theme.success : Theme.textMuted)
                                .opacity(cell.future ? 0.4 : 1)
                                .frame(maxWidth: .infinity, minHeight: 32)
                                .accessibilityLabel(Text(ScreenDates.weekdayText(cell.key)))
                                .accessibilityValue(Text(cell.done ? tr("fitness.workoutDone") : (cell.planned ? tr("fitness.workoutPlanned") : tr("fitness.restDay"))))
                        }
                    }
                }
            }
        }
    }

    /// "Squat 3 x 10" style lines of the first exercises of a workout day.
    private func exerciseLines(planId: String, dayId: String, model: FitnessModel) -> [String] {
        guard let plan = model.plans.first(where: { $0.id == planId }),
              let day = plan.workoutDays.first(where: { $0.id == dayId }) else { return [] }
        return day.exercises.prefix(3).compactMap { WorkoutExercises.line($0) }
    }
}

/// Reads the loosely typed exercise objects of a workout day (`type`, `sets`, `reps`).
enum WorkoutExercises {
    static func line(_ exercise: JSONValue) -> String? {
        guard case .object(let object) = exercise else { return nil }
        let name = text(object["type"])
        guard !name.isEmpty else { return nil }
        let sets = text(object["sets"])
        let reps = text(object["reps"])
        if sets.isEmpty && reps.isEmpty { return name }
        return "\(name) \(sets.isEmpty ? "-" : sets) x \(reps.isEmpty ? "-" : reps)"
    }

    static func make(name: String, sets: String, reps: String) -> JSONValue {
        .object([
            "type": .string(name),
            "sets": .string(sets),
            "reps": .string(reps),
        ])
    }

    private static func text(_ value: JSONValue?) -> String {
        guard let value = value else { return "" }
        switch value {
        case .string(let s): return s
        case .number(let n): return n == n.rounded() ? String(Int(n)) : String(n)
        default: return ""
        }
    }
}

private struct NewWorkoutSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var days: Set<Int>
    @State private var exercises: [(name: String, sets: String, reps: String)] = []
    @State private var draftName = ""
    @State private var draftSets = "3"
    @State private var draftReps = "10"

    init(initialWeekday: Int) {
        _days = State(initialValue: [initialWeekday])
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField(tr("fitness.workoutName"), text: $name)
                }
                Section(tr("fitness.onDays")) {
                    HStack(spacing: Spacing.xs) {
                        ForEach(1...7, id: \.self) { iso in
                            let on = days.contains(iso)
                            Button {
                                if on { days.remove(iso) } else { days.insert(iso) }
                            } label: {
                                Text(Calendar.current.veryShortWeekdaySymbols[iso % 7])
                                    .font(Typo.caption.weight(.semibold))
                                    .foregroundStyle(on ? Theme.onAccent : Theme.textPrimary)
                                    .frame(maxWidth: .infinity, minHeight: 44)
                                    .background(
                                        RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                                            .fill(on ? AnyShapeStyle(Theme.brandGradient) : AnyShapeStyle(Theme.card.opacity(0.7)))
                                    )
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(Text(Calendar.current.weekdaySymbols[iso % 7]))
                            .accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
                Section(tr("fitness.exercisesSection")) {
                    ForEach(Array(exercises.enumerated()), id: \.offset) { _, item in
                        Text("\(item.name) \(item.sets) x \(item.reps)")
                    }
                    .onDelete { offsets in exercises.remove(atOffsets: offsets) }
                    TextField(tr("fitness.exerciseName"), text: $draftName)
                    HStack {
                        TextField(tr("fitness.sets"), text: $draftSets)
                            .keyboardType(.numberPad)
                        TextField(tr("fitness.reps"), text: $draftReps)
                            .keyboardType(.numberPad)
                    }
                    Button {
                        let trimmed = draftName.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !trimmed.isEmpty else { return }
                        exercises.append((name: trimmed, sets: draftSets, reps: draftReps))
                        draftName = ""
                    } label: {
                        Label(tr("fitness.addExercise"), systemImage: "plus")
                            .frame(minHeight: 44)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.newWorkout"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(tr("common.cancel")) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(tr("common.save")) {
                        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
                        store.addWorkoutDay(
                            name: trimmed,
                            weekdays: days.sorted(),
                            exercises: exercises.map { WorkoutExercises.make(name: $0.name, sets: $0.sets, reps: $0.reps) }
                        )
                        Haptics.success()
                        dismiss()
                    }
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }
}
