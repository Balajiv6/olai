import SwiftUI
import UIKit
import Observation
import OlaiCore

// Tokens from docs/design-system.md and docs/design-spec-v5.md: slate surfaces, one of eight accent palettes.

extension Color {
    /// A colour that adapts to light and dark mode without an asset catalog.
    init(light: Color, dark: Color) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(dark) : UIColor(light)
        })
    }

    /// 0xRRGGBB
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}

/// The user's appearance choices (mode and palette), persisted in UserDefaults.
/// Dark is the default. The active palette is mirrored into `Theme.palette` so the static tokens can read it.
@MainActor
@Observable
final class ThemeSettings {
    static let modeKey = "olai.themeMode"
    static let paletteKey = "olai.themePalette"

    var mode: ThemeMode {
        didSet { defaults.set(mode.rawValue, forKey: Self.modeKey) }
    }

    var paletteID: String {
        didSet {
            defaults.set(paletteID, forKey: Self.paletteKey)
            Theme.palette = palette
        }
    }

    @ObservationIgnored private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        self.mode = ThemeMode.resolve(defaults.string(forKey: Self.modeKey))
        let resolved = ThemePalette.resolve(id: defaults.string(forKey: Self.paletteKey))
        self.paletteID = resolved.id
        Theme.palette = resolved
    }

    var palette: ThemePalette { ThemePalette.resolve(id: paletteID) }

    /// nil means "follow the system".
    var colorScheme: ColorScheme? {
        switch mode {
        case .dark: return .dark
        case .light: return .light
        case .system: return nil
        }
    }
}

/// Observable holder for the active palette so `Theme` tokens participate in SwiftUI's dependency tracking.
@Observable
final class ThemePaletteState {
    static let shared = ThemePaletteState()
    var palette: ThemePalette = ThemePalette.defaultPalette
}

enum Theme {
    /// Set by `ThemeSettings`. Backed by an observable box, so any view body that reads an accent token
    /// is re-evaluated in place when the palette changes (no tree rebuild, sheets stay open).
    static var palette: ThemePalette {
        get { ThemePaletteState.shared.palette }
        set { ThemePaletteState.shared.palette = newValue }
    }

    // Accent (names kept from the first version so existing screens follow the palette)
    static var brand: Color { Color(hex: palette.accent) }
    static var brandDeep: Color { Color(hex: palette.accent2) }
    static var brandGradient: LinearGradient {
        LinearGradient(colors: [brand, brandDeep], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
    /// Text and icons placed on an accent fill (AA contrast for every palette).
    static var onAccent: Color { Color(hex: palette.readableOnAccent) }
    /// Accent used as text colour on a card: the accent itself in dark mode, a darker shade in light mode.
    static var accentText: Color {
        Color(light: Color(hex: palette.accent2).blended(with: .black, by: 0.35), dark: Color(hex: palette.accent))
    }

    // Status
    static let success = Color(hex: 0x10B981)
    static let warning = Color(hex: 0xF59E0B)
    static let danger = Color(hex: 0xEF4444)

    // Water (same in both themes)
    static let water1 = Color(hex: WaterColors.light)
    static let water2 = Color(hex: WaterColors.deep)

    // Surfaces: slate
    static let background = Color(light: Color(hex: 0xEEF2F7), dark: Color(hex: 0x0B1220))
    static let card = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0x111A2E))
    static let sheet = Color(light: Color(hex: 0xFFFFFF), dark: Color(hex: 0x16213A))

    // Text
    static let textPrimary = Color(light: Color(hex: 0x0F172A), dark: Color(hex: 0xE8EEF9))
    static let textSecondary = Color(light: Color(hex: 0x475569), dark: Color(hex: 0xA6B4CC))
    static let textMuted = Color(light: Color(hex: 0x5B6B86), dark: Color(hex: 0x8B9AB5))

    // Lines and glass
    static let line = Color(light: Color(hex: 0x0F172A, opacity: 0.12), dark: Color(hex: 0x94A3B8, opacity: 0.22))
    static let glassBorder = line

    static func color(for tone: BudgetTone) -> Color {
        switch tone {
        case .normal: return success
        case .warning: return warning
        case .danger: return danger
        }
    }
}

private extension Color {
    /// Blend towards another colour (named differently from iOS 18's `Color.mix` to avoid any ambiguity).
    func blended(with other: Color, by fraction: Double) -> Color {
        let a = UIColor(self)
        let b = UIColor(other)
        var ar: CGFloat = 0, ag: CGFloat = 0, ab: CGFloat = 0, aa: CGFloat = 0
        var br: CGFloat = 0, bg: CGFloat = 0, bb: CGFloat = 0, ba: CGFloat = 0
        a.getRed(&ar, green: &ag, blue: &ab, alpha: &aa)
        b.getRed(&br, green: &bg, blue: &bb, alpha: &ba)
        let t = CGFloat(min(1, max(0, fraction)))
        return Color(
            .sRGB,
            red: Double(ar + (br - ar) * t),
            green: Double(ag + (bg - ag) * t),
            blue: Double(ab + (bb - ab) * t),
            opacity: Double(aa)
        )
    }
}

/// 4pt based spacing scale.
enum Spacing {
    static let xs: CGFloat = 4
    static let sm: CGFloat = 8
    static let md: CGFloat = 12
    static let lg: CGFloat = 16
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 32
}

enum Radius {
    static let sm: CGFloat = 8
    static let md: CGFloat = 12
    static let lg: CGFloat = 16
    static let xl: CGFloat = 20
    /// Glass cards: 22pt per the design spec.
    static let card: CGFloat = 22
    static let hero: CGFloat = 28
}

/// Type scale built on text styles so everything follows Dynamic Type.
enum Typo {
    static let heroValue = Font.system(.largeTitle, design: .rounded).weight(.bold)
    static let title = Font.system(.title2, design: .rounded).weight(.semibold)
    static let headline = Font.system(.headline, design: .rounded)
    static let body = Font.system(.body)
    static let caption = Font.system(.caption)
    static let statValue = Font.system(.title3, design: .rounded).weight(.bold)
}
