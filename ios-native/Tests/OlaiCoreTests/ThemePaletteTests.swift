import XCTest
@testable import OlaiCore

final class ThemePaletteTests: XCTestCase {
    /// Same table as `PALETTES` in client/src/context/ThemeContext.tsx.
    func testPaletteTableMatchesWeb() {
        let expected: [(String, UInt32, UInt32, UInt32)] = [
            ("ember", 0xFB923C, 0xF43F5E, 0xFFFFFF),
            ("sky", 0x38BDF8, 0x818CF8, 0x0B1220),
            ("teal", 0x2DD4BF, 0x38BDF8, 0x0B1220),
            ("violet", 0xA78BFA, 0xF472B6, 0xFFFFFF),
            ("mint", 0x34D399, 0x22D3EE, 0x0B1220),
            ("gold", 0xFBBF24, 0xF97316, 0x0B1220),
            ("rose", 0xFB7185, 0xA78BFA, 0xFFFFFF),
            ("steel", 0x94A3B8, 0x64748B, 0x0B1220),
        ]
        XCTAssertEqual(ThemePalette.all.count, 8)
        for (index, row) in expected.enumerated() {
            let palette = ThemePalette.all[index]
            XCTAssertEqual(palette.id, row.0)
            XCTAssertEqual(palette.accent, row.1, row.0)
            XCTAssertEqual(palette.accent2, row.2, row.0)
            XCTAssertEqual(palette.onAccent, row.3, row.0)
        }
    }

    func testIdsAreUniqueAndNamed() {
        XCTAssertEqual(Set(ThemePalette.all.map { $0.id }).count, ThemePalette.all.count)
        XCTAssertTrue(ThemePalette.all.allSatisfy { !$0.name.isEmpty })
    }

    func testResolveFallsBackToDefault() {
        XCTAssertEqual(ThemePalette.resolve(id: "mint").id, "mint")
        XCTAssertEqual(ThemePalette.resolve(id: "nope"), ThemePalette.defaultPalette)
        XCTAssertEqual(ThemePalette.resolve(id: nil), ThemePalette.defaultPalette)
    }

    func testModeDefaultsToDark() {
        XCTAssertEqual(ThemeMode.default, .dark)
        XCTAssertEqual(ThemeMode.resolve(nil), .dark)
        XCTAssertEqual(ThemeMode.resolve("garbage"), .dark)
        XCTAssertEqual(ThemeMode.resolve("light"), .light)
        XCTAssertEqual(ThemeMode.resolve("system"), .system)
        XCTAssertEqual(ThemeMode.allCases.count, 3)
    }

    func testContrastMath() {
        XCTAssertEqual(ColorContrast.ratio(0x000000, 0xFFFFFF), 21, accuracy: 0.01)
        XCTAssertEqual(ColorContrast.ratio(0xFFFFFF, 0xFFFFFF), 1, accuracy: 1e-9)
    }

    /// Text on an accent fill must reach WCAG AA (4.5:1) for every palette.
    func testReadableOnAccentMeetsAA() {
        for palette in ThemePalette.all {
            let ratio = ColorContrast.ratio(palette.readableOnAccent, palette.accent)
            XCTAssertGreaterThanOrEqual(ratio, 4.5, palette.id)
        }
    }

    func testWaterColours() {
        XCTAssertEqual(WaterColors.light, 0x38BDF8)
        XCTAssertEqual(WaterColors.deep, 0x0284C7)
    }
}
