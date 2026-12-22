import Foundation

/// Helpers for models that decode with `DynamicKey` so they can carry unknown keys (`extras`) through an
/// import followed by an export, exactly like `AppData` does at the top level.
enum ExtrasCodec {
    static func read(_ container: KeyedDecodingContainer<DynamicKey>, known: Set<String>) -> [String: JSONValue] {
        var carried: [String: JSONValue] = [:]
        for key in container.allKeys where !known.contains(key.stringValue) {
            if let value = try? container.decode(JSONValue.self, forKey: key) {
                carried[key.stringValue] = value
            }
        }
        return carried
    }

    static func write(
        _ extras: [String: JSONValue],
        known: Set<String>,
        to container: inout KeyedEncodingContainer<DynamicKey>
    ) throws {
        for (key, value) in extras where !known.contains(key) {
            try container.encode(value, forKey: DynamicKey(key))
        }
    }
}

extension KeyedDecodingContainer where Key == DynamicKey {
    func str(_ name: String, _ fallback: String = "") -> String {
        lenient(DynamicKey(name), default: fallback)
    }

    func strOpt(_ name: String) -> String? {
        lenientOptional(DynamicKey(name))
    }

    func dbl(_ name: String, _ fallback: Double = 0) -> Double {
        lenientDouble(DynamicKey(name), default: fallback)
    }

    func dblOpt(_ name: String) -> Double? {
        lenientDoubleOptional(DynamicKey(name))
    }

    func int(_ name: String, _ fallback: Int = 0) -> Int {
        lenientInt(DynamicKey(name), default: fallback)
    }

    func intOpt(_ name: String) -> Int? {
        guard let value = lenientDoubleOptional(DynamicKey(name)), value.isFinite, abs(value) < 1e15 else {
            return nil
        }
        return Int(value)
    }

    func bool(_ name: String, _ fallback: Bool = false) -> Bool {
        lenientBool(DynamicKey(name), default: fallback)
    }

    func boolOpt(_ name: String) -> Bool? {
        lenientOptional(DynamicKey(name))
    }

    func list<T: Decodable>(_ name: String) -> [T] {
        lenientArray(DynamicKey(name))
    }

    /// nil when the key is absent, null or not an array (so "absent" and "empty" stay distinguishable).
    func listOpt<T: Decodable>(_ name: String) -> [T]? {
        let key = DynamicKey(name)
        guard contains(key) else { return nil }
        if (try? decodeNil(forKey: key)) == true { return nil }
        guard (try? decode([JSONValue].self, forKey: key)) != nil else { return nil }
        let items: [T] = lenientArray(key)
        return items
    }

    func opt<T: Decodable>(_ name: String) -> T? {
        lenientOptional(DynamicKey(name))
    }
}

extension KeyedEncodingContainer where Key == DynamicKey {
    mutating func put<T: Encodable>(_ value: T, _ name: String) throws {
        try encode(value, forKey: DynamicKey(name))
    }

    mutating func putIfPresent<T: Encodable>(_ value: T?, _ name: String) throws {
        if let present = value {
            try encode(present, forKey: DynamicKey(name))
        }
    }
}
