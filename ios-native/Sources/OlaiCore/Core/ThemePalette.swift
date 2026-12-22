import Foundation

/// Appearance mode. Dark is the default (same as the web app).
public enum ThemeMode: String, CaseIterable, Sendable {
    case dark
    case light
    case system

    public static let `default`: ThemeMode = .dark

    /// Unknown or missing stored values fall back to dark.
    public static func resolve(_ raw: String?) -> ThemeMode {
        raw.flatMap { ThemeMode(rawValue: $0) } ?? .default
    }
}

/// One accent pair. Mirrors `PALETTES` in client/src/context/ThemeContext.tsx.
public struct ThemePalette: Equatable, Sendable, Identifiable {
    public let id: String
    public let name: String
    /// Primary accent, 0xRRGGBB.
    public let accent: UInt32
    /// Secondary accent (gradient end), 0xRRGGBB.
    public let accent2: UInt32
    /// Text/icon colour used on top of the accent: white or the dark slate, whichever has the better contrast.
    public let onAccent: UInt32

    public init(id: String, name: String, accent: UInt32, accent2: UInt32, onAccent: UInt32) {
        self.id = id
        self.name = name
        self.accent = accent
        self.accent2 = accent2
        self.onAccent = onAccent
    }

    /// Whichever of white or dark slate has the higher contrast on the accent. The native app uses this for
    /// text on accent fills, so it stays readable even where `onAccent` (kept identical to the web table)
    /// would be weak, for example white on Ember.
    public var readableOnAccent: UInt32 {
        let white = ColorContrast.ratio(ThemePalette.onLight, accent)
        let dark = ColorContrast.ratio(ThemePalette.onDark, accent)
        return white >= dark ? ThemePalette.onLight : ThemePalette.onDark
    }

    public static let onLight: UInt32 = 0xFFFFFF
    public static let onDark: UInt32 = 0x0B1220

    public static let all: [ThemePalette] = [
        ThemePalette(id: "ember", name: "Ember", accent: 0xFB923C, accent2: 0xF43F5E, onAccent: onLight),
        ThemePalette(id: "sky", name: "Sky", accent: 0x38BDF8, accent2: 0x818CF8, onAccent: onDark),
        ThemePalette(id: "teal", name: "Teal", accent: 0x2DD4BF, accent2: 0x38BDF8, onAccent: onDark),
        ThemePalette(id: "violet", name: "Violet", accent: 0xA78BFA, accent2: 0xF472B6, onAccent: onLight),
        ThemePalette(id: "mint", name: "Mint", accent: 0x34D399, accent2: 0x22D3EE, onAccent: onDark),
        ThemePalette(id: "gold", name: "Gold", accent: 0xFBBF24, accent2: 0xF97316, onAccent: onDark),
        ThemePalette(id: "rose", name: "Rose", accent: 0xFB7185, accent2: 0xA78BFA, onAccent: onLight),
        ThemePalette(id: "steel", name: "Steel", accent: 0x94A3B8, accent2: 0x64748B, onAccent: onDark),
    ]

    /// The web default is the first palette.
    public static let defaultPalette: ThemePalette = all[0]

    /// Unknown or missing ids fall back to the default palette.
    public static func resolve(id: String?) -> ThemePalette {
        guard let id, let match = all.first(where: { $0.id == id }) else { return defaultPalette }
        return match
    }
}

/// Water colours shared by every vessel (web: `--pp-water-1`, `--pp-water-2`).
public enum WaterColors {
    public static let light: UInt32 = 0x38BDF8
    public static let deep: UInt32 = 0x0284C7
}

/// Relative luminance and contrast helpers (WCAG 2.x), used to verify palette text contrast in tests.
public enum ColorContrast {
    public static func luminance(_ hex: UInt32) -> Double {
        func channel(_ value: UInt32) -> Double {
            let c = Double(value) / 255
            return c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        let r = channel((hex >> 16) & 0xFF)
        let g = channel((hex >> 8) & 0xFF)
        let b = channel(hex & 0xFF)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    public static func ratio(_ a: UInt32, _ b: UInt32) -> Double {
        let la = luminance(a)
        let lb = luminance(b)
        return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
    }
}
