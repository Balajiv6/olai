import Foundation

/// Rules for the app-lock PIN. There are no built-in, default or bypass PINs: the only way in
/// is the PIN the user chose (or biometrics when enabled).
public enum PinPolicy {
    public static let minLength = 4
    public static let maxLength = 6

    /// 4 to 6 ASCII digits.
    public static func isValid(_ pin: String) -> Bool {
        guard (minLength...maxLength).contains(pin.count) else { return false }
        return pin.allSatisfy { $0.isASCII && $0.isNumber }
    }

    /// True for trivially guessable PINs: one repeated digit (0000) or a straight run (1234, 4321).
    public static func isWeak(_ pin: String) -> Bool {
        let digits = pin.compactMap { $0.wholeNumberValue }
        guard digits.count == pin.count, digits.count >= 2 else { return false }

        if Set(digits).count == 1 { return true }

        var ascending = true
        var descending = true
        for index in 1..<digits.count {
            if digits[index] != digits[index - 1] + 1 { ascending = false }
            if digits[index] != digits[index - 1] - 1 { descending = false }
        }
        return ascending || descending
    }

    /// Compares two byte strings without exiting early on the first difference.
    public static func constantTimeEquals(_ lhs: Data, _ rhs: Data) -> Bool {
        guard lhs.count == rhs.count else { return false }
        var difference: UInt8 = 0
        for (a, b) in zip(lhs, rhs) {
            difference |= a ^ b
        }
        return difference == 0
    }
}

/// Failed-attempt counter with an escalating temporary lockout: every 5 wrong attempts start a lockout
/// of 1 minute, then 5 minutes, 15 minutes and 1 hour (the last step repeats). The round counter only
/// resets after a correct PIN, and the whole state is persisted by the caller, so restarting the app
/// does not shorten the penalty.
public struct LockoutState: Codable, Equatable, Sendable {
    public static let maxAttempts = 5
    /// Lockout length per round (index 0 = first lockout).
    public static let lockoutSchedule: [TimeInterval] = [60, 5 * 60, 15 * 60, 60 * 60]

    public var failedAttempts: Int
    public var lockedUntil: Date?
    /// How many lockouts have been triggered since the last correct PIN.
    public var lockoutRounds: Int

    public init(failedAttempts: Int = 0, lockedUntil: Date? = nil, lockoutRounds: Int = 0) {
        self.failedAttempts = failedAttempts
        self.lockedUntil = lockedUntil
        self.lockoutRounds = lockoutRounds
    }

    private enum CodingKeys: String, CodingKey {
        case failedAttempts, lockedUntil, lockoutRounds
    }

    // Tolerates state saved before escalation existed (no `lockoutRounds`).
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        failedAttempts = try c.decodeIfPresent(Int.self, forKey: .failedAttempts) ?? 0
        lockedUntil = try c.decodeIfPresent(Date.self, forKey: .lockedUntil)
        lockoutRounds = try c.decodeIfPresent(Int.self, forKey: .lockoutRounds) ?? 0
    }

    /// Length of the lockout triggered by the given zero-based round.
    public static func duration(forRound round: Int) -> TimeInterval {
        let index = min(max(round, 0), lockoutSchedule.count - 1)
        return lockoutSchedule[index]
    }

    public func isLocked(now: Date) -> Bool {
        guard let until = lockedUntil else { return false }
        return now < until
    }

    public func remainingSeconds(now: Date) -> Int {
        guard let until = lockedUntil, now < until else { return 0 }
        return Int(until.timeIntervalSince(now).rounded(.up))
    }

    public var attemptsRemaining: Int {
        max(0, LockoutState.maxAttempts - failedAttempts)
    }

    public mutating func registerFailure(now: Date) {
        // An expired lockout starts a fresh round of attempts.
        if let until = lockedUntil, now >= until {
            failedAttempts = 0
            lockedUntil = nil
        }
        failedAttempts += 1
        if failedAttempts >= LockoutState.maxAttempts {
            lockedUntil = now.addingTimeInterval(LockoutState.duration(forRound: lockoutRounds))
            lockoutRounds += 1
            failedAttempts = 0
        }
    }

    public mutating func registerSuccess() {
        failedAttempts = 0
        lockedUntil = nil
        lockoutRounds = 0
    }
}
