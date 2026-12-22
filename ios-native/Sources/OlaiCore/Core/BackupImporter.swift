import Foundation

public enum BackupImportError: Error, Equatable, LocalizedError {
    /// The file is empty or contains only whitespace.
    case emptyFile
    /// The file is not valid JSON.
    case invalidJSON(String)
    /// The JSON is valid but is not an object (for example a top-level array).
    case notAnObject
    /// The JSON object has none of the keys an Olai backup contains.
    case noRecognizedData
    /// The JSON could not be turned into an AppData document.
    case decodingFailed(String)

    public var errorDescription: String? {
        switch self {
        case .emptyFile:
            return "The selected file is empty."
        case .invalidJSON(let detail):
            return "The selected file is not valid JSON. \(detail)"
        case .notAnObject:
            return "The selected file does not look like an Olai backup (expected a JSON object)."
        case .noRecognizedData:
            return "The selected file does not contain any Olai data."
        case .decodingFailed(let detail):
            return "The backup could not be read. \(detail)"
        }
    }
}

public struct BackupImportResult: Equatable, Sendable {
    public var appData: AppData
    /// Non-fatal observations, for example "no base currency in the backup".
    public var warnings: [String]
}

public enum BackupImporter {
    /// A backup must contain at least one of these top-level keys.
    static let recognizedKeys: Set<String> = [
        "income", "expenses", "settings", "actualExpenses", "savingsGoals",
        "homeLoan", "emiSchedule", "budgetLimits", "indiaExpenses", "expensePeriods",
    ]

    /// Decodes the JSON backup produced by the web/Capacitor app (Profile > Export My Data).
    /// Decoding is tolerant: missing or malformed fields fall back to defaults.
    public static func importBackup(from data: Data) throws -> BackupImportResult {
        let isBlank = String(data: data, encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ?? data.isEmpty
        if data.isEmpty || isBlank { throw BackupImportError.emptyFile }

        let object: Any
        do {
            object = try JSONSerialization.jsonObject(with: data, options: [])
        } catch {
            throw BackupImportError.invalidJSON(error.localizedDescription)
        }

        guard let dictionary = object as? [String: Any] else {
            throw BackupImportError.notAnObject
        }
        guard !recognizedKeys.isDisjoint(with: dictionary.keys) else {
            throw BackupImportError.noRecognizedData
        }

        let appData: AppData
        do {
            appData = try JSONDecoder().decode(AppData.self, from: data)
        } catch {
            throw BackupImportError.decodingFailed(error.localizedDescription)
        }

        return BackupImportResult(appData: appData, warnings: warnings(for: dictionary, decoded: appData))
    }

    private static func warnings(for raw: [String: Any], decoded: AppData) -> [String] {
        var result: [String] = []

        if raw["settings"] == nil {
            result.append("The backup has no settings; defaults were used. Check currency and regions in Settings.")
        } else if decoded.settings.baseCurrencyCode?.isEmpty ?? true {
            result.append("The backup has no base currency; the device currency is used. Check Settings.")
        }

        if let expenses = raw["expenses"] as? [[String: Any]],
           expenses.contains(where: { $0["amountPeriod1"] != nil || $0["amountPeriod2"] != nil }) {
            result.append("Expenses used the legacy two-period format and were converted.")
        }

        if let incomes = raw["income"] as? [[String: Any]],
           incomes.contains(where: { $0["benefits"] == nil && $0["foodCard"] != nil }) {
            result.append("Income used the legacy food card field; it is counted until you add benefits.")
        }

        return result
    }
}

public enum BackupExporter {
    /// Pretty, key-sorted JSON so backups diff cleanly.
    public static func encode(_ appData: AppData) throws -> Data {
        try encode(appData, excludingSensitive: false)
    }

    /// Top-level sections holding stored credentials, bank details and ID documents.
    public static let sensitiveSectionKeys: Set<String> = ["credentials", "personalInfo"]

    /// With `excludingSensitive` the credential and personal-info sections are left out of the file.
    public static func encode(_ appData: AppData, excludingSensitive: Bool) throws -> Data {
        var appData = appData
        if excludingSensitive {
            for key in sensitiveSectionKeys { appData.extras.removeValue(forKey: key) }
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(appData)
    }

    /// "olai-backup-2026-12-19.json" for the given moment (local calendar day).
    public static func suggestedFileName(now: Date = Date(), calendar: Calendar = .current) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: now)
        return String(
            format: "olai-backup-%04ld-%02ld-%02ld.json",
            parts.year ?? 0, parts.month ?? 0, parts.day ?? 0
        )
    }
}
