import Foundation

/// Converts between the base and secondary currency using the stored rate.
/// Convention (legacy key `eurToInrRate`): secondary = base x rate.
public struct CurrencyConverter: Equatable, Sendable {
    public let baseCode: String
    public let secondaryCode: String?
    public let rate: Double

    public init(baseCode: String, secondaryCode: String?, rate: Double) {
        self.baseCode = baseCode
        self.secondaryCode = secondaryCode
        self.rate = rate
    }

    public init(settings: AppSettings) {
        self.init(
            baseCode: settings.resolvedBaseCurrency,
            secondaryCode: settings.resolvedSecondaryCurrency,
            rate: settings.eurToInrRate
        )
    }

    /// A non-positive rate is treated as 1 so a corrupt setting can never zero out amounts.
    private var effectiveRate: Double { rate > 0 ? rate : 1 }

    public func convert(_ amount: Double, from source: String, to target: String) -> Double {
        if source == target { return amount }
        guard let secondary = secondaryCode else { return amount }
        if source == baseCode && target == secondary { return amount * effectiveRate }
        if source == secondary && target == baseCode { return amount / effectiveRate }
        return amount
    }

    public func baseToSecondary(_ amount: Double) -> Double {
        amount * effectiveRate
    }

    public func secondaryToBase(_ amount: Double) -> Double {
        amount / effectiveRate
    }
}

/// Locale-aware money formatting for one currency code.
public struct CurrencyFormatter: Equatable, Sendable {
    public var currencyCode: String
    public var locale: Locale
    public var fractionDigits: Int

    /// - Parameter currencyCode: ISO 4217 code. An empty code formats a plain number.
    public init(currencyCode: String, locale: Locale = .current, fractionDigits: Int = 0) {
        self.currencyCode = currencyCode
        self.locale = locale
        self.fractionDigits = max(0, fractionDigits)
    }

    public func string(from amount: Double) -> String {
        let formatter = NumberFormatter()
        formatter.locale = locale
        if currencyCode.isEmpty {
            formatter.numberStyle = .decimal
        } else {
            formatter.numberStyle = .currency
            formatter.currencyCode = currencyCode
        }
        formatter.minimumFractionDigits = fractionDigits
        formatter.maximumFractionDigits = fractionDigits
        return formatter.string(from: NSNumber(value: amount)) ?? String(format: "%.\(fractionDigits)f", amount)
    }

    /// A copy that shows cents.
    public func withFractionDigits(_ digits: Int) -> CurrencyFormatter {
        CurrencyFormatter(currencyCode: currencyCode, locale: locale, fractionDigits: digits)
    }
}
