import SwiftUI
import OlaiCore

// MARK: - Steps

struct StepsSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let dayKey: String

    @State private var reader = HealthStepsReader()
    @State private var manualText = ""
    @State private var message: String?
    @State private var busy = false
    @AppStorage(FitnessView.healthEnabledKey) private var healthEnabled = false

    private var model: FitnessModel { store.fitnessModel(now: Date()) }

    private var stepsForDay: StepsForDay {
        FitnessHub.stepsForDay(store.fitnessLog[dayKey], sessions: store.walkSessions, key: dayKey)
    }

    private var isToday: Bool { dayKey == model.key }

    private var sourceText: String {
        switch stepsForDay.source {
        case .health: return tr("fitness.sourceHealth")
        case .manual: return tr("fitness.sourceManual")
        case .walks: return tr("fitness.sourceWalks")
        case .none: return tr("fitness.sourceNone")
        }
    }

    var body: some View {
        let goal = model.stepGoal
        let steps = stepsForDay.steps

        NavigationStack {
            Form {
                Section {
                    HStack(spacing: Spacing.lg) {
                        ProgressRing(progress: goal > 0 ? steps / goal : 0, lineWidth: 10, tint: Theme.brand)
                            .frame(width: 88, height: 88)
                        VStack(alignment: .leading, spacing: Spacing.xs) {
                            Text(FitnessFormat.count(steps))
                                .font(Typo.heroValue)
                                .foregroundStyle(Theme.textPrimary)
                                .minimumScaleFactor(0.6)
                                .lineLimit(1)
                            Text(trf("fitness.ofTarget", FitnessFormat.count(goal)))
                                .font(Typo.caption)
                                .foregroundStyle(Theme.textSecondary)
                            Chip(text: sourceText, systemImage: "figure.walk", tone: Theme.brand)
                        }
                    }
                    Text(ScreenDates.weekdayText(dayKey))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }

                if HealthStepsReader.isAvailable && isToday {
                    Section(tr("fitness.healthSection")) {
                        if healthEnabled {
                            Button {
                                Task { await refreshHealth() }
                            } label: {
                                Label(tr("fitness.healthRefresh"), systemImage: "arrow.clockwise")
                                    .frame(minHeight: 44)
                            }
                            .disabled(busy)
                        } else {
                            Button {
                                Task { await connectHealth() }
                            } label: {
                                Label(tr("fitness.healthConnect"), systemImage: "heart.text.square")
                                    .frame(minHeight: 44)
                            }
                            .disabled(busy)
                        }
                        Text(tr("fitness.healthNote"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                        if let message {
                            Label(message, systemImage: "exclamationmark.triangle.fill")
                                .font(Typo.caption)
                                .foregroundStyle(Theme.warning)
                                .accessibilityAddTraits(.updatesFrequently)
                        }
                    }
                }

                Section(tr("fitness.manualSection")) {
                    TextField(tr("fitness.manualTotal"), text: $manualText)
                        .keyboardType(.numberPad)
                        .disabled(stepsForDay.source == .health)
                    Button(tr("common.save")) { saveManual() }
                        .frame(minHeight: 44)
                        .disabled(stepsForDay.source == .health || Double(manualText.trimmingCharacters(in: .whitespaces)) == nil)
                    if stepsForDay.source == .health {
                        Text(tr("fitness.manualDisabledHint"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.stepsTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
            .onAppear {
                if let manual = store.fitnessLog[dayKey]?.steps, manual > 0 {
                    manualText = String(Int(manual))
                }
            }
        }
    }

    private func saveManual() {
        guard let value = Double(manualText.trimmingCharacters(in: .whitespaces)), value >= 0 else { return }
        store.setManualSteps(value, key: dayKey)
        Haptics.success()
    }

    private func connectHealth() async {
        busy = true
        defer { busy = false }
        do {
            try await reader.requestAccess()
            healthEnabled = true
            await refreshHealth()
        } catch {
            message = tr("fitness.healthError")
        }
    }

    private func refreshHealth() async {
        busy = true
        defer { busy = false }
        do {
            let value = try await reader.steps(on: LocalDate(date: Date()))
            store.setHealthSteps(value, key: model.key)
            message = value == 0 ? tr("fitness.healthZero") : nil
        } catch {
            message = tr("fitness.healthError")
        }
    }
}

// MARK: - Water

struct WaterSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var added: [Double] = []

    private var model: FitnessModel { store.fitnessModel(now: Date()) }

    var body: some View {
        let model = self.model
        let fraction = model.progress.water.fraction ?? 0

        NavigationStack {
            Form {
                Section {
                    HStack(spacing: Spacing.lg) {
                        ProgressRing(progress: fraction, lineWidth: 10, tint: Theme.water1)
                            .frame(width: 88, height: 88)
                        VStack(alignment: .leading, spacing: Spacing.xs) {
                            Text(FitnessFormat.volume(model.waterMl))
                                .font(Typo.heroValue)
                                .foregroundStyle(Theme.textPrimary)
                                .minimumScaleFactor(0.6)
                                .lineLimit(1)
                            if let target = model.waterTarget {
                                Text(trf("fitness.ofTarget", FitnessFormat.volume(target)))
                                    .font(Typo.caption)
                                    .foregroundStyle(Theme.textSecondary)
                            } else {
                                Text(tr("fitness.setTarget"))
                                    .font(Typo.caption)
                                    .foregroundStyle(Theme.accentText)
                            }
                        }
                    }
                }

                Section(tr("fitness.addWater")) {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Spacing.sm), count: 4), spacing: Spacing.sm) {
                        ForEach([150.0, 250.0, 330.0, 500.0], id: \.self) { amount in
                            Button {
                                add(amount, model: model)
                            } label: {
                                Text("+\(Int(amount))")
                                    .font(Typo.caption.weight(.semibold))
                                    .frame(maxWidth: .infinity, minHeight: 44)
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                    Button {
                        add(model.glassMl, model: model)
                    } label: {
                        Label(trf("fitness.addGlass", Int(model.glassMl)), systemImage: "drop.fill")
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.primary)
                    Button {
                        undoLast(model: model)
                    } label: {
                        Label(tr("common.undo"), systemImage: "arrow.uturn.backward")
                            .frame(minHeight: 44)
                    }
                    .disabled(model.waterMl <= 0)
                }

                Section(tr("fitness.glassSize")) {
                    Stepper(
                        value: Binding<Double>(
                            get: { model.glassMl },
                            set: { newValue in store.updateFitnessPrefs { $0.glassMl = newValue } }
                        ),
                        in: 100...1000,
                        step: 50
                    ) {
                        Text("\(Int(model.glassMl)) ml")
                            .monospacedDigit()
                    }
                    if let target = model.waterTarget {
                        Text(trf("fitness.waterTargetLine", FitnessFormat.volume(target), Int(FitnessConstants.waterMlPerKg)))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textMuted)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.waterTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
        }
    }

    private func add(_ ml: Double, model: FitnessModel) {
        Haptics.soft()
        store.addWater(ml: ml, key: model.key)
        added.append(ml)
    }

    private func undoLast(model: FitnessModel) {
        let amount = added.popLast() ?? min(model.glassMl, model.waterMl)
        store.addWater(ml: -amount, key: model.key)
        Haptics.tap()
    }
}

// MARK: - Weight

struct WeightSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var date = Date()
    @State private var weightText = ""
    @State private var errorText: String?

    private var entries: [FitnessEntry] {
        store.fitnessEntries
            .filter { ($0.weight ?? 0) > 0 }
            .sorted { FitnessHub.entryKey($0.date) > FitnessHub.entryKey($1.date) }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section(tr("fitness.quickWeighIn")) {
                    DatePicker(tr("planner.date"), selection: $date, in: ...Date(), displayedComponents: .date)
                    TextField(tr("fitness.weightKg"), text: $weightText)
                        .keyboardType(.decimalPad)
                    if let errorText {
                        Label(errorText, systemImage: "exclamationmark.triangle.fill")
                            .font(Typo.caption)
                            .foregroundStyle(Theme.danger)
                    }
                    Button(tr("common.save")) { save() }
                        .buttonStyle(.primary)
                }

                Section(tr("fitness.history")) {
                    if entries.isEmpty {
                        Text(tr("fitness.weightNone"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                    ForEach(entries) { entry in
                        historyRow(entry)
                    }
                    .onDelete { offsets in
                        let ids = offsets.map { entries[$0].id }
                        for id in ids { store.removeWeighIn(id: id) }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(tr("fitness.weightTitle"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { SheetCloseToolbar { dismiss() } }
        }
    }

    private func historyRow(_ entry: FitnessEntry) -> some View {
        let delta = FitnessCalc.weightDelta(store.fitnessEntries, entry: entry)
        return HStack(alignment: .center, spacing: Spacing.sm) {
            VStack(alignment: .leading, spacing: 2) {
                Text(ScreenDates.dayText(FitnessHub.entryKey(entry.date)))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                Text(FitnessFormat.kg(entry.weight ?? 0))
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
            }
            Spacer(minLength: Spacing.sm)
            VStack(alignment: .trailing, spacing: 4) {
                if let delta, delta != 0 {
                    Chip(text: (delta > 0 ? "+" : "") + FitnessFormat.kg(delta), systemImage: delta > 0 ? "arrow.up" : "arrow.down", tone: Theme.brandDeep)
                }
                if let bmi = entry.bmi {
                    Chip(text: "BMI \(bmi.formatted(.number.precision(.fractionLength(1))))", systemImage: nil, tone: toneColor(FitnessCalc.bmiTone(bmi)))
                }
                if let fat = entry.bodyFat {
                    Chip(text: "\(fat.formatted(.number.precision(.fractionLength(1))))%", systemImage: nil, tone: toneColor(FitnessCalc.bodyFatTone(fat)))
                }
            }
        }
        .frame(minHeight: 56)
        .accessibilityElement(children: .combine)
    }

    private func toneColor(_ tone: FitnessTone) -> Color {
        switch tone {
        case .info: return Theme.brand
        case .ok: return Theme.success
        case .warn: return Theme.warning
        case .bad: return Theme.danger
        }
    }

    private func save() {
        let cleaned = weightText.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)
        guard let kg = Double(cleaned), kg >= 20, kg <= 400 else {
            errorText = tr("fitness.weightRange")
            Haptics.warning()
            return
        }
        errorText = nil
        store.addWeighIn(kg: kg, on: LocalDate(date: date))
        weightText = ""
        Haptics.success()
    }
}
