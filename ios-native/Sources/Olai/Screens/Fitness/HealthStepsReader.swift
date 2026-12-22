import Foundation
import HealthKit
import OlaiCore

/// Reads the day's step total from Apple Health (read only, after the user allows it). The cumulative statistics
/// query de-duplicates iPhone and Apple Watch, so the total is not double counted.
@MainActor
final class HealthStepsReader {
    enum Failure: Error {
        case unavailable
    }

    private let store = HKHealthStore()

    static var isAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    private var stepType: HKQuantityType? {
        HKQuantityType.quantityType(forIdentifier: .stepCount)
    }

    /// Shows the system permission sheet (read steps only).
    func requestAccess() async throws {
        guard Self.isAvailable, let type = stepType else { throw Failure.unavailable }
        try await store.requestAuthorization(toShare: [], read: [type])
    }

    /// Steps of one local calendar day.
    func steps(on day: LocalDate) async throws -> Double {
        guard Self.isAvailable, let type = stepType else { throw Failure.unavailable }
        let calendar = Calendar.current
        let start = calendar.date(from: DateComponents(year: day.year, month: day.month, day: day.day)) ?? Date()
        let end = calendar.date(byAdding: .day, value: 1, to: start) ?? start
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
        let descriptor = HKStatisticsQueryDescriptor(
            predicate: HKSamplePredicate.quantitySample(type: type, predicate: predicate),
            options: .cumulativeSum
        )
        let statistics = try await descriptor.result(for: store)
        let value = statistics?.sumQuantity()?.doubleValue(for: HKUnit.count()) ?? 0
        return max(0, value.rounded())
    }
}
