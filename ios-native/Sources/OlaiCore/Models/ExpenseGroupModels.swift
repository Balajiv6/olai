import Foundation

/// Parent category of expenses (`settings.expenseGroups`). `nameKey` is a localisation key used until the
/// user renames the group (a rename clears it and `name` wins). `color` is a design token name
/// ("a", "ok", "warn", "bad", "info", "neutral"), never a hex value; `icon` is one of
/// "home", "card", "bank", "heart", "shopping", "car", "medical", "book", "gift", "wallet".
public struct ExpenseGroup: Codable, Equatable, Hashable, Identifiable, Sendable {
    public var id: String
    public var name: String
    public var nameKey: String?
    public var color: String
    public var icon: String
    public var order: Int
    /// 1-28; items not entered after this day of the current month are Overdue.
    public var dueDay: Int?

    public init(id: String = "", name: String = "", nameKey: String? = nil, color: String = "neutral", icon: String = "wallet", order: Int = 0, dueDay: Int? = nil) {
        self.id = id
        self.name = name
        self.nameKey = nameKey
        self.color = color
        self.icon = icon
        self.order = order
        self.dueDay = dueDay
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        name = c.str("name")
        nameKey = c.strOpt("nameKey")
        color = c.str("color", "neutral")
        icon = c.str("icon", "wallet")
        order = c.int("order")
        dueDay = c.intOpt("dueDay")
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(name, "name")
        try c.putIfPresent(nameKey, "nameKey")
        try c.put(color, "color")
        try c.put(icon, "icon")
        try c.put(order, "order")
        try c.putIfPresent(dueDay, "dueDay")
    }
}
