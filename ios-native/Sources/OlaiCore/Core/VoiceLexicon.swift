import Foundation

/// Word tables for the voice command parser (design spec 18.9). The parser is data driven: a language is
/// "done" when its entry is complete and `partial` is false. English is complete. French, Dutch and Hindi are
/// NOT filled yet: they are flagged `partial`, and the parser then only understands digits (ISO dates, HH:mm)
/// and takes the kind from the active tab. Nothing in the app may claim non-English parsing until these tables
/// ship (same as the web app).
public struct VoiceLexicon: Equatable, Sendable {
    /// True when the table is incomplete: the parser falls back to digit-only rules.
    public var partial: Bool
    public var fillers: [String]
    public var noteCues: [String]
    public var apptCues: [String]
    /// Sentence starts (first word) that mean "appointment".
    public var apptStarts: [String]
    public var taskCues: [String]
    public var remindCues: [String]
    /// Command prefixes removed from the start of the title.
    public var prefixes: [String]
    public var today: [String]
    public var tonight: [String]
    public var tomorrow: [String]
    public var dayAfterTomorrow: [String]
    public var next: String
    public var this: String
    public var week: String
    public var weekend: String
    public var endOfMonth: String
    /// Monday first.
    public var weekdays: [String]
    /// January first; full names then short names are both accepted.
    public var months: [[String]]
    /// Words that consume themselves in front of a date ("by Monday").
    public var datePrefixes: [String]
    public var at: [String]
    public var inWords: [String]
    public var priorityHigh: [String]
    public var priorityLow: [String]
    public var priorityMedium: [String]
    /// Words that end a location phrase.
    public var locationStops: [String]
    public var morning: [String]
    public var afternoon: [String]
    public var evening: [String]

    public static let english = VoiceLexicon(
        partial: false,
        fillers: ["please", "thanks", "thank you", "um", "umm", "uh", "uhh", "er"],
        noteCues: ["note that", "note to self", "write down", "jot down", "remember that", "make a note", "create a note"],
        apptCues: ["appointment", "meeting", "consultation", "check-up", "checkup", "check up", "interview", "doctor", "dentist"],
        apptStarts: ["book", "schedule"],
        taskCues: ["remind me", "i need to", "i have to", "don't forget", "dont forget", "add a task", "to-do", "todo"],
        remindCues: ["remind me"],
        prefixes: [
            "remind me to", "remind me", "add a task to", "add a task", "create a note", "make a note", "note to self", "note that",
            "write down", "jot down", "remember that", "book an", "book a", "book", "schedule an", "schedule a", "schedule",
            "i need to", "i have to", "don't forget to", "dont forget to", "don't forget", "dont forget",
        ],
        today: ["today"],
        tonight: ["tonight"],
        tomorrow: ["tomorrow"],
        dayAfterTomorrow: ["day after tomorrow"],
        next: "next",
        this: "this",
        week: "week",
        weekend: "weekend",
        endOfMonth: "end of the month",
        weekdays: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
        months: [
            ["january", "jan"], ["february", "feb"], ["march", "mar"], ["april", "apr"], ["may"], ["june", "jun"],
            ["july", "jul"], ["august", "aug"], ["september", "sept", "sep"], ["october", "oct"], ["november", "nov"], ["december", "dec"],
        ],
        datePrefixes: ["by", "on", "before"],
        at: ["at", "@"],
        inWords: ["in"],
        priorityHigh: ["urgent", "urgently", "asap", "important", "high priority", "critical"],
        priorityLow: ["low priority", "no rush", "whenever", "someday"],
        priorityMedium: ["medium priority", "normal priority"],
        locationStops: ["on", "by", "with", "for", "tomorrow", "today", "next", "and"],
        morning: ["morning"],
        afternoon: ["afternoon"],
        evening: ["evening"]
    )

    /// An unfilled table: the parser falls back to digit-only rules.
    public static let empty = VoiceLexicon(
        partial: true,
        fillers: [], noteCues: [], apptCues: [], apptStarts: [], taskCues: [], remindCues: [], prefixes: [],
        today: [], tonight: [], tomorrow: [], dayAfterTomorrow: [], next: "", this: "", week: "", weekend: "", endOfMonth: "",
        weekdays: [], months: [], datePrefixes: [], at: [], inWords: [], priorityHigh: [], priorityLow: [], priorityMedium: [],
        locationStops: [], morning: [], afternoon: [], evening: []
    )

    /// Lexicon for a locale string such as `en`, `en-GB` or `nl-BE`; unknown languages are treated as partial.
    public static func forLocale(_ locale: String?) -> VoiceLexicon {
        let language = String((locale ?? "en").prefix(2)).lowercased()
        return language == "en" ? english : empty
    }
}
