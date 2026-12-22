import SwiftUI
import XCTest
import OlaiCore
@testable import Olai

final class PinHasherTests: XCTestCase {
    func testSameInputsGiveTheSameHash() {
        let salt = Data([1, 2, 3, 4, 5, 6, 7, 8])
        XCTAssertEqual(PinHasher.hash(pin: "4829", salt: salt), PinHasher.hash(pin: "4829", salt: salt))
    }

    func testDifferentPinsOrSaltsGiveDifferentHashes() {
        let saltA = Data([1, 2, 3, 4, 5, 6, 7, 8])
        let saltB = Data([8, 7, 6, 5, 4, 3, 2, 1])
        XCTAssertNotEqual(PinHasher.hash(pin: "4829", salt: saltA), PinHasher.hash(pin: "4830", salt: saltA))
        XCTAssertNotEqual(PinHasher.hash(pin: "4829", salt: saltA), PinHasher.hash(pin: "4829", salt: saltB))
    }

    func testHashIsA256BitDigest() {
        XCTAssertEqual(PinHasher.hash(pin: "4829", salt: PinHasher.makeSalt()).count, 32)
    }

    func testVerify() {
        let salt = PinHasher.makeSalt()
        let stored = PinHasher.hash(pin: "4829", salt: salt)
        XCTAssertTrue(PinHasher.verify(pin: "4829", salt: salt, expected: stored))
        XCTAssertFalse(PinHasher.verify(pin: "1234", salt: salt, expected: stored))
        XCTAssertFalse(PinHasher.verify(pin: "", salt: salt, expected: stored))
    }

    func testSaltsAreRandomAndTheRightLength() {
        let first = PinHasher.makeSalt()
        let second = PinHasher.makeSalt()
        XCTAssertEqual(first.count, PinHasher.saltLength)
        XCTAssertNotEqual(first, second)
    }

    func testNoPinIsHardcodedAsAccepted() {
        // There is no bypass: verification only succeeds against the stored hash for the right salt.
        let salt = PinHasher.makeSalt()
        let stored = PinHasher.hash(pin: "4829", salt: salt)
        for candidate in ["1234", "0000", "1111", "9999", "000000", "123456"] {
            XCTAssertFalse(PinHasher.verify(pin: candidate, salt: salt, expected: stored), candidate)
        }
    }
}

@MainActor
final class AppStoreTests: XCTestCase {
    private var directory: URL!

    override func setUp() async throws {
        directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("OlaiAppTests-\(UUID().uuidString)", isDirectory: true)
    }

    override func tearDown() async throws {
        try? FileManager.default.removeItem(at: directory)
    }

    private func makePersistence() -> PersistenceStore {
        PersistenceStore(fileURL: directory.appendingPathComponent("appdata.json"))
    }

    func testFreshStoreStartsEmptyOnTheGivenMonth() {
        let store = AppStore(persistence: makePersistence(), now: Date(timeIntervalSince1970: 1_800_000_000))
        XCTAssertTrue(store.data.income.isEmpty)
        XCTAssertEqual(store.selectedMonth, YearMonth(date: Date(timeIntervalSince1970: 1_800_000_000)))
        XCTAssertNil(store.errorMessage)
    }

    func testUpdatePersistsAndReloads() throws {
        let persistence = makePersistence()
        let store = AppStore(persistence: persistence)
        store.update { $0.income = [Income(name: "Main", salary: 2500)] }

        let reloaded = AppStore(persistence: persistence)
        XCTAssertEqual(reloaded.data.income.first?.salary, 2500)
        XCTAssertEqual(reloaded.data.totalIncome, 2500)
    }

    func testMonthSummaryUsesTheSelectedMonthKey() {
        let store = AppStore(persistence: nil)
        store.selectedMonth = YearMonth(year: 2026, month: 12)
        store.data.income = [Income(name: "Main", salary: 1000)]
        store.data.actualExpenses = [
            ActualExpense(name: "Rent", planned: 400, actual: 300, month: "December 2026"),
            ActualExpense(name: "Rent", planned: 999, actual: 999, month: "November 2026"),
        ]
        XCTAssertEqual(store.monthSummary.effectiveSpend, 300)

        store.moveMonth(by: -1)
        XCTAssertEqual(store.selectedActualMonth, "November 2026")
        XCTAssertEqual(store.monthSummary.effectiveSpend, 999)
    }

    func testImportReplacesDataAndReturnsWarnings() throws {
        let store = AppStore(persistence: makePersistence())
        store.data.income = [Income(name: "Old", salary: 1)]

        let backup = Data(#"{ "income": [ { "name": "New", "salary": 10, "foodCard": 5 } ] }"#.utf8)
        let warnings = try store.importBackup(data: backup)

        XCTAssertEqual(store.data.income.first?.name, "New")
        XCTAssertEqual(store.data.totalIncome, 15)
        XCTAssertFalse(warnings.isEmpty)
    }

    func testFailedImportKeepsExistingData() {
        let store = AppStore(persistence: makePersistence())
        store.data.income = [Income(name: "Keep", salary: 1)]
        XCTAssertThrowsError(try store.importBackup(data: Data("not json".utf8)))
        XCTAssertEqual(store.data.income.first?.name, "Keep")
    }

    func testExportThenImportRoundTrips() throws {
        let store = AppStore(persistence: nil)
        store.data.income = [Income(name: "Main", salary: 3000, benefits: [Benefit(type: "Food Card", amount: 200)])]
        store.data.settings.baseCurrencyCode = "USD"
        let exported = try store.exportBackupData()

        let other = AppStore(persistence: nil)
        try other.importBackup(data: exported)
        XCTAssertEqual(other.data.income, store.data.income)
        XCTAssertEqual(other.data.settings.baseCurrencyCode, "USD")
    }

    func testCorruptFileIsQuarantinedAndAFreshStoreStarts() throws {
        let persistence = makePersistence()
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try Data("{ broken".utf8).write(to: persistence.fileURL)

        let store = AppStore(persistence: persistence)
        XCTAssertNotNil(store.errorMessage)
        XCTAssertTrue(store.data.income.isEmpty)
        XCTAssertFalse(persistence.exists, "the unreadable file must be moved aside, not left in place")
    }

    func testResetErasesData() {
        let store = AppStore(persistence: makePersistence())
        store.update { $0.income = [Income(name: "Main", salary: 1)] }
        store.resetAllData()
        XCTAssertTrue(store.data.income.isEmpty)
    }
}

/// Persistence of the appearance choices (dark is the default).
@MainActor
final class ThemeSettingsTests: XCTestCase {
    private func freshDefaults() -> UserDefaults {
        let name = "olai.tests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name) ?? .standard
        defaults.removePersistentDomain(forName: name)
        return defaults
    }

    func testDefaultsToDarkAndFirstPalette() {
        let theme = ThemeSettings(defaults: freshDefaults())
        XCTAssertEqual(theme.mode, .dark)
        XCTAssertEqual(theme.paletteID, ThemePalette.defaultPalette.id)
        XCTAssertEqual(theme.colorScheme, .dark)
    }

    func testChoicesPersist() {
        let defaults = freshDefaults()
        let first = ThemeSettings(defaults: defaults)
        first.mode = .light
        first.paletteID = "mint"

        let second = ThemeSettings(defaults: defaults)
        XCTAssertEqual(second.mode, .light)
        XCTAssertEqual(second.paletteID, "mint")
        XCTAssertEqual(second.colorScheme, .light)
        XCTAssertEqual(Theme.palette.id, "mint")
    }

    func testSystemModeFollowsTheSystem() {
        let theme = ThemeSettings(defaults: freshDefaults())
        theme.mode = .system
        XCTAssertNil(theme.colorScheme)
    }

    func testUnknownStoredValuesFallBack() {
        let defaults = freshDefaults()
        defaults.set("neon", forKey: ThemeSettings.paletteKey)
        defaults.set("purple", forKey: ThemeSettings.modeKey)
        let theme = ThemeSettings(defaults: defaults)
        XCTAssertEqual(theme.mode, .dark)
        XCTAssertEqual(theme.paletteID, ThemePalette.defaultPalette.id)
    }
}
