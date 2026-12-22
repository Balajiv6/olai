import SwiftUI
import Charts
import UserNotifications
import OlaiCore

private struct WaterUndo: Identifiable {
    let id = UUID()
    let ml: Double
    let key: String
}

/// One line of "Today's plan": a planned workout or a meal.
struct PlanRow: Identifiable, Equatable {
    enum Kind: Equatable {
        case meal(id: String)
        case workout(planId: String, dayId: String)
    }

    let id: String
    let kind: Kind
    let minutes: Int?
    let time: String?
    let title: String
    let subtitle: String
    let done: Bool
}

/// Pure builder of the plan timeline (tested): workouts at the workout reminder time, meals at their own time,
/// untimed rows last.
enum PlanTimeline {
    static func rows(model: FitnessModel, mealKcalText: (Double) -> String, workoutSubtitle: (Int) -> String) -> [PlanRow] {
        var rows: [PlanRow] = []
        for workout in model.planned {
            let done = FitnessHub.isWorkoutDone(model.dayLog, planId: workout.planId, dayId: workout.dayId)
            rows.append(PlanRow(
                id: "w-\(workout.planId)-\(workout.dayId)",
                kind: .workout(planId: workout.planId, dayId: workout.dayId),
                minutes: FitnessHub.hhmmToMinutes(model.workoutTime),
                time: model.workoutTime,
                title: workout.name,
                subtitle: workoutSubtitle(workout.exercises),
                done: done
            ))
        }
        for meal in model.meals {
            rows.append(PlanRow(
                id: "m-\(meal.id)",
                kind: .meal(id: meal.id),
                minutes: FitnessHub.hhmmToMinutes(meal.time),
                time: meal.time,
                title: meal.name,
                subtitle: mealKcalText(meal.kcal),
                done: model.mealsDone.contains(meal.id)
            ))
        }
        return rows.enumerated().sorted { a, b in
            switch (a.element.minutes, b.element.minutes) {
            case let (x?, y?):
                if x != y { return x < y }
                return a.offset < b.offset
            case (nil, _?): return false
            case (_?, nil): return true
            case (nil, nil): return a.offset < b.offset
            }
        }.map { $0.element }
    }
}

/// Fitness v13 (design spec 19): today rings, quick actions, coach, plan, weight and week on one screen, with
/// sheets for steps, water, weight, diet, workout, targets and reminders. Maths lives in `FitnessHub`, `Nutrition`
/// and `Reminders` (OlaiCore).
@MainActor
struct FitnessView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router

    enum Sheet: String, Identifiable {
        case steps
        case water
        case weight
        case diet
        case workout
        case targets
        case reminders

        var id: String { rawValue }
    }

    static let healthEnabledKey = "olai.health.enabled"

    @State private var sheet: Sheet?
    @State private var stepsDay: String?
    @State private var waterUndo: WaterUndo?
    @State private var reminderNeedsPermission = false
    @State private var reader = HealthStepsReader()

    var body: some View {
        let now = Date()
        let model = store.fitnessModel(now: now)

        ScrollView {
            VStack(spacing: Spacing.lg) {
                headerRow(model)
                quickBar(model)
                heroCard(model)
                coachCard(model, now: now)
                planCard(model)
                weightCard(model)
                weekCard(model)
                privacyNote
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.xxl)
        }
        .background(AppBackground())
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if let undo = waterUndo {
                UndoBanner(
                    message: trf("fitness.waterAdded", FitnessFormat.volume(undo.ml)),
                    onUndo: {
                        store.addWater(ml: -undo.ml, key: undo.key)
                        waterUndo = nil
                    },
                    onDismiss: { waterUndo = nil }
                )
                .task(id: undo.id) {
                    try? await Task.sleep(nanoseconds: 5_000_000_000)
                    if waterUndo?.id == undo.id { waterUndo = nil }
                }
            }
        }
        .sheet(item: $sheet) { which in
            sheetContent(which, model: model)
        }
        .task {
            await refreshOnAppear(model)
        }
        .onAppear { handlePending() }
        .onChange(of: router.pendingAdd) { _, _ in handlePending() }
    }

    // MARK: Sheets

    @ViewBuilder
    private func sheetContent(_ which: Sheet, model: FitnessModel) -> some View {
        switch which {
        case .steps:
            StepsSheet(dayKey: stepsDay ?? model.key)
                .ppSheet(detents: [.large])
        case .water:
            WaterSheet()
                .ppSheet(detents: [.medium, .large])
        case .weight:
            WeightSheet()
                .ppSheet(detents: [.large])
        case .diet:
            DietSheet()
                .ppSheet(detents: [.large])
        case .workout:
            WorkoutSheet()
                .ppSheet(detents: [.large])
        case .targets:
            TargetsSheet()
                .ppSheet(detents: [.large])
        case .reminders:
            RemindersSheet()
                .ppSheet(detents: [.large])
        }
    }

    private func open(_ target: Sheet, day: String? = nil) {
        stepsDay = day
        sheet = target
    }

    private func handlePending() {
        guard router.pendingAdd == .measurement else { return }
        router.pendingAdd = nil
        sheet = .weight
    }

    // MARK: Header and quick bar

    private func headerRow(_ model: FitnessModel) -> some View {
        HStack(alignment: .center, spacing: Spacing.sm) {
            Text(ScreenDates.weekdayText(model.key))
                .font(Typo.title)
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityAddTraits(.isHeader)
            if model.streak > 0 {
                Chip(text: trf("fitness.streak", model.streak), systemImage: "flame.fill", tone: Theme.warning)
            }
            // Actions live in the page (the shell already provides the only navigation bar).
            HeaderIconButton(
                systemImage: reminderNeedsPermission ? "bell.badge" : "bell",
                verbatimLabel: tr("fitness.reminders")
            ) {
                sheet = .reminders
            }
            HeaderIconButton(systemImage: "scope", verbatimLabel: tr("fitness.targets")) {
                sheet = .targets
            }
        }
    }

    private func quickBar(_ model: FitnessModel) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Spacing.sm), count: 4), spacing: Spacing.sm) {
            quickTile(icon: "drop.fill", label: tr("fitness.quickWater")) {
                Haptics.soft()
                store.addWater(ml: model.glassMl, key: model.key)
                waterUndo = WaterUndo(ml: model.glassMl, key: model.key)
            }
            quickTile(icon: "figure.walk", label: tr("fitness.quickWalk")) { open(.steps) }
            quickTile(icon: "scalemass.fill", label: tr("fitness.quickWeight")) { open(.weight) }
            quickTile(icon: "fork.knife", label: tr("fitness.quickMeal")) { open(.diet) }
        }
    }

    private func quickTile(icon: String, label: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            VStack(spacing: Spacing.xs) {
                Image(systemName: icon)
                    .font(.title3)
                    .foregroundStyle(Theme.accentText)
                Text(label)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, minHeight: 64)
            .glassCard(padding: Spacing.xs)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(label))
    }

    // MARK: Hero

    private func heroCard(_ model: FitnessModel) -> some View {
        let progress = model.progress
        let rings: [RingSpec] = [
            RingSpec(id: "steps", fraction: progress.steps.fraction, over: false, tint: Theme.brand, icon: "figure.walk"),
            RingSpec(id: "water", fraction: progress.water.fraction, over: false, tint: Theme.water1, icon: "drop.fill"),
            RingSpec(id: "calories", fraction: progress.calories.fraction, over: progress.calories.over, tint: Theme.success, icon: "flame.fill"),
            RingSpec(id: "workout", fraction: progress.workout.fraction, over: false, tint: Theme.brandDeep, icon: "dumbbell.fill"),
        ]
        let summary = trf(
            "fitness.ringsAria",
            FitnessFormat.count(model.steps.steps),
            FitnessFormat.volume(model.waterMl),
            FitnessFormat.count(progress.calories.value)
        )

        return ViewThatFits(in: .horizontal) {
            HStack(alignment: .center, spacing: Spacing.lg) {
                TodayRings(rings: rings, score: model.score.progress.score)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(Text(summary))
                legend(model)
            }
            VStack(spacing: Spacing.md) {
                TodayRings(rings: rings, score: model.score.progress.score)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(Text(summary))
                legend(model)
            }
        }
        .glassCard()
    }

    private func legend(_ model: FitnessModel) -> some View {
        let progress = model.progress
        return VStack(alignment: .leading, spacing: 0) {
            legendRow(
                icon: "figure.walk",
                tint: Theme.brand,
                value: FitnessFormat.count(model.steps.steps),
                caption: trf("fitness.ofTarget", FitnessFormat.count(model.stepGoal)),
                hasTarget: true
            ) { open(.steps) }
            legendRow(
                icon: "drop.fill",
                tint: Theme.water1,
                value: FitnessFormat.volume(model.waterMl),
                caption: model.waterTarget.map { trf("fitness.ofTarget", FitnessFormat.volume($0)) } ?? tr("fitness.setTarget"),
                hasTarget: model.waterTarget != nil
            ) { open(.water) }
            legendRow(
                icon: "flame.fill",
                tint: Theme.success,
                value: FitnessFormat.count(progress.calories.value),
                caption: model.kcalTarget.map { trf("fitness.ofKcal", FitnessFormat.count($0)) } ?? tr("fitness.setTarget"),
                hasTarget: model.kcalTarget != nil
            ) { open(.diet) }
            legendRow(
                icon: "dumbbell.fill",
                tint: Theme.brandDeep,
                value: model.planned.first?.name ?? (model.plans.isEmpty ? tr("fitness.notPlanned") : tr("fitness.restDay")),
                caption: workoutState(model),
                hasTarget: true
            ) { open(.workout) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func workoutState(_ model: FitnessModel) -> String {
        if model.planned.isEmpty { return model.plans.isEmpty ? tr("fitness.notPlanned") : tr("fitness.restDay") }
        if model.workoutDone { return tr("fitness.workoutDone") }
        return trf("fitness.workoutPlannedAt", ScreenDates.timeText(model.workoutTime))
    }

    private func legendRow(
        icon: String,
        tint: Color,
        value: String,
        caption: String,
        hasTarget: Bool,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: Spacing.sm) {
                Image(systemName: icon)
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(Theme.onAccent)
                    .frame(width: 22, height: 22)
                    .background(Circle().fill(tint))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 0) {
                    Text(value)
                        .font(Typo.headline)
                        .monospacedDigit()
                        .foregroundStyle(Theme.textPrimary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    Text(caption)
                        .font(.caption2)
                        .foregroundStyle(hasTarget ? Theme.textSecondary : Theme.accentText)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }

    // MARK: Coach

    private func coachText(_ action: CoachAction) -> String {
        switch action.kind {
        case .setup: return tr("fitness.coachSetup")
        case .workout: return trf("fitness.coachWorkout", action.params["name"] ?? "")
        case .water: return tr("fitness.coachWater")
        case .steps: return trf("fitness.coachSteps", action.params["count"] ?? "")
        case .meal: return trf("fitness.coachMeal", action.params["meal"] ?? "")
        case .done: return tr("fitness.coachDone")
        case .idle: return tr("fitness.coachIdle")
        }
    }

    private func ctaLabel(_ cta: CoachCta) -> String {
        switch cta {
        case .targets: return tr("fitness.ctaTargets")
        case .workout: return tr("fitness.ctaWorkout")
        case .drink: return tr("fitness.ctaDrink")
        case .walk: return tr("fitness.ctaWalk")
        case .meal: return tr("fitness.ctaMeal")
        }
    }

    private func perform(_ cta: CoachCta, model: FitnessModel) {
        switch cta {
        case .targets: open(.targets)
        case .workout: open(.workout)
        case .drink:
            Haptics.soft()
            store.addWater(ml: model.glassMl, key: model.key)
            waterUndo = WaterUndo(ml: model.glassMl, key: model.key)
        case .walk: open(.steps)
        case .meal: open(.diet)
        }
    }

    private func coachCard(_ model: FitnessModel, now: Date) -> some View {
        let action = FitnessHub.nextBestAction(model.coachInput(now: now))
        return HStack(alignment: .center, spacing: Spacing.md) {
            Image(systemName: "sparkles")
                .font(.title3)
                .foregroundStyle(Theme.onAccent)
                .frame(width: 40, height: 40)
                .background(Theme.brandGradient, in: RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
                .accessibilityHidden(true)
            Text(coachText(action))
                .font(Typo.body.weight(.semibold))
                .foregroundStyle(Theme.textPrimary)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let cta = action.cta {
                Button(ctaLabel(cta)) {
                    perform(cta, model: model)
                }
                .buttonStyle(.primary)
                .fixedSize(horizontal: true, vertical: false)
            }
        }
        .frame(minHeight: 56)
        .glassCard()
        .accessibilityElement(children: .contain)
    }

    // MARK: Plan

    private func planCard(_ model: FitnessModel) -> some View {
        let rows = PlanTimeline.rows(
            model: model,
            mealKcalText: { kcal in kcal > 0 ? trf("fitness.kcalValue", FitnessFormat.count(kcal)) : "" },
            workoutSubtitle: { count in trf("fitness.exercisesCount", count) }
        )
        let doneCount = rows.filter { $0.done }.count

        return VStack(alignment: .leading, spacing: Spacing.sm) {
            HStack {
                ScreenSectionTitle(tr("fitness.planTitle"))
                if !rows.isEmpty {
                    Chip(text: trf("fitness.planDone", doneCount, rows.count), systemImage: "checkmark.circle", tone: Theme.success)
                }
            }
            if rows.isEmpty {
                Text(tr("fitness.planEmpty"))
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
            } else {
                ForEach(rows) { row in
                    planRow(row, model: model)
                    if row.id != rows.last?.id { Divider() }
                }
            }
            HStack(spacing: Spacing.md) {
                Button(tr("fitness.editDiet")) { open(.diet) }
                    .buttonStyle(.secondary)
                Button(tr("fitness.editWorkout")) { open(.workout) }
                    .buttonStyle(.secondary)
            }
        }
        .glassCard()
    }

    private func planRow(_ row: PlanRow, model: FitnessModel) -> some View {
        HStack(spacing: Spacing.md) {
            Text(row.time.map { ScreenDates.timeText($0) } ?? "")
                .font(Typo.caption.weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(Theme.textSecondary)
                .frame(width: 64, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                Text(row.title)
                    .font(Typo.body.weight(.semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .strikethrough(row.done)
                    .lineLimit(2)
                if !row.subtitle.isEmpty {
                    Text(row.subtitle)
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button {
                Haptics.tap()
                switch row.kind {
                case .meal(let id):
                    store.toggleMeal(id: id, key: model.key)
                case .workout(let planId, let dayId):
                    store.toggleWorkout(planId: planId, dayId: dayId, key: model.key)
                }
            } label: {
                Image(systemName: row.done ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .foregroundStyle(row.done ? Theme.success : Theme.textMuted)
                    .frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(trf("fitness.markDone", row.title)))
            .accessibilityAddTraits(row.done ? .isSelected : [])
        }
        .frame(minHeight: 56)
    }

    // MARK: Weight

    private struct WeightPoint: Identifiable {
        let id: String
        let date: Date
        let kg: Double
    }

    private func weightPoints(_ model: FitnessModel) -> [WeightPoint] {
        let cutoff = model.today.adding(days: -90)
        var points: [WeightPoint] = []
        for entry in model.weighIns {
            let key = FitnessHub.entryKey(entry.date)
            guard let day = LocalDate(isoString: key), day >= cutoff, let kg = entry.weight else { continue }
            points.append(WeightPoint(id: entry.id, date: ScreenDates.date(from: day), kg: kg))
        }
        return points
    }

    private func weightStatusText(_ projection: WeightProjection) -> String {
        switch projection.status {
        case .reached: return tr("fitness.weightReached")
        case .toward:
            if let eta = projection.etaDate, !projection.far {
                return trf("fitness.weightToward", ScreenDates.dayText(eta.isoString))
            }
            return tr("fitness.weightTowardFar")
        case .away: return tr("fitness.weightAway")
        case .flat: return tr("fitness.weightFlat")
        case .insufficient: return tr("fitness.weightInsufficient")
        case .none: return tr("fitness.weightNone")
        }
    }

    private func weightCard(_ model: FitnessModel) -> some View {
        let projection = model.weight
        let points = weightPoints(model)
        let weighIns = model.weighIns
        let delta: Double? = FitnessView.latestDelta(weighIns)

        return Button {
            open(.weight)
        } label: {
            VStack(alignment: .leading, spacing: Spacing.sm) {
                HStack(alignment: .firstTextBaseline) {
                    ScreenSectionTitle(tr("fitness.weightTitle"))
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Theme.textMuted)
                        .accessibilityHidden(true)
                }
                if let current = projection.currentKg {
                    HStack(alignment: .firstTextBaseline, spacing: Spacing.sm) {
                        Text(FitnessFormat.kg(current))
                            .font(Typo.heroValue)
                            .foregroundStyle(Theme.textPrimary)
                            .minimumScaleFactor(0.6)
                            .lineLimit(1)
                        if let delta, delta != 0 {
                            Chip(
                                text: (delta > 0 ? "+" : "") + FitnessFormat.kg(delta),
                                systemImage: delta > 0 ? "arrow.up" : "arrow.down",
                                tone: Theme.brandDeep
                            )
                        }
                    }
                    if let remaining = projection.remainingKg, projection.targetKg != nil {
                        Text(trf("fitness.weightToGo", FitnessFormat.kg(abs(remaining)), Int((projection.progressFraction * 100).rounded())))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                    }
                }
                Chip(text: weightStatusText(projection), systemImage: "scope", tone: projection.status == .away ? Theme.warning : Theme.brand)

                if points.count >= 2 {
                    weightChart(points: points, projection: projection)
                        .frame(height: 168)
                } else if projection.currentKg == nil {
                    Text(tr("fitness.weightNone"))
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .glassCard()
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    /// Change between the last two weigh-ins (nil with fewer than two).
    static func latestDelta(_ weighIns: [FitnessEntry]) -> Double? {
        guard weighIns.count >= 2,
              let last = weighIns[weighIns.count - 1].weight,
              let previous = weighIns[weighIns.count - 2].weight else { return nil }
        return last - previous
    }

    private func weightChart(points: [WeightPoint], projection: WeightProjection) -> some View {
        var forecast: [WeightPoint] = []
        if projection.status == .toward, !projection.far, let eta = projection.etaDate, let target = projection.targetKg, let last = points.last {
            forecast = [last, WeightPoint(id: "eta", date: ScreenDates.date(from: eta), kg: target)]
        }
        return Chart {
            ForEach(points) { point in
                LineMark(x: .value("Date", point.date), y: .value("kg", point.kg), series: .value("S", "weight"))
                    .foregroundStyle(Theme.brand)
                    .interpolationMethod(.monotone)
                PointMark(x: .value("Date", point.date), y: .value("kg", point.kg))
                    .foregroundStyle(Theme.brand)
                    .symbolSize(24)
            }
            if let target = projection.targetKg {
                RuleMark(y: .value("Target", target))
                    .lineStyle(StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
                    .foregroundStyle(Theme.success)
                    .annotation(position: .top, alignment: .trailing) {
                        Text(FitnessFormat.kg(target))
                            .font(.caption2)
                            .foregroundStyle(Theme.success)
                    }
            }
            ForEach(forecast) { point in
                LineMark(x: .value("Date", point.date), y: .value("kg", point.kg), series: .value("S", "forecast"))
                    .foregroundStyle(Theme.textMuted)
                    .lineStyle(StrokeStyle(lineWidth: 2, dash: [2, 4]))
            }
        }
        .chartYScale(domain: .automatic(includesZero: false))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(tr("fitness.weightTitle")))
        .accessibilityValue(Text(weightStatusText(projection)))
    }

    // MARK: Week

    private func weekCard(_ model: FitnessModel) -> some View {
        let week = model.week
        let chartHeight: CGFloat = 110
        let goal = max(1, model.stepGoal)

        return VStack(alignment: .leading, spacing: Spacing.md) {
            ScreenSectionTitle(tr("fitness.weekTitle"))

            HStack(alignment: .bottom, spacing: Spacing.xs) {
                ForEach(week.days, id: \.key) { day in
                    let ratio = min(1.4, day.steps / goal)
                    Button {
                        if !day.future { open(.steps, day: day.key) }
                    } label: {
                        VStack(spacing: Spacing.xs) {
                            ZStack(alignment: .bottom) {
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .fill(Theme.line.opacity(0.5))
                                    .frame(height: chartHeight)
                                RoundedRectangle(cornerRadius: 6, style: .continuous)
                                    .fill(day.metGoal ? Theme.success : Theme.brand)
                                    .frame(height: max(day.hasData ? 4 : 0, chartHeight * ratio / 1.4))
                                if day.metGoal {
                                    Image(systemName: "checkmark")
                                        .font(.caption2.weight(.bold))
                                        .foregroundStyle(Theme.onAccent)
                                        .padding(.bottom, 4)
                                }
                            }
                            .overlay(alignment: .bottom) {
                                Rectangle()
                                    .fill(Theme.textMuted)
                                    .frame(height: 1)
                                    .offset(y: -(chartHeight / 1.4))
                            }
                            Text(ScreenDates.shortWeekday(day.key))
                                .font(.caption2.weight(day.key == model.key ? .bold : .regular))
                                .foregroundStyle(day.key == model.key ? Theme.accentText : Theme.textSecondary)
                        }
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .opacity(day.future ? 0.4 : 1)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(ScreenDates.weekdayText(day.key)))
                    .accessibilityValue(Text(trf("fitness.stepsValue", FitnessFormat.count(day.steps)) + (day.metGoal ? ", " + tr("fitness.goalMet") : "")))
                }
            }

            LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: Spacing.sm)], spacing: Spacing.sm) {
                ScreenStat(title: tr("fitness.avgSteps"), value: FitnessFormat.count(Double(week.avgSteps)), systemImage: "figure.walk", tint: Theme.brand)
                ScreenStat(title: tr("fitness.daysAtGoal"), value: "\(week.stepGoalDays) / 7", systemImage: "checkmark.circle", tint: Theme.success)
                ScreenStat(title: tr("fitness.workoutsStat"), value: "\(week.workoutsDone) / \(week.workoutsPlanned)", systemImage: "dumbbell.fill", tint: Theme.brandDeep)
                if let adherence = week.dietAdherence {
                    ScreenStat(title: tr("fitness.dietStat"), value: "\(adherence)%", systemImage: "fork.knife", tint: Theme.warning)
                }
                ScreenStat(title: tr("fitness.waterDays"), value: "\(week.waterGoalDays) / 7", systemImage: "drop.fill", tint: Theme.water1)
                if let change = week.weightChangeKg {
                    ScreenStat(title: tr("fitness.weightChange"), value: (change > 0 ? "+" : "") + FitnessFormat.kg(change), systemImage: "scalemass", tint: Theme.brandDeep)
                }
            }
        }
        .glassCard()
    }

    private var privacyNote: some View {
        Label {
            Text(tr("fitness.privacyNote"))
                .font(Typo.caption)
                .foregroundStyle(Theme.textMuted)
        } icon: {
            Image(systemName: "lock.shield")
                .foregroundStyle(Theme.textMuted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: Background work

    private func refreshOnAppear(_ model: FitnessModel) async {
        if UserDefaults.standard.bool(forKey: Self.healthEnabledKey), HealthStepsReader.isAvailable {
            if let value = try? await reader.steps(on: model.today) {
                store.setHealthSteps(value, key: model.key)
            }
        }

        let settings = model.prefs.reminders
        if settings?.master == true {
            let status = await ReminderScheduler.authorizationStatus()
            reminderNeedsPermission = (status == .notDetermined || status == .denied)
            await ReminderScheduler.sync(
                settings: settings,
                meals: model.meals,
                workoutWeekdays: model.workoutWeekdays
            )
        } else {
            reminderNeedsPermission = false
        }
    }
}
