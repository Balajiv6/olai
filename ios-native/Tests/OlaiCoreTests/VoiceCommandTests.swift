import XCTest
@testable import OlaiCore

final class VoiceCommandTests: XCTestCase {
    private func parseToday(_ text: String) -> LocalDateTime {
        // "YYYY-MM-DDTHH:mm:ss"
        let parts: [String] = text.split(whereSeparator: { $0 == "-" || $0 == "T" || $0 == ":" }).map { String($0) }
        let n: [Int] = parts.map { Int($0) ?? 0 }
        return LocalDateTime(year: n[0], month: n[1], day: n[2], hour: n.count > 3 ? n[3] : 0, minute: n.count > 4 ? n[4] : 0)
    }

    func testSharedFixtures() throws {
        let data = try Fixture.data("voiceCommand.fixtures")
        let raw = try JSONSerialization.jsonObject(with: data)
        guard let cases = raw as? [[String: Any]] else {
            XCTFail("fixtures must be an array")
            return
        }
        XCTAssertFalse(cases.isEmpty)
        for c in cases {
            let name: String = (c["name"] as? String) ?? "?"
            let text: String = (c["text"] as? String) ?? ""
            let today: String = (c["today"] as? String) ?? "2026-01-01T00:00:00"
            let expected: [String: Any] = (c["expected"] as? [String: Any]) ?? [:]
            var options = VoiceOptions()
            options.locale = c["locale"] as? String
            if let hint = c["hint"] as? String { options.hint = VoiceKind(rawValue: hint) }
            options.regionNames = (c["regionNames"] as? [String]) ?? []

            let out = VoiceParser.parse(text, now: parseToday(today), options: options)

            if let v = expected["kind"] as? String { XCTAssertEqual(out.kind.rawValue, v, name) }
            if let v = expected["title"] as? String { XCTAssertEqual(out.title, v, name) }
            if let v = expected["body"] as? String { XCTAssertEqual(out.body, v, name) }
            if let v = expected["date"] as? String { XCTAssertEqual(out.date, v, name) }
            if let v = expected["time"] as? String { XCTAssertEqual(out.time, v, name) }
            if let v = expected["priority"] as? String { XCTAssertEqual(out.priority?.rawValue, v, name) }
            if let v = expected["location"] as? String { XCTAssertEqual(out.location, v, name) }
            if let v = expected["remind"] as? Bool { XCTAssertEqual(out.remind, v, name) }
            if let v = expected["confidence"] as? String { XCTAssertEqual(out.confidence.rawValue, v, name) }
            if let max = expected["titleMaxLength"] as? Int {
                XCTAssertGreaterThan(out.title.count, 0, name)
                XCTAssertLessThanOrEqual(out.title.count, max, name)
            }
        }
    }

    func testResolveHour() {
        XCTAssertEqual(VoiceParser.resolveHour(5, meridiem: "pm"), 17)
        XCTAssertEqual(VoiceParser.resolveHour(12, meridiem: "am"), 0)
        XCTAssertEqual(VoiceParser.resolveHour(12, meridiem: "pm"), 12)
        XCTAssertNil(VoiceParser.resolveHour(25))
    }

    func testNeverCrashesOnOddInput() {
        let now = LocalDateTime(year: 2026, month: 12, day: 20, hour: 10, minute: 0)
        for text in ["", "   ", "!!!", "((((", "a", "\u{1F600} remind me", String(repeating: "x ", count: 500)] {
            _ = VoiceParser.parse(text, now: now)
        }
    }

    func testDraftBuilderNote() {
        let now = LocalDateTime(year: 2026, month: 12, day: 20, hour: 10, minute: 0)
        let d = VoiceParser.parse("Note that the wifi password is on the fridge", now: now)
        let form = VoiceDraftBuilder.draft(from: d, today: now.date, now: Date(timeIntervalSince1970: 0), taskHasDue: true)
        XCTAssertNil(form.todo)
        XCTAssertEqual(form.note?.createdAt, "1970-01-01T00:00:00.000Z")
        XCTAssertEqual(form.note?.content, "The wifi password is on the fridge")
    }
}
