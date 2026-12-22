import Foundation
import Observation
import OlaiCore

/// The single source of truth for the UI. Holds the AppData document, saves after every change
/// and exposes the derived values the screens need (all maths lives in OlaiCore).
@MainActor
@Observable
final class AppStore {
    var data: AppData
    /// The month shown on the Dashboard and Expenses screens.
    var selectedMonth: YearMonth
    var errorMessage: String?

    /// Snapshot taken before the Organise sheet applies group suggestions, so it can be undone.
    var organiseUndo: OrganiseUndo?

    /// Bumped on every `save()`; invalidates `sectionCache`. Change `data` through `update`/`save`, not directly,
    /// for the typed sections below (settings bindings are fine: they are not part of those sections).
    @ObservationIgnored fileprivate var sectionRevision = 0
    @ObservationIgnored fileprivate let sectionCache = TypedSectionCache()

    @ObservationIgnored private let persistence: PersistenceStore?
    /// The only clock of the app. Tests inject a fixed one.
    @ObservationIgnored private let clock: () -> Date

    /// - Parameter persistence: pass nil to keep everything in memory (previews).
    /// - Parameter now: fixes the clock (tests). nil = the real time.
    init(persistence: PersistenceStore? = try? PersistenceStore(), now: Date? = nil) {
        self.persistence = persistence
        let clockFn: () -> Date
        if let fixed = now {
            clockFn = { fixed }
        } else {
            clockFn = { Date() }
        }
        self.clock = clockFn
        self.selectedMonth = YearMonth.current(now: clockFn())

        var loaded = AppData.empty()
        var startupError: String?
        if let persistence {
            do {
                if let existing = try persistence.load() {
                    loaded = existing
                }
            } catch {
                // Keep the unreadable file for recovery instead of overwriting it.
                _ = try? persistence.quarantineCorruptFile()
                startupError = "Your saved data could not be read. The file was kept aside and a fresh one was started."
            }
        }
        self.data = loaded
        self.errorMessage = startupError
        // Older native data has actual expenses without a planned expense: adopt them once.
        if adoptOrphanActuals() { save() }
    }

    // MARK: Clock

    var now: Date { clock() }
    var today: LocalDate { LocalDate(date: clock()) }
    var currentMonth: YearMonth { YearMonth.current(now: clock()) }

    // MARK: Persistence

    func save() {
        data.recomputeDerived()
        // Every data change ends here (update, import, reset, settings edits): drop the decoded sections.
        sectionRevision += 1
        guard let persistence else { return }
        do {
            try persistence.save(data)
        } catch {
            errorMessage = "Your changes could not be saved: \(error.localizedDescription)"
        }
    }

    /// Applies a change and saves.
    func update(_ change: (inout AppData) -> Void) {
        change(&data)
        save()
    }

    // MARK: Backup

    /// Replaces all data with the contents of a Olai JSON backup. Returns import warnings.
    @discardableResult
    func importBackup(from url: URL) throws -> [String] {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let raw = try Data(contentsOf: url)
        return try importBackup(data: raw)
    }

    @discardableResult
    func importBackup(data raw: Data) throws -> [String] {
        let result = try BackupImporter.importBackup(from: raw)
        data = result.appData
        _ = adoptOrphanActuals()
        organiseUndo = nil
        save()
        return result.warnings
    }

    func exportBackupData(excludingSensitive: Bool = false) throws -> Data {
        var snapshot = data
        snapshot.recomputeDerived()
        return try BackupExporter.encode(snapshot, excludingSensitive: excludingSensitive)
    }

    func resetAllData() {
        data = AppData.empty()
        save()
    }

    // MARK: Typed sections (cached)

    // `AppData` decodes these from JSON on every access; the cache decodes each once per data revision.
    // `from: data` is always read so SwiftUI keeps tracking `data` even on a cache hit.
    var todos: [TodoItem] {
        sectionCache.todos(revision: sectionRevision, from: data) { $0.todos }
    }

    var fitnessLog: [String: FitnessDayLog] {
        sectionCache.fitnessLog(revision: sectionRevision, from: data) { $0.fitnessLog }
    }

    var walkSessions: [WalkSession] {
        sectionCache.walkSessions(revision: sectionRevision, from: data) { $0.walkSessions }
    }

    var workoutPlans: [WorkoutPlan] {
        sectionCache.workoutPlans(revision: sectionRevision, from: data) { $0.workoutPlans }
    }

    var fitnessEntries: [FitnessEntry] {
        sectionCache.fitnessEntries(revision: sectionRevision, from: data) { $0.fitnessEntries }
    }

    // MARK: Derived values

    var settings: AppSettings { data.settings }

    var currency: CurrencyFormatter {
        CurrencyFormatter(currencyCode: data.settings.resolvedBaseCurrency)
    }

    var converter: CurrencyConverter {
        CurrencyConverter(settings: data.settings)
    }

    /// Actual-expense month key for the selected month ("MMMM YYYY", English).
    var selectedActualMonth: String { selectedMonth.longKey }

    var monthSummary: MonthSummary {
        FinanceSummary.monthSummary(incomes: data.income, expenses: data.actualExpenses, month: selectedActualMonth)
    }

    /// Spend lines of the selected month (actual, or planned until an actual is entered), merged by name,
    /// biggest first, with the tail folded into one "Other" item.
    func spendBreakdown(otherLabel: String) -> [Visuals.SpendItem] {
        let month = selectedActualMonth
        let lines = data.actualExpenses
            .filter { $0.month == month }
            .map { Visuals.SpendItem(name: $0.name, amount: $0.actual ?? $0.planned) }
        return Visuals.buildSpendBreakdown(lines, maxItems: 5, otherLabel: otherLabel)
    }

    var budgetSummaries: [BudgetSummary] {
        Budgets.buildSummaries(
            budgetLimits: data.budgetLimits,
            actualExpenses: data.actualExpenses,
            month: selectedActualMonth
        )
    }

    func moveMonth(by delta: Int) {
        selectedMonth = selectedMonth.adding(months: delta)
    }
}

/// Per-store cache of the typed sections that `AppData` decodes from JSON on every access.
/// Valid for one `AppStore.sectionRevision`; reference type so reading never mutates the (observed) store.
final class TypedSectionCache {
    private var revision = -1
    private var todosValue: [TodoItem]?
    private var fitnessLogValue: [String: FitnessDayLog]?
    private var walkSessionsValue: [WalkSession]?
    private var workoutPlansValue: [WorkoutPlan]?
    private var fitnessEntriesValue: [FitnessEntry]?

    private func sync(_ newRevision: Int) {
        guard newRevision != revision else { return }
        revision = newRevision
        todosValue = nil
        fitnessLogValue = nil
        walkSessionsValue = nil
        workoutPlansValue = nil
        fitnessEntriesValue = nil
    }

    func todos(revision: Int, from data: AppData, decode: (AppData) -> [TodoItem]) -> [TodoItem] {
        sync(revision)
        if let cached = todosValue { return cached }
        let fresh = decode(data)
        todosValue = fresh
        return fresh
    }

    func fitnessLog(revision: Int, from data: AppData, decode: (AppData) -> [String: FitnessDayLog]) -> [String: FitnessDayLog] {
        sync(revision)
        if let cached = fitnessLogValue { return cached }
        let fresh = decode(data)
        fitnessLogValue = fresh
        return fresh
    }

    func walkSessions(revision: Int, from data: AppData, decode: (AppData) -> [WalkSession]) -> [WalkSession] {
        sync(revision)
        if let cached = walkSessionsValue { return cached }
        let fresh = decode(data)
        walkSessionsValue = fresh
        return fresh
    }

    func workoutPlans(revision: Int, from data: AppData, decode: (AppData) -> [WorkoutPlan]) -> [WorkoutPlan] {
        sync(revision)
        if let cached = workoutPlansValue { return cached }
        let fresh = decode(data)
        workoutPlansValue = fresh
        return fresh
    }

    func fitnessEntries(revision: Int, from data: AppData, decode: (AppData) -> [FitnessEntry]) -> [FitnessEntry] {
        sync(revision)
        if let cached = fitnessEntriesValue { return cached }
        let fresh = decode(data)
        fitnessEntriesValue = fresh
        return fresh
    }
}
