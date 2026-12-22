import Foundation

// Port of client/src/utils/reminders.ts: the schedule the reminder settings produce, thinned to the platform's
// notification budget. Pure and deterministic; `now` is a `LocalDateTime`.

public enum ReminderKind: String, CaseIterable, Sendable {
    case water
    case stand
    case daily
    case workout
    case meal
}

public struct PlannedReminder: Equatable, Identifiable, Sendable {
    /// Stable text key, e.g. `water@0900`, `workout@1-1730`, `meal:<id>`.
    public var key: String
    /// Stable positive int32 derived from `key`.
    public var id: Int
    public var kind: ReminderKind
    public var hour: Int
    public var minute: Int
    /// ISO weekday 1-7; nil = every day.
    public var weekday: Int?
    public var titleKey: String
    public var bodyKey: String
    public var params: [String: String]
}

public struct DueReminder: Equatable, Sendable {
    public var item: PlannedReminder
    public var at: LocalDateTime
}

public struct ReminderThinResult: Equatable, Sendable {
    public var items: [PlannedReminder]
    /// Kinds that were spaced out.
    public var thinned: [ReminderKind]
    /// How many reminders the hard cap dropped.
    public var capped: Int
}

public enum Reminders {
    private static func p2(_ n: Int) -> String {
        n < 10 ? "0" + String(n) : String(n)
    }

    private static func hhmm(_ minutes: Int) -> String {
        p2(minutes / 60) + p2(minutes % 60)
    }

    private static func text(_ kind: ReminderKind) -> (title: String, body: String) {
        switch kind {
        case .water: return ("fitnessHub.notifWaterTitle", "fitnessHub.notifWaterBody")
        case .stand: return ("fitnessHub.notifStandTitle", "fitnessHub.notifStandBody")
        case .daily: return ("fitnessHub.notifDailyTitle", "fitnessHub.notifDailyBody")
        case .workout: return ("fitnessHub.notifWorkoutTitle", "fitnessHub.notifWorkoutBody")
        case .meal: return ("fitnessHub.notifMealTitle", "fitnessHub.notifMealBody")
        }
    }

    /// FNV-1a 32 bit masked to 31 bits (positive int32), linear probing against `used`. Hashes the UTF-16 code
    /// units of the key, like the web app, so ids match across platforms.
    public static func reminderId(_ key: String, used: Set<Int> = []) -> Int {
        var h: UInt32 = 0x811c9dc5
        for unit in key.utf16 {
            h ^= UInt32(unit)
            h = h &* 0x01000193
        }
        var id = Int(h & 0x7fffffff)
        if id == 0 { id = 1 }
        while used.contains(id) {
            id = id >= 0x7fffffff ? 1 : id + 1
        }
        return id
    }

    /// Minutes of the day from `start` to `end` inclusive, every `intervalMin`. A bad interval or window gives just
    /// the start.
    public static func expandTimes(start: String, end: String, intervalMin: Int) -> [Int] {
        guard let s = FitnessHub.hhmmToMinutes(start) else { return [] }
        guard let e = FitnessHub.hhmmToMinutes(end), e >= s, intervalMin > 0 else { return [s] }
        var out: [Int] = []
        var m = s
        while m <= e {
            out.append(m)
            m += intervalMin
        }
        return out
    }

    /// Is the minute of day inside the quiet window (start inclusive, end exclusive; the window may cross midnight)?
    public static func inQuiet(_ minuteOfDay: Int, quiet: QuietWindow?) -> Bool {
        guard let quiet = quiet, let s = FitnessHub.hhmmToMinutes(quiet.start), let e = FitnessHub.hhmmToMinutes(quiet.end), s != e else {
            return false
        }
        return s < e ? (minuteOfDay >= s && minuteOfDay < e) : (minuteOfDay >= s || minuteOfDay < e)
    }

    /// ISO weekday (1 Mon ... 7 Sun) to the Capacitor / UserNotifications weekday (1 Sun ... 7 Sat).
    public static func toCapacitorWeekday(_ iso: Int) -> Int {
        (iso % 7) + 1
    }

    private static func matchesDay(_ item: PlannedReminder, _ date: LocalDate) -> Bool {
        item.weekday == nil || item.weekday == date.isoWeekday
    }

    /// The first moment strictly after `now` at which the reminder fires.
    public static func nextDueAt(_ item: PlannedReminder, now: LocalDateTime) -> LocalDateTime {
        for i in 0...8 {
            let day = now.date.adding(days: i)
            if !matchesDay(item, day) { continue }
            let at = LocalDateTime(date: day, hour: item.hour, minute: item.minute)
            if at > now { return at }
        }
        return LocalDateTime(date: now.date.adding(days: 8), hour: item.hour, minute: item.minute)
    }

    /// Every firing with `from < at <= to`, oldest first (used for catch-up).
    public static func dueBetween(_ items: [PlannedReminder], from: LocalDateTime, to: LocalDateTime) -> [DueReminder] {
        var out: [DueReminder] = []
        if to <= from { return out }
        var day = from.date
        while day <= to.date {
            for item in items where matchesDay(item, day) {
                let at = LocalDateTime(date: day, hour: item.hour, minute: item.minute)
                if at > from && at <= to { out.append(DueReminder(item: item, at: at)) }
            }
            day = day.adding(days: 1)
        }
        return out.sorted { a, b in
            if a.at != b.at { return a.at < b.at }
            return a.item.key < b.item.key
        }
    }

    private struct Draft {
        var key: String
        var kind: ReminderKind
        var hour: Int
        var minute: Int
        var weekday: Int?
        var params: [String: String]
    }

    /// The reminders the settings produce, ordered by the next time each one is due after `now`. `workoutWeekdays`
    /// are the ISO weekdays that have a planned workout.
    public static func buildSchedule(
        _ settings: ReminderSettings?,
        meals: [MealSlot],
        workoutWeekdays: [Int],
        now: LocalDateTime
    ) -> [PlannedReminder] {
        guard let settings = settings, settings.master == true else { return [] }
        let quiet = settings.quiet ?? FitnessConstants.defaultReminders.quiet
        var drafts: [Draft] = []

        func add(_ draft: Draft) {
            if !inQuiet(draft.hour * 60 + draft.minute, quiet: quiet) { drafts.append(draft) }
        }

        if let w = settings.water, w.on {
            for m in expandTimes(start: w.start, end: w.end, intervalMin: w.intervalMin) {
                add(Draft(key: "water@" + hhmm(m), kind: .water, hour: m / 60, minute: m % 60, weekday: nil, params: [:]))
            }
        }

        if let s = settings.stand, s.on {
            for m in expandTimes(start: s.start, end: s.end, intervalMin: s.intervalMin) {
                if s.weekdaysOnly == true {
                    for wd in 1...5 {
                        add(Draft(key: "stand@" + String(wd) + "-" + hhmm(m), kind: .stand, hour: m / 60, minute: m % 60, weekday: wd, params: [:]))
                    }
                } else {
                    add(Draft(key: "stand@" + hhmm(m), kind: .stand, hour: m / 60, minute: m % 60, weekday: nil, params: [:]))
                }
            }
        }

        if let d = settings.daily, d.on {
            var seen = Set<String>()
            var unique: [String] = []
            for t in d.times where !seen.contains(t) {
                seen.insert(t)
                unique.append(t)
            }
            for t in unique.prefix(2) {
                if let m = FitnessHub.hhmmToMinutes(t) {
                    add(Draft(key: "daily@" + hhmm(m), kind: .daily, hour: m / 60, minute: m % 60, weekday: nil, params: [:]))
                }
            }
        }

        if let wk = settings.workout, wk.on, let wkMin = FitnessHub.hhmmToMinutes(wk.time) {
            let days = Array(Set(workoutWeekdays)).filter { $0 >= 1 && $0 <= 7 }.sorted()
            for wd in days {
                add(Draft(key: "workout@" + String(wd) + "-" + hhmm(wkMin), kind: .workout, hour: wkMin / 60, minute: wkMin % 60, weekday: wd, params: [:]))
            }
        }

        if let ml = settings.meal, ml.on {
            for meal in meals {
                guard let t = FitnessHub.hhmmToMinutes(meal.time) else { continue }
                let m = t - max(0, ml.leadMin)
                if m < 0 { continue }
                add(Draft(key: "meal:" + meal.id, kind: .meal, hour: m / 60, minute: m % 60, weekday: nil, params: ["meal": meal.name]))
            }
        }

        var used = Set<Int>()
        let sortedDrafts = drafts.sorted { $0.key < $1.key }
        var items: [PlannedReminder] = []
        for draft in sortedDrafts {
            let id = reminderId(draft.key, used: used)
            used.insert(id)
            let copy = text(draft.kind)
            items.append(PlannedReminder(
                key: draft.key,
                id: id,
                kind: draft.kind,
                hour: draft.hour,
                minute: draft.minute,
                weekday: draft.weekday,
                titleKey: copy.title,
                bodyKey: copy.body,
                params: draft.params
            ))
        }
        return StableSort.sorted(items) { a, b in
            let da = nextDueAt(a, now: now)
            let db = nextDueAt(b, now: now)
            if da != db { return da < db }
            return a.key < b.key
        }
    }

    private static func slotOf(_ item: PlannedReminder) -> Int {
        item.hour * 60 + item.minute
    }

    /// Drops every second TIME SLOT of a kind (whole slots, across all weekdays), so weekday-only reminders keep an
    /// even rhythm.
    private static func everyOther(_ items: [PlannedReminder], kind: ReminderKind) -> (items: [PlannedReminder], changed: Bool) {
        let slots = Array(Set(items.filter { $0.kind == kind }.map { slotOf($0) })).sorted()
        var drop = Set<Int>()
        for (index, slot) in slots.enumerated() where index % 2 == 1 { drop.insert(slot) }
        if drop.isEmpty { return (items, false) }
        return (items.filter { !($0.kind == kind && drop.contains(slotOf($0))) }, true)
    }

    /// Kinds in the order they are dropped by the final hard cap (first = dropped first, last = kept longest).
    private static let dropOrder: [ReminderKind] = [.water, .stand, .meal, .workout, .daily]

    private static func rank(_ kind: ReminderKind) -> Int {
        dropOrder.firstIndex(of: kind) ?? -1
    }

    /// Hard cap: removes items of the lowest-priority kinds first (latest in the day first) until `limit` is met.
    private static func hardCap(_ items: [PlannedReminder], limit: Int) -> (items: [PlannedReminder], changed: Bool) {
        if items.count <= limit { return (items, false) }
        let order = items.sorted { a, b in
            let ra = rank(a.kind)
            let rb = rank(b.kind)
            if ra != rb { return ra < rb }
            let sa = slotOf(a)
            let sb = slotOf(b)
            if sa != sb { return sa > sb }
            return a.key > b.key
        }
        let dropCount = items.count - max(0, limit)
        let drop = Set(order.prefix(dropCount).map { $0.key })
        return (items.filter { !drop.contains($0.key) }, true)
    }

    /// Turns weekday-only stand reminders into daily ones (one per time slot).
    private static func flattenStand(_ items: [PlannedReminder]) -> [PlannedReminder] {
        var seen = Set<String>()
        var out: [PlannedReminder] = []
        for item in items {
            if item.kind != .stand || item.weekday == nil {
                out.append(item)
                continue
            }
            let k = String(item.hour) + ":" + String(item.minute)
            if seen.contains(k) { continue }
            seen.insert(k)
            var copy = item
            copy.key = "stand@" + hhmm(item.hour * 60 + item.minute)
            copy.weekday = nil
            out.append(copy)
        }
        return out
    }

    /// Brings the schedule under the platform budget, in this order: space out water (twice), space out stand
    /// (twice), turn weekday-only stand reminders into daily ones, then a hard cap that drops water, stand, meal,
    /// workout, daily in that order. `thinned` says what was spaced out, `capped` how many reminders the hard cap
    /// dropped.
    public static func thinToBudget(_ input: [PlannedReminder], limit: Int = FitnessConstants.reminderBudget) -> ReminderThinResult {
        var items = input
        var touched = false
        var thinned: [ReminderKind] = []
        func note(_ kind: ReminderKind) {
            if !thinned.contains(kind) { thinned.append(kind) }
        }

        let kinds: [ReminderKind] = [.water, .water, .stand, .stand, .stand]
        var n = 0
        while n < kinds.count && items.count > limit {
            var next: [PlannedReminder]
            switch n {
            case 0, 1:
                let result = everyOther(items, kind: .water)
                next = result.items
                if result.changed { touched = true }
            case 2, 3:
                let result = everyOther(items, kind: .stand)
                next = result.items
                if result.changed { touched = true }
            default:
                next = flattenStand(items)
                touched = true
            }
            if next != items { note(kinds[n]) }
            items = next
            n += 1
        }
        let before = items.count
        let capResult = hardCap(items, limit: limit)
        items = capResult.items
        if capResult.changed { touched = true }
        let capped = before - items.count
        if !touched { return ReminderThinResult(items: items, thinned: [], capped: 0) }

        var used = Set<Int>()
        var withIds: [PlannedReminder] = []
        for item in items {
            let id = reminderId(item.key, used: used)
            used.insert(id)
            var copy = item
            copy.id = id
            withIds.append(copy)
        }
        return ReminderThinResult(items: withIds, thinned: thinned, capped: capped)
    }
}
