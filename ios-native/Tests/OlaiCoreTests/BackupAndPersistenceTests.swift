import XCTest
import OlaiCore

final class BackupImporterTests: XCTestCase {
    private func importing(_ text: String) throws -> BackupImportResult {
        try BackupImporter.importBackup(from: Data(text.utf8))
    }

    private func assertThrows(_ text: String, _ expected: BackupImportError, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertThrowsError(try importing(text), file: file, line: line) { error in
            XCTAssertEqual(error as? BackupImportError, expected, file: file, line: line)
        }
    }

    func testEmptyDataIsRejected() {
        XCTAssertThrowsError(try BackupImporter.importBackup(from: Data())) { error in
            XCTAssertEqual(error as? BackupImportError, .emptyFile)
        }
    }

    func testWhitespaceOnlyIsRejected() {
        assertThrows("  \n\t ", .emptyFile)
    }

    func testInvalidJSONIsRejected() {
        XCTAssertThrowsError(try importing("{ not json")) { error in
            guard case .invalidJSON = error as? BackupImportError else {
                return XCTFail("Expected invalidJSON, got \(error)")
            }
        }
    }

    func testTopLevelArrayIsRejected() {
        assertThrows("[1, 2, 3]", .notAnObject)
    }

    func testObjectWithoutKnownKeysIsRejected() {
        assertThrows(#"{ "hello": "world" }"#, .noRecognizedData)
        assertThrows("{}", .noRecognizedData)
    }

    func testMinimalBackupImportsWithWarnings() throws {
        let result = try importing(#"{ "income": [] }"#)
        XCTAssertTrue(result.appData.income.isEmpty)
        XCTAssertFalse(result.warnings.isEmpty)
    }

    func testBackupWithBaseCurrencyHasNoCurrencyWarning() throws {
        let result = try importing(#"{ "settings": { "baseCurrencyCode": "USD", "secondaryCurrencyCode": "GBP", "eurToInrRate": 0.8 } }"#)
        XCTAssertEqual(result.appData.settings.baseCurrencyCode, "USD")
        XCTAssertEqual(result.appData.settings.eurToInrRate, 0.8)
        XCTAssertTrue(result.warnings.isEmpty)
    }

    func testBackupWithSettingsButNoBaseCurrencyWarns() throws {
        let result = try importing(#"{ "settings": { "displayCurrency": "X" } }"#)
        XCTAssertTrue(result.warnings.contains { $0.contains("base currency") })
    }

    func testErrorsHaveReadableDescriptions() {
        let all: [BackupImportError] = [.emptyFile, .invalidJSON("x"), .notAnObject, .noRecognizedData, .decodingFailed("y")]
        for error in all {
            XCTAssertFalse((error.errorDescription ?? "").isEmpty)
        }
    }

    func testSuggestedFileName() {
        let name = BackupExporter.suggestedFileName(now: utcDate(2026, 12, 9), calendar: utcCalendar())
        XCTAssertEqual(name, "olai-backup-2026-12-09.json")
    }
}

final class PersistenceStoreTests: XCTestCase {
    private var directory: URL!

    override func setUpWithError() throws {
        directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("OlaiTests-\(UUID().uuidString)", isDirectory: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: directory)
    }

    private func makeStore() -> PersistenceStore {
        PersistenceStore(fileURL: directory.appendingPathComponent("nested", isDirectory: true).appendingPathComponent("appdata.json"))
    }

    func testLoadReturnsNilWhenNothingWasSaved() throws {
        let store = makeStore()
        XCTAssertFalse(store.exists)
        XCTAssertNil(try store.load())
    }

    func testSaveCreatesDirectoriesAndRoundTrips() throws {
        let store = makeStore()
        var data = AppData.empty()
        data.income = [Income(name: "Main", salary: 1234)]
        data.extras = ["todos": .array([.string("keep me")])]
        data.recomputeDerived()

        try store.save(data)
        XCTAssertTrue(store.exists)
        XCTAssertEqual(try store.load(), data)
    }

    func testSaveOverwritesAtomically() throws {
        let store = makeStore()
        try store.save(AppData.empty())
        var changed = AppData.empty()
        changed.activePeriodId = "period2"
        try store.save(changed)
        XCTAssertEqual(try store.load()?.activePeriodId, "period2")
    }

    func testCorruptFileThrowsAndCanBeQuarantined() throws {
        let store = makeStore()
        try FileManager.default.createDirectory(at: store.fileURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data("{ broken".utf8).write(to: store.fileURL)

        XCTAssertThrowsError(try store.load())

        let moved = try XCTUnwrap(try store.quarantineCorruptFile())
        XCTAssertFalse(store.exists)
        XCTAssertTrue(FileManager.default.fileExists(atPath: moved.path))
        XCTAssertNil(try store.load())
    }

    func testQuarantineWithoutFileReturnsNil() throws {
        XCTAssertNil(try makeStore().quarantineCorruptFile())
    }

    func testDelete() throws {
        let store = makeStore()
        try store.delete() // nothing to delete is not an error
        try store.save(AppData.empty())
        try store.delete()
        XCTAssertFalse(store.exists)
    }

    func testDefaultLocationIsInApplicationSupport() throws {
        let url = try PersistenceStore.defaultFileURL()
        XCTAssertEqual(url.lastPathComponent, "appdata.json")
        XCTAssertEqual(url.deletingLastPathComponent().lastPathComponent, "Olai")
    }
}

final class BackupExportExclusionTests: XCTestCase {
    private func exportedKeys(excluding: Bool) throws -> Set<String> {
        let source = Data(#"{ "income": [], "credentials": [{"id":"1"}], "personalInfo": [{"id":"2"}], "todos": [] }"#.utf8)
        let imported = try BackupImporter.importBackup(from: source).appData
        let data = try BackupExporter.encode(imported, excludingSensitive: excluding)
        let object = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        return Set((object ?? [:]).keys)
    }

    func testDefaultExportKeepsEverything() throws {
        let keys = try exportedKeys(excluding: false)
        XCTAssertTrue(keys.contains("credentials"))
        XCTAssertTrue(keys.contains("personalInfo"))
    }

    func testExcludingSensitiveDropsCredentialsAndPersonalInfoOnly() throws {
        let keys = try exportedKeys(excluding: true)
        XCTAssertFalse(keys.contains("credentials"))
        XCTAssertFalse(keys.contains("personalInfo"))
        XCTAssertTrue(keys.contains("todos"))
        XCTAssertTrue(keys.contains("income"))
    }
}
