import Foundation

/// A CodingKey for arbitrary string keys (used to preserve unknown top-level keys of a backup).
struct DynamicKey: CodingKey {
    var stringValue: String
    var intValue: Int?

    init(_ string: String) {
        self.stringValue = string
        self.intValue = nil
    }

    init?(stringValue: String) {
        self.stringValue = stringValue
        self.intValue = nil
    }

    init?(intValue: Int) {
        self.stringValue = String(intValue)
        self.intValue = intValue
    }
}

/// Decodes one array element without failing the whole array when the element is malformed.
private struct Failable<T: Decodable>: Decodable {
    let value: T?

    init(from decoder: Decoder) throws {
        value = try? T(from: decoder)
    }
}

/// Tolerant decoding helpers. Older backups omit fields, use `null`, or store numbers as
/// strings; none of that may ever make an import fail.
extension KeyedDecodingContainer {
    func lenient<T: Decodable>(_ key: Key, default fallback: @autoclosure () -> T) -> T {
        if let value = try? decodeIfPresent(T.self, forKey: key) {
            return value
        }
        return fallback()
    }

    func lenientOptional<T: Decodable>(_ key: Key) -> T? {
        if let value = try? decodeIfPresent(T.self, forKey: key) {
            return value
        }
        return nil
    }

    func lenientDoubleOptional(_ key: Key) -> Double? {
        if let value = try? decodeIfPresent(Double.self, forKey: key) {
            return value
        }
        if let text = try? decodeIfPresent(String.self, forKey: key),
           let value = Double(text.trimmingCharacters(in: .whitespaces)) {
            return value
        }
        return nil
    }

    func lenientDouble(_ key: Key, default fallback: Double = 0) -> Double {
        lenientDoubleOptional(key) ?? fallback
    }

    func lenientInt(_ key: Key, default fallback: Int = 0) -> Int {
        guard let value = lenientDoubleOptional(key), value.isFinite, abs(value) < 1e15 else {
            return fallback
        }
        return Int(value)
    }

    func lenientBool(_ key: Key, default fallback: Bool = false) -> Bool {
        if let value = try? decodeIfPresent(Bool.self, forKey: key) {
            return value
        }
        return fallback
    }

    func lenientArray<T: Decodable>(_ key: Key) -> [T] {
        guard let boxes = try? decodeIfPresent([Failable<T>].self, forKey: key) else {
            return []
        }
        return boxes.compactMap { $0.value }
    }
}
