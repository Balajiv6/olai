import Foundation

/// Lookup helpers for strings that are built at run time (formatted sentences, keys stored in data).
/// Literal `Text("...")` keys resolve through the same Localizable.strings tables
/// (Resources/<lang>.lproj, languages en, fr, nl, hi). The key is the English text, so a missing
/// translation falls back to English.
enum L10n {
    static func tr(_ key: String) -> String {
        NSLocalizedString(key, comment: "")
    }

    /// Localised `format` with `%@` / `%d` placeholders filled by `args`.
    static func fmt(_ key: String, _ args: CVarArg...) -> String {
        // `%d` reads a 32-bit value, so pass Int as Int32.
        let mapped: [CVarArg] = args.map { arg -> CVarArg in
            if let number = arg as? Int { return Int32(clamping: number) }
            return arg
        }
        return String(format: NSLocalizedString(key, comment: ""), arguments: mapped)
    }
}
