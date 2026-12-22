import Foundation

public enum Rounding {
    /// JavaScript `Math.round` semantics (halves round toward +infinity), so results match the web app.
    public static func jsRound(_ value: Double) -> Double {
        (value + 0.5).rounded(.down)
    }

    /// Round to 2 decimal places (like Excel ROUND).
    public static func round2(_ value: Double) -> Double {
        jsRound(value * 100) / 100
    }
}
