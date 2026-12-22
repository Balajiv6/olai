import Foundation

// Port of client/src/utils/voiceCommand.ts and voiceDraft.ts: a deterministic voice/typed sentence parser
// (design spec 18.9). Pure: it reads no clock (`now` is "now", including the time of day) and never throws.
// English is complete; other languages use the digit-only rules until their lexicon ships.
// The shared fixtures live in Tests/OlaiCoreTests/Fixtures/voiceCommand.fixtures.json (a copy of
// client/src/utils/voiceCommand.fixtures.json).

public enum VoiceKind: String, Sendable {
    case task
    case appointment
    case note
}

public enum VoiceMatched: String, Sendable {
    case kind
    case title
    case date
    case time
    case priority
    case location
}

public enum VoiceConfidence: String, Sendable {
    case high
    case low
}

public struct VoiceDraft: Equatable, Sendable {
    public var kind: VoiceKind
    public var title: String
    /// Full cleaned text, notes only.
    public var body: String?
    /// YYYY-MM-DD
    public var date: String?
    /// HH:mm
    public var time: String?
    public var priority: TodoPriority?
    /// Appointments: free text. Tasks: only when it equals a configured region name.
    public var location: String?
    /// The sentence started with a "remind me" cue.
    public var remind: Bool
    /// Low = the title was a fallback, the time was only a part of the day, or the kind came from the tab hint alone.
    public var confidence: VoiceConfidence
    /// Fields the UI marks as "filled from voice".
    public var matched: [VoiceMatched]
}

public struct VoiceOptions: Equatable, Sendable {
    public var locale: String?
    /// The active tab: used only when no cue in the sentence decides the kind.
    public var hint: VoiceKind?
    public var regionNames: [String]
    /// The user switched the kind in the confirm step: wins over every cue.
    public var forceKind: VoiceKind?

    public init(locale: String? = nil, hint: VoiceKind? = nil, regionNames: [String] = [], forceKind: VoiceKind? = nil) {
        self.locale = locale
        self.hint = hint
        self.regionNames = regionNames
        self.forceKind = forceKind
    }
}

/// Thin wrappers over NSRegularExpression (UTF-16 ranges hidden). A pattern that fails to compile never matches.
struct Rx {
    struct Match {
        let location: Int
        let length: Int
        let groups: [String?]

        var whole: String { groups.first.flatMap { $0 } ?? "" }

        func group(_ index: Int) -> String {
            if index < groups.count, let value = groups[index] { return value }
            return ""
        }
    }

    static func make(_ pattern: String) -> NSRegularExpression? {
        try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
    }

    static func first(_ pattern: String, in text: String) -> Match? {
        guard let regex = make(pattern) else { return nil }
        let ns = text as NSString
        guard let found = regex.firstMatch(in: text, options: [], range: NSRange(location: 0, length: ns.length)) else { return nil }
        var groups: [String?] = []
        var i = 0
        while i < found.numberOfRanges {
            let r = found.range(at: i)
            groups.append(r.location == NSNotFound ? nil : ns.substring(with: r))
            i += 1
        }
        return Match(location: found.range.location, length: found.range.length, groups: groups)
    }

    static func test(_ pattern: String, in text: String) -> Bool {
        first(pattern, in: text) != nil
    }

    /// Replaces every match (the template may use `$1`).
    static func replaceAll(_ pattern: String, in text: String, with template: String) -> String {
        guard let regex = make(pattern) else { return text }
        let range = NSRange(location: 0, length: (text as NSString).length)
        return regex.stringByReplacingMatches(in: text, options: [], range: range, withTemplate: template)
    }

    /// Replaces the first match with literal text.
    static func replaceFirst(_ pattern: String, in text: String, with literal: String) -> String {
        guard let match = first(pattern, in: text) else { return text }
        let ns = text as NSString
        return ns.replacingCharacters(in: NSRange(location: match.location, length: match.length), with: literal)
    }

    static func escape(_ text: String) -> String {
        NSRegularExpression.escapedPattern(for: text)
    }

    /// Alternation of the words, longest first, escaped.
    static func alt(_ list: [String]) -> String {
        let sorted = StableSort.sorted(list) { $0.count > $1.count }
        return sorted.map { escape($0) }.joined(separator: "|")
    }
}

public enum VoiceParser {
    static let maxTitle = 100
    static let numWords: [String: Int] = [
        "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
        "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
    ]
    static let numWordList = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"]
    /// Regex source for a number: 1-3 digits or a spelled-out one to twelve.
    static let numPattern = "\\d{1,3}|" + numWordList.joined(separator: "|")

    // MARK: Small helpers

    private static func collapse(_ s: String) -> String {
        s.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }

    private static func num(_ s: String) -> Int? {
        if !s.isEmpty && s.allSatisfy({ $0.isASCII && $0.isNumber }) { return Int(s) }
        return numWords[s.lowercased()]
    }

    private static func pad(_ n: Int) -> String { n < 10 ? "0" + String(n) : String(n) }

    private static func hm(_ h: Int, _ m: Int) -> String { pad(h) + ":" + pad(m) }

    private static func cap(_ s: String) -> String {
        guard let first = s.first else { return s }
        return String(first).uppercased() + String(s.dropFirst())
    }

    private static func slice(_ s: String, _ n: Int) -> String {
        String(s.prefix(n))
    }

    private static func stripPunct(_ s: String) -> String {
        let trimSet = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: ",.;:!?-"))
        return s.trimmingCharacters(in: trimSet)
    }

    private static func empty(_ hint: VoiceKind?) -> VoiceDraft {
        VoiceDraft(kind: hint ?? .task, title: "", body: nil, date: nil, time: nil, priority: nil, location: nil, remind: false, confidence: .low, matched: [])
    }

    private static func fallbackTitle(_ text: String) -> String {
        cap(slice(text, 40).trimmingCharacters(in: .whitespacesAndNewlines))
    }

    private static func addMonths(_ d: LocalDate, _ n: Int) -> LocalDate {
        let ym = d.yearMonth.adding(months: n)
        return LocalDate(year: ym.year, month: ym.month, day: d.day)
    }

    // MARK: Public helpers (tested like the web ones)

    /// Hour of day for a spoken hour. With am/pm ("am" or "pm"): 12 am = 0, 12 pm = 12. Without: 1-6 = PM, 7-11 = AM,
    /// 12 = noon, 13-23 = 24h.
    public static func resolveHour(_ h: Int, meridiem: String? = nil) -> Int? {
        if let m = meridiem {
            if h < 1 || h > 12 { return nil }
            if m == "am" { return h == 12 ? 0 : h }
            return h == 12 ? 12 : h + 12
        }
        if h == 0 { return 0 }
        if h >= 13 && h <= 23 { return h }
        if h == 12 { return 12 }
        if h >= 1 && h <= 6 { return h + 12 }
        if h >= 7 && h <= 11 { return h }
        return nil
    }

    /// Month/day to an ISO date in the current year, or the next year (up to 8 ahead for 29 Feb) when it is already past.
    /// `month0` is zero based (January = 0).
    public static func resolveMonthDay(now: LocalDate, month0: Int, day: Int) -> String? {
        if day < 1 || day > 31 || month0 < 0 || month0 > 11 { return nil }
        for k in 0...8 {
            let year = now.year + k
            if day > LocalDate.daysInMonth(year: year, month: month0 + 1) { continue }
            let candidate = LocalDate(year: year, month: month0 + 1, day: day)
            if !(candidate < now) { return candidate.isoString }
        }
        return nil
    }

    // MARK: Cleaning

    private static func cleanTitle(_ s: String, _ lex: VoiceLexicon) -> String {
        var t = stripPunct(collapse(s))
        if !lex.prefixes.isEmpty {
            t = Rx.replaceFirst("^(?:" + Rx.alt(lex.prefixes) + ")(?![\\w'])[\\s,]*", in: t, with: "")
        }
        t = Rx.replaceFirst("^to\\s+", in: t, with: "")
        t = stripPunct(t)
        while Rx.test("\\s(?:on|at|in|by|for|and)$", in: t) {
            t = stripPunct(Rx.replaceFirst("\\s+(?:on|at|in|by|for|and)$", in: t, with: ""))
        }
        return slice(cap(t), maxTitle).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func noteTitle(_ body: String) -> String {
        var words = Array(body.split(separator: " ", omittingEmptySubsequences: false).prefix(6).map { String($0) })
        while words.count > 1, let last = words.last, Rx.test("^(?:the|a|an)$", in: last) {
            words.removeLast()
        }
        return slice(words.joined(separator: " "), 40).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func normalise(_ text: String, _ lex: VoiceLexicon) -> String {
        var s = text.replacingOccurrences(of: "\u{2019}", with: "'").replacingOccurrences(of: "\u{2018}", with: "'")
        s = collapse(s)
        s = Rx.replaceAll("\\b([ap])\\.\\s?m\\.?", in: s, with: "$1m")
        if !lex.fillers.isEmpty {
            s = Rx.replaceAll("\\b(?:" + Rx.alt(lex.fillers) + ")\\b[,.]?", in: s, with: " ")
        }
        s = collapse(s)
        s = Rx.replaceAll("@(\\S)", in: s, with: "@ $1")
        return s
    }

    // MARK: Digit-only parsing (locales without a lexicon)

    private static func parsePartial(_ text: String, _ opts: VoiceOptions) -> VoiceDraft {
        var work = collapse(text)
        if work.isEmpty { return empty(opts.hint) }
        var draft = empty(opts.hint)
        if let iso = Rx.first("\\b(\\d{4})-(\\d{2})-(\\d{2})\\b", in: work), let day = LocalDate(isoString: iso.whole) {
            draft.date = day.isoString
            draft.matched.append(.date)
            work = Rx.replaceFirst("\\b(\\d{4})-(\\d{2})-(\\d{2})\\b", in: work, with: " ")
        }
        if let clock = Rx.first("\\b([01]?\\d|2[0-3]):([0-5]\\d)\\b", in: work), let h = Int(clock.group(1)), let m = Int(clock.group(2)) {
            draft.time = hm(h, m)
            draft.matched.append(.time)
            work = Rx.replaceFirst("\\b([01]?\\d|2[0-3]):([0-5]\\d)\\b", in: work, with: " ")
        }
        let rest = stripPunct(collapse(work))
        if draft.kind == .note {
            let body = cap(stripPunct(collapse(text)))
            draft.title = noteTitle(body)
            draft.body = body
            draft.confidence = .low
            draft.matched = [.title]
            return draft
        }
        let title = slice(cap(rest), maxTitle)
        draft.title = title.isEmpty ? fallbackTitle(text) : title
        draft.matched.append(.title)
        draft.confidence = .low
        return draft
    }

    // MARK: English

    private static func parseEnglish(_ original: String, now: LocalDateTime, opts: VoiceOptions, lex: VoiceLexicon) -> VoiceDraft {
        var work = normalise(original, lex)
        if work.isEmpty { return empty(opts.hint) }
        let lc = work.lowercased()
        func has(_ list: [String]) -> Bool {
            !list.isEmpty && Rx.test("(?:^|[^\\w])(?:" + Rx.alt(list) + ")(?![\\w])", in: lc)
        }
        func startsWith(_ list: [String]) -> Bool {
            !list.isEmpty && Rx.test("^(?:" + Rx.alt(list) + ")(?![\\w])", in: lc)
        }

        let noteCue = has(lex.noteCues)
        let apptCue = has(lex.apptCues) || startsWith(lex.apptStarts)
        let taskCue = has(lex.taskCues)
        var kind: VoiceKind
        var kindFromCue = true
        if let forced = opts.forceKind {
            kind = forced
        } else if noteCue {
            kind = .note
        } else if apptCue {
            kind = .appointment
        } else if taskCue {
            kind = .task
        } else {
            kind = opts.hint ?? .task
            kindFromCue = false
        }
        var matched: [VoiceMatched] = []
        if kindFromCue { matched.append(.kind) }
        let remind = has(lex.remindCues)

        if kind == .note {
            var stripped = work
            if !lex.prefixes.isEmpty {
                stripped = Rx.replaceFirst("^(?:" + Rx.alt(lex.prefixes) + ")(?![\\w'])[\\s,]*", in: work, with: "")
            }
            stripped = Rx.replaceFirst("^to\\s+", in: stripped, with: "")
            let clean = cap(stripPunct(stripped))
            if clean.isEmpty { return empty(.note) }
            var draft = empty(.note)
            draft.kind = .note
            draft.title = noteTitle(clean)
            draft.body = clean
            draft.confidence = .high
            draft.matched = matched + [.title]
            draft.remind = remind
            return draft
        }

        func cut(_ m: Rx.Match) {
            let ns = work as NSString
            let head = ns.substring(to: m.location)
            let tail = ns.substring(from: m.location + m.length)
            work = collapse(head + " " + tail)
        }

        var date: String? = nil
        var time: String? = nil
        var vagueTime = false

        // 1. "in N hours|minutes": relative to now, rounded up to 5 minutes. Sets date and time.
        var rel = Rx.first("\\bin\\s+half\\s+an\\s+hour\\b", in: work)
        if rel == nil { rel = Rx.first("\\bin\\s+an\\s+hour\\b", in: work) }
        if rel == nil { rel = Rx.first("\\bin\\s+(" + numPattern + ")\\s+(hours?|hrs?|minutes?|mins?)\\b", in: work) }
        if let found = rel {
            var minutes: Int? = nil
            let whole = found.whole
            if Rx.test("half", in: whole) {
                minutes = 30
            } else if Rx.test("an\\s+hour", in: whole) {
                minutes = 60
            } else if let n = num(found.group(1)) {
                minutes = n * (Rx.test("^h", in: found.group(2)) ? 60 : 1)
            }
            if let total = minutes {
                var t = now.adding(minutes: total)
                if t.minute % 5 != 0 { t = t.adding(minutes: 5 - (t.minute % 5)) }
                date = t.date.isoString
                time = hm(t.hour, t.minute)
                cut(found)
            }
        }

        // 2. Date.
        let today0 = now.date
        let prefix = lex.datePrefixes.isEmpty ? "" : "(?:\\b(?:" + Rx.alt(lex.datePrefixes) + ")\\s+)?"
        let monthNames = lex.months.flatMap { $0 }
        let monthAlt = Rx.alt(monthNames)
        let weekdayAlt = Rx.alt(lex.weekdays)
        let isoWeekdayIndex = now.date.isoWeekday - 1 // Monday = 0

        func monthIndex(_ name: String) -> Int? {
            let lower = name.lowercased()
            return lex.months.firstIndex(where: { $0.contains(lower) })
        }

        if date == nil {
            // Each rule returns nil when its match is not a usable date, and the next rule is tried.
            var rules: [(String, (Rx.Match) -> String?)] = []
            rules.append((prefix + "\\b(\\d{4})-(\\d{2})-(\\d{2})\\b", { m in
                LocalDate(isoString: m.group(1) + "-" + m.group(2) + "-" + m.group(3))?.isoString
            }))
            rules.append(("\\bin\\s+(" + numPattern + "|an?)\\s+(days?|weeks?|months?)\\b", { m in
                let isArticle = Rx.test("^an?$", in: m.group(1))
                guard let n = isArticle ? 1 : num(m.group(1)) else { return nil }
                let unit = m.group(2).lowercased()
                if unit.hasPrefix("w") { return today0.adding(days: 7 * n).isoString }
                if unit.hasPrefix("m") { return addMonths(today0, n).isoString }
                return today0.adding(days: n).isoString
            }))
            if !lex.dayAfterTomorrow.isEmpty {
                rules.append((prefix + "\\b(?:" + Rx.alt(lex.dayAfterTomorrow) + ")\\b", { _ in today0.adding(days: 2).isoString }))
            }
            if !lex.tomorrow.isEmpty {
                rules.append((prefix + "\\b(?:" + Rx.alt(lex.tomorrow) + ")\\b", { _ in today0.adding(days: 1).isoString }))
            }
            if !lex.tonight.isEmpty || !lex.today.isEmpty {
                let both = [Rx.alt(lex.tonight), Rx.alt(lex.today)].filter { !$0.isEmpty }.joined(separator: "|")
                rules.append((prefix + "\\b(?:" + both + ")\\b", { _ in today0.isoString }))
            }
            if !monthNames.isEmpty {
                rules.append((prefix + "\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+(" + monthAlt + ")\\b", { m in
                    guard let month0 = monthIndex(m.group(2)), let day = Int(m.group(1)) else { return nil }
                    return resolveMonthDay(now: now.date, month0: month0, day: day)
                }))
                rules.append((prefix + "\\b(" + monthAlt + ")\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b", { m in
                    guard let month0 = monthIndex(m.group(1)), let day = Int(m.group(2)) else { return nil }
                    return resolveMonthDay(now: now.date, month0: month0, day: day)
                }))
            }
            if !lex.weekdays.isEmpty {
                rules.append((prefix + "\\b" + Rx.escape(lex.next) + "\\s+(" + weekdayAlt + ")\\b", { m in
                    guard let idx = lex.weekdays.firstIndex(of: m.group(1).lowercased()) else { return nil }
                    return now.date.mondayOfWeek.adding(days: 7 + idx).isoString
                }))
                rules.append((prefix + "\\b(?:" + Rx.escape(lex.this) + "\\s+)?(" + weekdayAlt + ")\\b", { m in
                    guard let idx = lex.weekdays.firstIndex(of: m.group(1).lowercased()) else { return nil }
                    var diff = (idx - isoWeekdayIndex + 7) % 7
                    if diff == 0 { diff = 7 }
                    return today0.adding(days: diff).isoString
                }))
            }
            rules.append((prefix + "\\b" + Rx.escape(lex.next) + "\\s+" + Rx.escape(lex.week) + "\\b", { _ in
                now.date.mondayOfWeek.adding(days: 7).isoString
            }))
            rules.append((prefix + "\\b" + Rx.escape(lex.this) + "\\s+" + Rx.escape(lex.weekend) + "\\b", { _ in
                // Monday = 0; Saturday = 5, Sunday = 6 (the weekend is already running).
                today0.adding(days: isoWeekdayIndex >= 5 ? 0 : 5 - isoWeekdayIndex).isoString
            }))
            rules.append((prefix + "\\bend of (?:the |this )?month\\b", { _ in today0.endOfMonth.isoString }))

            for (pattern, build) in rules {
                guard let m = Rx.first(pattern, in: work) else { continue }
                guard let d = build(m) else { continue }
                date = d
                cut(m)
                break
            }
        }

        // 3. Clock time.
        if time == nil {
            var rules: [(String, (Rx.Match) -> String?)] = []
            rules.append(("(?:\\bat\\s+)?\\b(half|quarter)\\s+(past|to)\\s+(" + numPattern + ")\\b", { m in
                guard let spoken = num(m.group(3)), let h = resolveHour(spoken) else { return nil }
                let w = m.group(1).lowercased()
                let direction = m.group(2).lowercased()
                let mins = w == "half" ? 30 : (direction == "past" ? 15 : -15)
                if w == "half" && direction == "to" { return nil }
                let total = (h * 60 + mins + 1440) % 1440
                return hm(total / 60, total % 60)
            }))
            rules.append(("(?:\\bat\\s+)?\\b(\\d{1,2}):(\\d{2})\\s*(am|pm)?\\b", { m in
                let mer = m.group(3).lowercased()
                guard let hour = Int(m.group(1)), let minute = Int(m.group(2)),
                      let h = resolveHour(hour, meridiem: mer.isEmpty ? nil : mer) else { return nil }
                return minute > 59 ? nil : hm(h, minute)
            }))
            rules.append(("(?:\\bat\\s+)?\\b(" + numPattern + ")\\s*(am|pm)\\b", { m in
                guard let spoken = num(m.group(1)), let h = resolveHour(spoken, meridiem: m.group(2).lowercased()) else { return nil }
                return hm(h, 0)
            }))
            rules.append(("(?:\\bat\\s+)?\\b(" + numPattern + ")\\s*o'?clock\\b", { m in
                guard let spoken = num(m.group(1)), let h = resolveHour(spoken) else { return nil }
                return hm(h, 0)
            }))
            rules.append(("(?:\\bat\\s+)?\\b(noon|midday|midnight)\\b", { m in
                Rx.test("midnight", in: m.group(1)) ? "00:00" : "12:00"
            }))
            rules.append(("\\bat\\s+(" + numPattern + ")\\b(?=\\s*$|\\s*[,.;!?]|\\s+(?:on|in|at|and|with|for|by|to|tomorrow|today|tonight|next|this)\\b)", { m in
                guard let spoken = num(m.group(1)), let h = resolveHour(spoken) else { return nil }
                return hm(h, 0)
            }))
            for (pattern, build) in rules {
                guard let m = Rx.first(pattern, in: work) else { continue }
                guard let t = build(m) else { continue }
                time = t
                cut(m)
                break
            }
        }

        // 4. Part of the day (always removed from the title; only gives a time when nothing else did).
        let dayParts = lex.morning + lex.afternoon + lex.evening
        if !dayParts.isEmpty,
           let part = Rx.first("(?:\\b(?:in the|this)\\s+)?\\b(" + Rx.alt(dayParts) + ")\\b", in: work) {
            if time == nil {
                let w = part.group(1).lowercased()
                if lex.morning.contains(w) {
                    time = "09:00"
                } else if lex.afternoon.contains(w) {
                    time = "15:00"
                } else {
                    time = "19:00"
                }
                vagueTime = true
            }
            cut(part)
        }

        // 5. Priority.
        var priority: TodoPriority? = nil
        func prio(_ list: [String], _ value: TodoPriority) {
            if list.isEmpty { return }
            let pattern = "\\b(?:" + Rx.alt(list) + ")\\b[,.]?"
            if Rx.test(pattern, in: work) {
                if priority == nil { priority = value }
                work = collapse(Rx.replaceAll(pattern, in: work, with: " "))
            }
        }
        prio(lex.priorityLow, .low)
        prio(lex.priorityMedium, .medium)
        prio(lex.priorityHigh, .high)

        // 6. Location.
        var location: String? = nil
        if kind == .appointment {
            var tokens = work.split(separator: " ").map { String($0) }
            let markers = (lex.inWords + lex.at).map { $0.lowercased() }
            var i = tokens.count - 1
            while i >= 0 && location == nil {
                defer { i -= 1 }
                if !markers.contains(tokens[i].lowercased()) { continue }
                var j = i + 1
                if j < tokens.count && tokens[j].lowercased() == "the" { j += 1 }
                var words: [String] = []
                while j < tokens.count && words.count < 5 && !lex.locationStops.contains(tokens[j].lowercased()) {
                    let raw = tokens[j]
                    words.append(Rx.replaceFirst("[,.;!?]+$", in: raw, with: ""))
                    j += 1
                    if Rx.test("[,.;!?]$", in: raw) { break }
                }
                let phrase = words.joined(separator: " ").trimmingCharacters(in: .whitespacesAndNewlines)
                if phrase.isEmpty { continue }
                if let firstWord = words.first, !firstWord.isEmpty, firstWord.allSatisfy({ $0.isASCII && $0.isNumber }) { continue }
                location = cap(phrase)
                tokens.removeSubrange(i..<j)
                work = tokens.joined(separator: " ")
            }
        } else if !opts.regionNames.isEmpty {
            for region in opts.regionNames where !region.isEmpty {
                if Rx.test("(?:^|[^\\w])" + Rx.escape(region) + "(?![\\w])", in: work) {
                    location = region
                    break
                }
            }
        }

        // 7. Title.
        var title = cleanTitle(work, lex)
        var confidence = VoiceConfidence.high
        if title.isEmpty {
            title = fallbackTitle(original)
            confidence = .low
        } else {
            matched.append(.title)
        }
        if vagueTime { confidence = .low }
        if !kindFromCue && kind == .appointment && date == nil && time == nil { confidence = .low }
        if date != nil { matched.append(.date) }
        if time != nil { matched.append(.time) }
        if priority != nil { matched.append(.priority) }
        if location != nil { matched.append(.location) }

        return VoiceDraft(
            kind: kind, title: title, body: nil, date: date, time: time, priority: priority,
            location: location, remind: remind, confidence: confidence, matched: matched
        )
    }

    /// Parse a heard or typed sentence into a task, appointment or note draft. Never fails.
    /// - Parameter now: "now" including the time of day (see `LocalDateTime(date:calendar:)`).
    public static func parse(_ text: String, now: LocalDateTime, options: VoiceOptions = VoiceOptions()) -> VoiceDraft {
        let raw = text
        if raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return empty(options.hint) }
        let lex = VoiceLexicon.forLocale(options.locale)
        var o = options
        if let forced = options.forceKind { o.hint = forced }
        return lex.partial ? parsePartial(raw, o) : parseEnglish(raw, now: now, opts: o, lex: lex)
    }
}

// MARK: Draft for the Planner forms (voiceDraft.ts)

/// A note the Planner opens in its form (nothing is saved by the core).
public struct VoiceNoteDraft: Equatable, Sendable {
    public var title: String
    public var content: String
    public var category: String
    /// ISO timestamps.
    public var createdAt: String
    public var updatedAt: String
    public var isPinned: Bool
}

public struct VoiceFormDraft: Equatable, Sendable {
    public var todo: TodoItem?
    public var note: VoiceNoteDraft?
}

public enum VoiceDraftBuilder {
    /// Turns a parsed voice draft into the form drafts the Planner opens. Ids are left empty; the page assigns them
    /// on save. A dated task without due-date support (`taskHasDue` false) becomes an appointment.
    public static func draft(
        from d: VoiceDraft,
        today: LocalDate,
        now: Date,
        taskHasDue: Bool,
        noteCategory: String = "General"
    ) -> VoiceFormDraft {
        if d.kind == .note {
            let stamp = ISOTimestamp.string(now)
            let note = VoiceNoteDraft(
                title: d.title, content: d.body ?? d.title, category: noteCategory,
                createdAt: stamp, updatedAt: stamp, isPinned: false
            )
            return VoiceFormDraft(todo: nil, note: note)
        }

        var base = TodoItem(
            id: "",
            name: d.title,
            priority: (d.priority ?? .medium).rawValue,
            status: TodoStatus.yetToStart.rawValue,
            category: "General",
            location: d.kind == .task ? (d.location ?? "") : "",
            isAppointment: false
        )

        let asAppointment = d.kind == .appointment || (!taskHasDue && (d.date != nil || d.time != nil))
        if asAppointment {
            base.location = ""
            base.isAppointment = true
            base.appointmentDate = d.date ?? (d.time != nil ? today.isoString : nil)
            base.appointmentTime = d.time
            base.appointmentLocation = d.location ?? ""
            base.alertDayBefore = false
            base.alert30MinsBefore = d.remind
            base.alert15MinsBefore = false
            return VoiceFormDraft(todo: base, note: nil)
        }
        if let date = d.date {
            base.dueDate = date
            if let time = d.time { base.dueTime = time }
        }
        return VoiceFormDraft(todo: base, note: nil)
    }
}
