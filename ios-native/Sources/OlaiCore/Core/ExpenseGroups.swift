import Foundation

/// The four-state status of an expense line or a whole group.
public enum ItemStatus: String, CaseIterable, Sendable {
    case overdue
    case over
    case onTrack
    case notEntered

    /// Severity: overdue 4, over 3, notEntered 2, onTrack 1.
    public var rank: Int {
        switch self {
        case .overdue: return 4
        case .over: return 3
        case .notEntered: return 2
        case .onTrack: return 1
        }
    }

    /// English labels of the design spec ("Overdue", "Over by", "Not entered", "On track"). The UI localises.
    public var englishLabel: String {
        switch self {
        case .overdue: return "Overdue"
        case .over: return "Over by"
        case .notEntered: return "Not entered"
        case .onTrack: return "On track"
        }
    }
}

public struct StatusContext {
    /// The current local day.
    public var today: LocalDate
    /// The month being shown.
    public var month: YearMonth
    /// Due day (1-28) per group id.
    public var dueDay: (String) -> Int

    public init(today: LocalDate, month: YearMonth, dueDay: @escaping (String) -> Int) {
        self.today = today
        self.month = month
        self.dueDay = dueDay
    }
}

public struct GroupStatus: Equatable, Sendable {
    public var state: ItemStatus
    /// overdue + over.
    public var attention: Int
    public var total: Int
    public var over: Int
    public var overdue: Int
    public var notEntered: Int
}

public struct GroupRow: Identifiable, Sendable {
    public var group: ExpenseGroup
    /// Sorted worst first.
    public var rows: [MonthRow]
    /// Status of every row, by row name.
    public var statuses: [String: ItemStatus]
    public var planned: Double
    public var actual: Double
    public var hasActuals: Bool
    public var diff: Double?
    public var status: GroupStatus

    public var id: String { group.id }
}

public struct GroupSuggestion: Equatable, Sendable {
    public var name: String
    public var suggested: String
    /// A keyword matched.
    public var confident: Bool
}

/// Port of client/src/utils/expenseGroups.ts. Pure: `today` is always a parameter.
public enum ExpenseGroups {
    public static let otherGroupId = "other"
    /// Day of the month after which a not-yet-entered item counts as Overdue.
    public static let defaultDueDay = 10

    public static let defaultGroups: [ExpenseGroup] = [
        ExpenseGroup(id: "monthly", name: "Monthly expenses", nameKey: "expensesPage.groups.monthly", color: "a", icon: "home", order: 0),
        ExpenseGroup(id: "card", name: "Credit card", nameKey: "expensesPage.groups.card", color: "info", icon: "card", order: 1),
        ExpenseGroup(id: "emi", name: "EMI and loans", nameKey: "expensesPage.groups.emi", color: "warn", icon: "bank", order: 2),
        ExpenseGroup(id: "support", name: "Support family", nameKey: "expensesPage.groups.support", color: "ok", icon: "heart", order: 3),
        ExpenseGroup(id: "other", name: "Other", nameKey: "expensesPage.groups.other", color: "neutral", icon: "wallet", order: 4),
    ]

    static func otherDefault() -> ExpenseGroup {
        defaultGroups[defaultGroups.count - 1]
    }

    /// Stored groups (or the defaults), sorted by `order`; always contains `other`.
    public static func resolve(_ settings: AppSettings?) -> [ExpenseGroup] {
        var base: [ExpenseGroup]
        if let stored = settings?.expenseGroups, !stored.isEmpty {
            base = stored
        } else {
            base = defaultGroups
        }
        if !base.contains(where: { $0.id == otherGroupId }) {
            var other = otherDefault()
            other.order = base.reduce(-1) { max($0, $1.order) } + 1
            base.append(other)
        }
        return base.sorted { $0.order < $1.order }
    }

    /// Display name: the localised name until the user renames the group (a rename clears `nameKey`).
    public static func displayName(_ group: ExpenseGroup, localize: (String) -> String) -> String {
        if let key = group.nameKey, !key.isEmpty { return localize(key) }
        return group.name
    }

    static func clampDueDay(_ value: Int?) -> Int? {
        guard let day = value else { return nil }
        return min(28, max(1, day))
    }

    /// Default due day from settings, clamped to 1-28 (10 when missing).
    public static func resolveDueDay(_ settings: AppSettings?) -> Int {
        clampDueDay(settings?.expenseDueDay) ?? defaultDueDay
    }

    /// Per-group due day: the group's own, else the settings default, else 10.
    public static func dueDayResolver(_ groups: [ExpenseGroup], defaultDay: Int = defaultDueDay) -> (String) -> Int {
        let fallback = clampDueDay(defaultDay) ?? defaultDueDay
        return { groupId in
            let own = groups.first(where: { $0.id == groupId })?.dueDay
            return clampDueDay(own) ?? fallback
        }
    }

    // MARK: Suggestions

    /// Lowercase, accent-stripped.
    static func normalize(_ text: String) -> String {
        let decomposed = text.decomposedStringWithCanonicalMapping
        var scalars = String.UnicodeScalarView()
        for scalar in decomposed.unicodeScalars {
            switch scalar.properties.generalCategory {
            case .nonspacingMark, .spacingMark, .enclosingMark:
                continue
            default:
                scalars.append(scalar)
            }
        }
        return String(scalars).lowercased()
    }

    /// Keyword seeds (en/fr/nl), matched at the start of a word. Checked in this order: `rent` must not hit "parents".
    static let keywords: [(String, [String])] = [
        ("card", ["credit card", "creditcard", "visa", "mastercard", "carte", "kredietkaart"]),
        ("emi", ["emi", "loan", "mortgage", "pret", "lening", "hypotheek", "hypotheque"]),
        ("support", ["parents", "india", "remit", "ouders", "soutien", "support"]),
        ("monthly", [
            "grocer", "food", "school", "gas", "electric", "water", "energie", "energy", "mobile", "phone", "internet", "gym", "insurance",
            "assurance", "verzekering", "doctor", "medic", "rent", "huur", "loyer", "subscription", "abonnement", "transport", "courses",
            "boodschappen", "ecole", "schule", "telephone", "telefoon", "dokter", "docteur",
        ]),
    ]

    private static func isAlphanumericAscii(_ ch: Character) -> Bool {
        guard let scalar = ch.unicodeScalars.first, ch.unicodeScalars.count == 1 else { return false }
        let v = scalar.value
        return (v >= 48 && v <= 57) || (v >= 97 && v <= 122)
    }

    /// True when `keyword` occurs in `text` at the start of a word.
    static func startsAWord(_ text: String, _ keyword: String) -> Bool {
        let hay = Array(text)
        let needle = Array(keyword)
        if needle.isEmpty || hay.count < needle.count { return false }
        var from = 0
        while from + needle.count <= hay.count {
            var matches = true
            var j = 0
            while j < needle.count {
                if hay[from + j] != needle[j] {
                    matches = false
                    break
                }
                j += 1
            }
            if matches {
                if from == 0 || !isAlphanumericAscii(hay[from - 1]) { return true }
            }
            from += 1
        }
        return false
    }

    /// Group id of the first keyword hit, or nil.
    static func keywordHit(_ name: String) -> String? {
        let text = normalize(name)
        for (id, words) in keywords {
            if words.contains(where: { startsAWord(text, $0) }) { return id }
        }
        return nil
    }

    /// Suggested group id for an expense name; a hit on a group the user deleted, or no hit, gives `other`.
    public static func suggestGroup(_ name: String, groups: [ExpenseGroup]) -> String {
        if let hit = keywordHit(name), groups.contains(where: { $0.id == hit }) { return hit }
        return otherGroupId
    }

    // MARK: Name to group

    private static func isValid(_ id: String?, in groups: [ExpenseGroup]) -> Bool {
        guard let id = id, !id.isEmpty else { return false }
        return groups.contains { $0.id == id }
    }

    /// Group id per expense name. An explicit `groupId` wins (region 1 first, then region 2); an unknown id
    /// gives `other`. Names without any `groupId` are not listed: callers treat a missing key as `other`.
    public static func buildNameToGroup(_ expenses: [Expense], _ region2: [RegionExpense], groups: [ExpenseGroup]) -> [String: String] {
        var map: [String: String] = [:]
        for expense in expenses {
            if let id = expense.groupId, !id.isEmpty, map[expense.name] == nil {
                map[expense.name] = isValid(id, in: groups) ? id : otherGroupId
            }
        }
        for expense in region2 {
            if let id = expense.groupId, !id.isEmpty, map[expense.name] == nil {
                map[expense.name] = isValid(id, in: groups) ? id : otherGroupId
            }
        }
        return map
    }

    /// Names without an explicit group id, with a suggestion each, in first-seen order.
    public static func migrate(_ expenses: [Expense], _ region2: [RegionExpense], groups: [ExpenseGroup]) -> [GroupSuggestion] {
        var grouped = Set<String>()
        for expense in expenses {
            if let id = expense.groupId, !id.isEmpty { grouped.insert(expense.name) }
        }
        for expense in region2 {
            if let id = expense.groupId, !id.isEmpty { grouped.insert(expense.name) }
        }
        let names = ExpenseMonths.orderedNames(expenses, region2)
        var out: [GroupSuggestion] = []
        for name in names where !grouped.contains(name) {
            let suggested = suggestGroup(name, groups: groups)
            out.append(GroupSuggestion(
                name: name,
                suggested: suggested,
                confident: keywordHit(name) != nil && suggested != otherGroupId
            ))
        }
        return out
    }

    /// Writes `groupId` on every expense (both regions) whose name is in `map`. Pure: new arrays.
    public static func applyAssignments(
        _ expenses: [Expense],
        _ region2: [RegionExpense],
        map: [String: String]
    ) -> (expenses: [Expense], region2: [RegionExpense]) {
        let newExpenses = expenses.map { e -> Expense in
            guard let id = map[e.name] else { return e }
            var copy = e
            copy.groupId = id
            return copy
        }
        let newRegion2 = region2.map { e -> RegionExpense in
            guard let id = map[e.name] else { return e }
            var copy = e
            copy.groupId = id
            return copy
        }
        return (newExpenses, newRegion2)
    }

    /// Moves every expense of `groupId` to `other` (group deleted). Pure.
    public static func rehome(
        _ expenses: [Expense],
        _ region2: [RegionExpense],
        groupId: String
    ) -> (expenses: [Expense], region2: [RegionExpense]) {
        let newExpenses = expenses.map { e -> Expense in
            guard e.groupId == groupId else { return e }
            var copy = e
            copy.groupId = otherGroupId
            return copy
        }
        let newRegion2 = region2.map { e -> RegionExpense in
            guard e.groupId == groupId else { return e }
            var copy = e
            copy.groupId = otherGroupId
            return copy
        }
        return (newExpenses, newRegion2)
    }

    /// Number of distinct expense names currently in each group (names without an id count under `other`).
    public static func countByGroup(_ expenses: [Expense], _ region2: [RegionExpense], groups: [ExpenseGroup]) -> [String: Int] {
        let nameToGroup = buildNameToGroup(expenses, region2, groups: groups)
        var counts: [String: Int] = [:]
        for group in groups { counts[group.id] = 0 }
        for name in ExpenseMonths.orderedNames(expenses, region2) {
            let id = nameToGroup[name] ?? otherGroupId
            counts[id, default: 0] += 1
        }
        return counts
    }

    /// Removes `groupId` from every expense (both regions) whose name is in `names`. Pure.
    public static func clearAssignments(
        _ expenses: [Expense],
        _ region2: [RegionExpense],
        names: [String]
    ) -> (expenses: [Expense], region2: [RegionExpense]) {
        let set = Set(names)
        let newExpenses = expenses.map { e -> Expense in
            guard set.contains(e.name), e.groupId != nil else { return e }
            var copy = e
            copy.groupId = nil
            return copy
        }
        let newRegion2 = region2.map { e -> RegionExpense in
            guard set.contains(e.name), e.groupId != nil else { return e }
            var copy = e
            copy.groupId = nil
            return copy
        }
        return (newExpenses, newRegion2)
    }

    /// Inserts a new group just before `other` (the fallback stays last) and renumbers `order` 0...n. Pure.
    public static func insertGroup(_ groups: [ExpenseGroup], _ group: ExpenseGroup) -> [ExpenseGroup] {
        let sorted = groups.sorted { $0.order < $1.order }
        var next: [ExpenseGroup]
        if let at = sorted.firstIndex(where: { $0.id == otherGroupId }) {
            next = Array(sorted[0..<at]) + [group] + Array(sorted[at...])
        } else {
            next = sorted + [group]
        }
        for index in next.indices { next[index].order = index }
        return next
    }

    /// Moves a group one place up (-1) or down (+1) and renumbers `order`. Out of range keeps the order.
    public static func moveGroup(_ groups: [ExpenseGroup], id: String, delta: Int) -> [ExpenseGroup] {
        var sorted = groups.sorted { $0.order < $1.order }
        if let from = sorted.firstIndex(where: { $0.id == id }) {
            let to = from + delta
            if to >= 0 && to < sorted.count {
                let item = sorted.remove(at: from)
                sorted.insert(item, at: to)
            }
        }
        for index in sorted.indices { sorted[index].order = index }
        return sorted
    }

    // MARK: Status model

    /// Past month, or the current month after the due day. Future months are never overdue.
    public static func isPastDue(_ ctx: StatusContext, groupId: String) -> Bool {
        let diff = ExpenseMonths.monthIndex(ctx.month) - ExpenseMonths.monthIndex(ctx.today.yearMonth)
        if diff < 0 { return true }
        if diff > 0 { return false }
        return ctx.today.day > ctx.dueDay(groupId)
    }

    /// Over: actual above plan (a planned 0 with actual > 0 too). Overdue: nothing entered, something planned
    /// and the due date has passed. Not entered: nothing entered and not yet overdue (or planned 0). On track:
    /// entered and within plan.
    public static func itemStatus(_ row: MonthRow, groupId: String, ctx: StatusContext) -> ItemStatus {
        if let actual = row.actual {
            return actual > row.planned ? .over : .onTrack
        }
        return row.planned > 0 && isPastDue(ctx, groupId: groupId) ? .overdue : .notEntered
    }

    /// Worst child wins: overdue > over > notEntered > onTrack. `attention` = overdue + over.
    public static func groupStatus(_ children: [ItemStatus]) -> GroupStatus {
        let overdue = children.filter { $0 == .overdue }.count
        let over = children.filter { $0 == .over }.count
        let notEntered = children.filter { $0 == .notEntered }.count
        var state = ItemStatus.onTrack
        if overdue > 0 {
            state = .overdue
        } else if over > 0 {
            state = .over
        } else if notEntered > 0 {
            state = .notEntered
        }
        return GroupStatus(state: state, attention: overdue + over, total: children.count, over: over, overdue: overdue, notEntered: notEntered)
    }

    /// Buckets the (already region-filtered) rows by group, drops empty groups and sorts worst first.
    /// Rows without a mapping, or mapped to an unknown group, go to `other`.
    public static func groupExpenses(
        _ rows: [MonthRow],
        nameToGroup: [String: String],
        groups: [ExpenseGroup],
        ctx: StatusContext
    ) -> [GroupRow] {
        var known: [String: ExpenseGroup] = [:]
        for group in groups { known[group.id] = group }
        if known[otherGroupId] == nil { known[otherGroupId] = otherDefault() }

        var bucketOrder: [String] = []
        var buckets: [String: [MonthRow]] = [:]
        for row in rows {
            var id = otherGroupId
            if let mapped = nameToGroup[row.name], known[mapped] != nil { id = mapped }
            if buckets[id] == nil { bucketOrder.append(id) }
            buckets[id, default: []].append(row)
        }

        var out: [GroupRow] = []
        for id in bucketOrder {
            guard let group = known[id], let bucketRows = buckets[id] else { continue }
            var statuses: [String: ItemStatus] = [:]
            for row in bucketRows {
                statuses[row.name] = itemStatus(row, groupId: id, ctx: ctx)
            }
            let sorted = bucketRows.sorted { a, b in
                let ra = statuses[a.name]?.rank ?? 0
                let rb = statuses[b.name]?.rank ?? 0
                if ra != rb { return ra > rb }
                let oa = ExpenseMonths.overBy(a)
                let ob = ExpenseMonths.overBy(b)
                if oa != ob { return oa > ob }
                if a.planned != b.planned { return a.planned > b.planned }
                return Collation.less(a.name, b.name)
            }
            let s = ExpenseMonths.summarize(sorted)
            out.append(GroupRow(
                group: group,
                rows: sorted,
                statuses: statuses,
                planned: s.planned,
                actual: s.actual,
                hasActuals: s.hasActuals,
                diff: s.diff,
                status: groupStatus(sorted.map { statuses[$0.name] ?? .notEntered })
            ))
        }

        func overTotal(_ g: GroupRow) -> Double {
            g.rows.reduce(0) { $0 + ExpenseMonths.overBy($1) }
        }
        return out.sorted { a, b in
            if a.status.state.rank != b.status.state.rank { return a.status.state.rank > b.status.state.rank }
            if a.status.attention != b.status.attention { return a.status.attention > b.status.attention }
            let oa = overTotal(a)
            let ob = overTotal(b)
            if oa != ob { return oa > ob }
            if a.planned != b.planned { return a.planned > b.planned }
            if a.group.order != b.group.order { return a.group.order < b.group.order }
            return Collation.less(a.group.name, b.group.name)
        }
    }
}
