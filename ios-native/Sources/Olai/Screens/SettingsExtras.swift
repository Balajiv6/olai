import SwiftUI
import OlaiCore

/// Settings for the Planner and Fitness features. Embed inside a `Form`:
///
///     Form { ...; PlannerFitnessSettingsSections(); ... }
///
/// It adds the Planner auto-archive choice, shortcuts to the Fitness targets and reminders, the Apple Health
/// switch and the privacy copy. Everything is stored in the same JSON document (`settings.plannerAutoArchiveDays`,
/// `settings.fitness`) or in UserDefaults (the Health switch, a device setting).
@MainActor
struct PlannerFitnessSettingsSections: View {
    @Environment(AppStore.self) private var store

    @AppStorage(FitnessView.healthEnabledKey) private var healthEnabled = false
    @State private var showTargets = false
    @State private var showReminders = false
    @State private var healthMessage: String?
    @State private var reader = HealthStepsReader()

    private let autoOptions: [Int] = [0, 7, 14, 30, 90]

    var body: some View {
        Group {
            Section {
                Picker(tr("planner.autoArchive"), selection: Binding<Int>(
                    get: { store.settings.plannerAutoArchiveDays ?? 0 },
                    set: { store.setAutoArchiveDays($0) }
                )) {
                    ForEach(autoOptions, id: \.self) { days in
                        Text(days == 0 ? tr("planner.autoOff") : trf("planner.autoDays", days)).tag(days)
                    }
                }
            } header: {
                Text(tr("planner.title"))
            } footer: {
                Text(tr("planner.autoArchiveHint"))
            }

            Section {
                Button {
                    showTargets = true
                } label: {
                    Label(tr("fitness.targets"), systemImage: "scope")
                        .frame(minHeight: 44)
                }
                .sheet(isPresented: $showTargets) {
                    TargetsSheet()
                        .ppSheet(detents: [.large])
                }
                Button {
                    showReminders = true
                } label: {
                    Label(tr("fitness.reminders"), systemImage: "bell")
                        .frame(minHeight: 44)
                }
                .sheet(isPresented: $showReminders) {
                    RemindersSheet()
                        .ppSheet(detents: [.large])
                }
                if HealthStepsReader.isAvailable {
                    Toggle(tr("settings.healthSteps"), isOn: Binding<Bool>(
                        get: { healthEnabled },
                        set: { setHealth($0) }
                    ))
                    .frame(minHeight: 44)
                }
                if let healthMessage {
                    Text(healthMessage)
                        .font(Typo.caption)
                        .foregroundStyle(Theme.warning)
                }
            } header: {
                Text(tr("fitness.title"))
            } footer: {
                Text(tr("fitness.privacyNote"))
            }
        }
    }

    private func setHealth(_ on: Bool) {
        guard on else {
            healthEnabled = false
            healthMessage = nil
            return
        }
        Task {
            do {
                try await reader.requestAccess()
                healthEnabled = true
                healthMessage = nil
            } catch {
                healthEnabled = false
                healthMessage = tr("fitness.healthError")
            }
        }
    }
}
