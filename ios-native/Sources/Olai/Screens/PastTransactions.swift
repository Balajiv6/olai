import Foundation
import OlaiCore

/// One payment made to build or buy the property (`constructionTransactions` in the backup).
struct PastTransaction: Equatable, Identifiable {
    let id: Int
    let type: String
    let amount: Double
    let date: String
    let status: String

    var isoDay: String? { LocalDate(isoString: date)?.isoString }
}

enum PastTxMode: String, CaseIterable, Identifiable {
    case year
    case type

    var id: String { rawValue }
}

struct PastTxGroup: Equatable, Identifiable {
    let key: String
    let label: String
    let count: Int
    let total: Double
    let items: [PastTransaction]

    var id: String { key }
}

/// Parsing and grouping of the read-only "Past transactions" list (the Swift twin of web `groupPastTransactions`).
enum PastTransactions {
    static func parse(_ raw: JSONValue?) -> [PastTransaction] {
        guard let raw = raw, case .array(let items) = raw else { return [] }
        var out: [PastTransaction] = []
        for (index, item) in items.enumerated() {
            guard case .object(let object) = item else { continue }
            out.append(PastTransaction(
                id: index,
                type: text(object["type"]),
                amount: number(object["amount"]),
                date: text(object["date"]),
                status: text(object["status"])
            ))
        }
        return out
    }

    static func total(_ transactions: [PastTransaction]) -> Double {
        transactions.reduce(0) { $0 + $1.amount }
    }

    /// By year: newest year first, undated last. By type: biggest subtotal first.
    static func group(_ transactions: [PastTransaction], mode: PastTxMode, noDateLabel: String, noTypeLabel: String) -> [PastTxGroup] {
        var order: [String] = []
        var buckets: [String: [PastTransaction]] = [:]
        var labels: [String: String] = [:]

        for tx in transactions {
            let key: String
            let label: String
            switch mode {
            case .year:
                if let day = tx.isoDay {
                    key = String(day.prefix(4))
                    label = key
                } else {
                    key = "none"
                    label = noDateLabel
                }
            case .type:
                let trimmed = tx.type.trimmingCharacters(in: .whitespacesAndNewlines)
                key = trimmed.isEmpty ? "none" : trimmed
                label = trimmed.isEmpty ? noTypeLabel : trimmed
            }
            if buckets[key] == nil {
                order.append(key)
                labels[key] = label
            }
            buckets[key, default: []].append(tx)
        }

        var groups: [PastTxGroup] = order.map { key in
            let items = (buckets[key] ?? []).sorted { a, b in
                let da = a.isoDay ?? ""
                let db = b.isoDay ?? ""
                if da != db { return da > db }
                return a.id < b.id
            }
            return PastTxGroup(
                key: key,
                label: labels[key] ?? key,
                count: items.count,
                total: total(items),
                items: items
            )
        }

        switch mode {
        case .year:
            groups.sort { a, b in
                if a.key == "none" { return false }
                if b.key == "none" { return true }
                return a.key > b.key
            }
        case .type:
            groups.sort { a, b in
                if a.total != b.total { return a.total > b.total }
                return a.label < b.label
            }
        }
        return groups
    }

    private static func text(_ value: JSONValue?) -> String {
        guard let value = value else { return "" }
        switch value {
        case .string(let s): return s
        case .number(let n): return String(n)
        default: return ""
        }
    }

    private static func number(_ value: JSONValue?) -> Double {
        guard let value = value else { return 0 }
        switch value {
        case .number(let n): return n
        case .string(let s): return Double(s.trimmingCharacters(in: .whitespaces)) ?? 0
        default: return 0
        }
    }
}
