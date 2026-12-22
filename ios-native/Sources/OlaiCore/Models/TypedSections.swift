import Foundation

/// Decodes one array element without failing the whole array.
private struct LooseElement<T: Decodable>: Decodable {
    let value: T?

    init(from decoder: Decoder) throws {
        value = try? T(from: decoder)
    }
}

/// Conversion between the lossless `JSONValue` sections kept in `AppData.extras` and typed models.
enum TypedSection {
    static func readArray<T: Decodable>(_ value: JSONValue?) -> [T] {
        guard let value = value, case .array = value else { return [] }
        guard let data = try? JSONEncoder().encode(value) else { return [] }
        guard let boxes = try? JSONDecoder().decode([LooseElement<T>].self, from: data) else { return [] }
        return boxes.compactMap { $0.value }
    }

    static func writeArray<T: Encodable>(_ items: [T]) -> JSONValue? {
        guard let data = try? JSONEncoder().encode(items) else { return nil }
        return try? JSONDecoder().decode(JSONValue.self, from: data)
    }

    static func readMap<T: Decodable>(_ value: JSONValue?) -> [String: T] {
        guard let value = value, case .object(let object) = value else { return [:] }
        var result: [String: T] = [:]
        for (key, entry) in object {
            guard let data = try? JSONEncoder().encode(entry) else { continue }
            if let decoded = try? JSONDecoder().decode(T.self, from: data) {
                result[key] = decoded
            }
        }
        return result
    }

    static func writeMap<T: Encodable>(_ items: [String: T]) -> JSONValue? {
        guard let data = try? JSONEncoder().encode(items) else { return nil }
        return try? JSONDecoder().decode(JSONValue.self, from: data)
    }
}

/// Typed views of the backup sections the native core models beyond the original finance data. They are
/// stored in `extras` (so unknown keys and other sections keep round-tripping losslessly) and decoded on
/// access, so a UI store should read them once, mutate a local copy and assign the result back.
extension AppData {
    /// Tasks and appointments (`todos`).
    public var todos: [TodoItem] {
        get { TypedSection.readArray(extras["todos"]) }
        set {
            if newValue.isEmpty && extras["todos"] == nil { return }
            extras["todos"] = TypedSection.writeArray(newValue)
        }
    }

    /// Per-day fitness log keyed `YYYY-MM-DD` (`fitnessLog`).
    public var fitnessLog: [String: FitnessDayLog] {
        get { TypedSection.readMap(extras["fitnessLog"]) }
        set {
            if newValue.isEmpty && extras["fitnessLog"] == nil { return }
            extras["fitnessLog"] = TypedSection.writeMap(newValue)
        }
    }

    /// Body measurements (`fitnessEntries`).
    public var fitnessEntries: [FitnessEntry] {
        get { TypedSection.readArray(extras["fitnessEntries"]) }
        set {
            if newValue.isEmpty && extras["fitnessEntries"] == nil { return }
            extras["fitnessEntries"] = TypedSection.writeArray(newValue)
        }
    }

    /// Workout plans (`workoutPlans`).
    public var workoutPlans: [WorkoutPlan] {
        get { TypedSection.readArray(extras["workoutPlans"]) }
        set {
            if newValue.isEmpty && extras["workoutPlans"] == nil { return }
            extras["workoutPlans"] = TypedSection.writeArray(newValue)
        }
    }

    /// Recorded walks (`walkSessions`).
    public var walkSessions: [WalkSession] {
        get { TypedSection.readArray(extras["walkSessions"]) }
        set {
            if newValue.isEmpty && extras["walkSessions"] == nil { return }
            extras["walkSessions"] = TypedSection.writeArray(newValue)
        }
    }
}
