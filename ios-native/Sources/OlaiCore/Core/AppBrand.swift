import Foundation

/// Port of client/src/utils/appBrand.ts. The brand is display-only: nothing may use it as a key.
public enum AppBrand {
    /// Brand name shown across the app. Keep untranslated in every locale.
    public static let appName = "Olai"

    /// Earlier default brand names (lowercased). A stored `settings.appName` equal to one of these shows the
    /// current brand.
    static let legacyNames: [String] = ["pocketpilot", "pocket pilot", "balaji family finance", "myday hub", "mydayhub"]

    /// The name to display: the user's custom name, or the current brand when empty or an old default.
    public static func displayName(_ stored: String?) -> String {
        let name = (stored ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        if name.isEmpty || legacyNames.contains(name.lowercased()) {
            return appName
        }
        return name
    }

    /// Convenience for `displayName(settings.appName)`.
    public static func displayName(settings: AppSettings) -> String {
        displayName(settings.appName)
    }
}
