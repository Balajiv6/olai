import Foundation
import UserNotifications
import OlaiCore

/// Turns the Fitness reminder settings into local notifications. The plan itself (what fires when, the hard cap of
/// 60 pending requests) comes from `Reminders` in OlaiCore; this only talks to `UNUserNotificationCenter`.
@MainActor
enum ReminderScheduler {
    static let idPrefix = "pp-fitness."

    static func authorizationStatus() async -> UNAuthorizationStatus {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return settings.authorizationStatus
    }

    /// Asks for permission. Call only from a user gesture.
    static func requestPermission() async -> Bool {
        do {
            return try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
        } catch {
            return false
        }
    }

    /// The reminders the settings produce, already thinned to the notification budget.
    static func plan(settings: ReminderSettings?, meals: [MealSlot], workoutWeekdays: [Int], now: Date) -> ReminderThinResult {
        let schedule = Reminders.buildSchedule(
            settings,
            meals: meals,
            workoutWeekdays: workoutWeekdays,
            now: LocalDateTime(date: now)
        )
        return Reminders.thinToBudget(schedule, limit: FitnessConstants.reminderBudget)
    }

    /// DateComponents of a repeating trigger (`weekday` is 1 = Sunday for UserNotifications).
    static func triggerComponents(for item: PlannedReminder) -> DateComponents {
        var components = DateComponents()
        components.hour = item.hour
        components.minute = item.minute
        if let weekday = item.weekday {
            components.weekday = Reminders.toCapacitorWeekday(weekday)
        }
        return components
    }

    /// Replaces every pending fitness reminder with the current plan. Returns the plan that was scheduled.
    @discardableResult
    static func sync(settings: ReminderSettings?, meals: [MealSlot], workoutWeekdays: [Int], now: Date = Date()) async -> ReminderThinResult {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let stale = pending.map { $0.identifier }.filter { $0.hasPrefix(idPrefix) }
        if !stale.isEmpty {
            center.removePendingNotificationRequests(withIdentifiers: stale)
        }

        let result = plan(settings: settings, meals: meals, workoutWeekdays: workoutWeekdays, now: now)
        guard settings?.master == true else {
            return Reminders.thinToBudget([], limit: FitnessConstants.reminderBudget)
        }
        let status = await authorizationStatus()
        guard status == .authorized || status == .provisional || status == .ephemeral else { return result }

        for item in result.items {
            let content = UNMutableNotificationContent()
            let argument = item.params["meal"] ?? ""
            content.title = String(format: tr(item.titleKey), argument)
            content.body = String(format: tr(item.bodyKey), argument)
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(dateMatching: triggerComponents(for: item), repeats: true)
            let request = UNNotificationRequest(identifier: idPrefix + String(item.id), content: content, trigger: trigger)
            try? await center.add(request)
        }
        return result
    }
}
