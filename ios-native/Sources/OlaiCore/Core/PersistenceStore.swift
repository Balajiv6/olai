import Foundation

/// Stores the AppData document as one JSON file (in Application Support by default).
/// Writes are atomic, so a crash mid-write can never leave a half-written file.
public struct PersistenceStore: Sendable {
    public let fileURL: URL

    public init(fileURL: URL) {
        self.fileURL = fileURL
    }

    /// Uses Application Support/Olai/appdata.json.
    public init() throws {
        self.fileURL = try PersistenceStore.defaultFileURL()
    }

    public static func defaultFileURL() throws -> URL {
        let base = try FileManager.default.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )
        return base
            .appendingPathComponent("Olai", isDirectory: true)
            .appendingPathComponent("appdata.json", isDirectory: false)
    }

    public var exists: Bool {
        FileManager.default.fileExists(atPath: fileURL.path)
    }

    /// Returns nil when nothing has been saved yet. Throws when the file exists but is unreadable.
    public func load() throws -> AppData? {
        guard exists else { return nil }
        let data = try Data(contentsOf: fileURL)
        return try JSONDecoder().decode(AppData.self, from: data)
    }

    public func save(_ appData: AppData) throws {
        let directory = fileURL.deletingLastPathComponent()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)

        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        let data = try encoder.encode(appData)

        var options: Data.WritingOptions = [.atomic]
        #if os(iOS)
        options.insert(.completeFileProtection)
        #endif
        try data.write(to: fileURL, options: options)
    }

    public func delete() throws {
        guard exists else { return }
        try FileManager.default.removeItem(at: fileURL)
    }

    /// Moves an unreadable data file aside (instead of overwriting it) and returns its new location.
    @discardableResult
    public func quarantineCorruptFile() throws -> URL? {
        guard exists else { return nil }
        let stamp = Int(Date().timeIntervalSince1970)
        let target = fileURL
            .deletingLastPathComponent()
            .appendingPathComponent("appdata.corrupt-\(stamp).json", isDirectory: false)
        try FileManager.default.moveItem(at: fileURL, to: target)
        return target
    }
}
