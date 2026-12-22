import Foundation

/// Priority values stored in `TodoItem.priority`.
public enum TodoPriority: String, CaseIterable, Sendable {
    case high
    case medium
    case low

    /// high 0, medium 1, low 2 (sort rank).
    public var rank: Int {
        switch self {
        case .high: return 0
        case .medium: return 1
        case .low: return 2
        }
    }
}

/// Status values stored in `TodoItem.status` (the raw values are the web app's strings).
public enum TodoStatus: String, CaseIterable, Sendable {
    case done = "done"
    case yetToStart = "yet to start"
    case inProgress = "in progress"
    case blocked = "blocked"
}

/// A task or appointment (`todos` in the backup). Mirrors `TodoItem` in client/src/types/index.ts.
public struct TodoItem: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var name: String
    /// "high" | "medium" | "low" (see `priorityValue`).
    public var priority: String
    /// "done" | "yet to start" | "in progress" | "blocked" (see `statusValue`).
    public var status: String
    public var category: String?
    public var location: String?
    public var isAppointment: Bool
    /// ISO date (YYYY-MM-DD, a longer ISO timestamp is also accepted on read).
    public var appointmentDate: String?
    /// HH:mm
    public var appointmentTime: String?
    public var appointmentLocation: String?
    public var alertDayBefore: Bool?
    public var alert30MinsBefore: Bool?
    public var alert15MinsBefore: Bool?
    public var notificationIds: [String]?
    /// Tasks only: YYYY-MM-DD.
    public var dueDate: String?
    /// Tasks only: HH:mm.
    public var dueTime: String?
    /// ISO datetime stamped when the item enters Completed; cleared when it leaves.
    public var completedAt: String?
    /// ISO datetime; presence on a done item = archived (hidden from the board).
    public var archivedAt: String?
    /// Unknown keys, carried through untouched.
    public var extras: [String: JSONValue]

    public init(
        id: String = "",
        name: String = "",
        priority: String = "medium",
        status: String = "yet to start",
        category: String? = nil,
        location: String? = nil,
        isAppointment: Bool = false,
        appointmentDate: String? = nil,
        appointmentTime: String? = nil,
        appointmentLocation: String? = nil,
        alertDayBefore: Bool? = nil,
        alert30MinsBefore: Bool? = nil,
        alert15MinsBefore: Bool? = nil,
        notificationIds: [String]? = nil,
        dueDate: String? = nil,
        dueTime: String? = nil,
        completedAt: String? = nil,
        archivedAt: String? = nil,
        extras: [String: JSONValue] = [:]
    ) {
        self.id = id
        self.name = name
        self.priority = priority
        self.status = status
        self.category = category
        self.location = location
        self.isAppointment = isAppointment
        self.appointmentDate = appointmentDate
        self.appointmentTime = appointmentTime
        self.appointmentLocation = appointmentLocation
        self.alertDayBefore = alertDayBefore
        self.alert30MinsBefore = alert30MinsBefore
        self.alert15MinsBefore = alert15MinsBefore
        self.notificationIds = notificationIds
        self.dueDate = dueDate
        self.dueTime = dueTime
        self.completedAt = completedAt
        self.archivedAt = archivedAt
        self.extras = extras
    }

    static let knownKeys: Set<String> = [
        "id", "name", "priority", "status", "category", "location", "isAppointment", "appointmentDate",
        "appointmentTime", "appointmentLocation", "alertDayBefore", "alert30MinsBefore", "alert15MinsBefore",
        "notificationIds", "dueDate", "dueTime", "completedAt", "archivedAt",
    ]

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: DynamicKey.self)
        id = c.str("id")
        name = c.str("name")
        priority = c.str("priority", "medium")
        status = c.str("status", "yet to start")
        category = c.strOpt("category")
        location = c.strOpt("location")
        isAppointment = c.bool("isAppointment")
        appointmentDate = c.strOpt("appointmentDate")
        appointmentTime = c.strOpt("appointmentTime")
        appointmentLocation = c.strOpt("appointmentLocation")
        alertDayBefore = c.boolOpt("alertDayBefore")
        alert30MinsBefore = c.boolOpt("alert30MinsBefore")
        alert15MinsBefore = c.boolOpt("alert15MinsBefore")
        notificationIds = c.listOpt("notificationIds")
        dueDate = c.strOpt("dueDate")
        dueTime = c.strOpt("dueTime")
        completedAt = c.strOpt("completedAt")
        archivedAt = c.strOpt("archivedAt")
        extras = ExtrasCodec.read(c, known: TodoItem.knownKeys)
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: DynamicKey.self)
        try c.put(id, "id")
        try c.put(name, "name")
        try c.put(priority, "priority")
        try c.put(status, "status")
        try c.putIfPresent(category, "category")
        try c.putIfPresent(location, "location")
        try c.put(isAppointment, "isAppointment")
        try c.putIfPresent(appointmentDate, "appointmentDate")
        try c.putIfPresent(appointmentTime, "appointmentTime")
        try c.putIfPresent(appointmentLocation, "appointmentLocation")
        try c.putIfPresent(alertDayBefore, "alertDayBefore")
        try c.putIfPresent(alert30MinsBefore, "alert30MinsBefore")
        try c.putIfPresent(alert15MinsBefore, "alert15MinsBefore")
        try c.putIfPresent(notificationIds, "notificationIds")
        try c.putIfPresent(dueDate, "dueDate")
        try c.putIfPresent(dueTime, "dueTime")
        try c.putIfPresent(completedAt, "completedAt")
        try c.putIfPresent(archivedAt, "archivedAt")
        try ExtrasCodec.write(extras, known: TodoItem.knownKeys, to: &c)
    }

    /// The stored status as an enum; an unknown string reads as "yet to start" (like the web lane fold).
    public var statusValue: TodoStatus {
        TodoStatus(rawValue: status) ?? .yetToStart
    }

    public var priorityValue: TodoPriority {
        TodoPriority(rawValue: priority) ?? .medium
    }
}
