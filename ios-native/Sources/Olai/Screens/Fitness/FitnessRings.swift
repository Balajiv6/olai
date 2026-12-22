import SwiftUI
import OlaiCore

/// Number and volume text for Fitness (locale aware, no hardcoded units besides ml and L).
enum FitnessFormat {
    static func count(_ value: Double) -> String {
        Int(value.rounded()).formatted()
    }

    /// Litres with one decimal from 1000 ml, millilitres below.
    static func volume(_ ml: Double) -> String {
        if ml >= 1000 {
            let litres = (ml / 1000).formatted(.number.precision(.fractionLength(1)))
            return "\(litres) L"
        }
        return "\(Int(ml.rounded())) ml"
    }

    static func kg(_ value: Double) -> String {
        "\(value.formatted(.number.precision(.fractionLength(1)))) kg"
    }
}

/// One ring of the "Today" cluster.
struct RingSpec: Identifiable {
    let id: String
    let fraction: Double?
    let over: Bool
    let tint: Color
    let icon: String
}

/// Concentric activity rings (steps outermost, then water, calories, workout). Every ring starts with an icon dot
/// and has a legend row with numbers beside it, so the colour is never the only signal.
struct TodayRings: View {
    let rings: [RingSpec]
    let score: Int?
    var size: CGFloat = 148

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private let lineWidth: CGFloat = 12
    private let gap: CGFloat = 4

    var body: some View {
        ZStack {
            ForEach(Array(rings.enumerated()), id: \.element.id) { index, ring in
                ringLayer(ring, inset: CGFloat(index) * (lineWidth + gap))
            }
            if let score {
                VStack(spacing: 0) {
                    Text("\(score)")
                        .font(.system(.title2, design: .rounded).weight(.bold))
                        .foregroundStyle(Theme.textPrimary)
                    Text(tr("fitness.score"))
                        .font(.caption2)
                        .foregroundStyle(Theme.textSecondary)
                }
            }
        }
        .frame(width: size, height: size)
        .accessibilityElement(children: .ignore)
    }

    private func ringLayer(_ ring: RingSpec, inset: CGFloat) -> some View {
        let fraction = max(0, min(1, ring.fraction ?? 0))
        return ZStack {
            if ring.fraction == nil {
                Circle()
                    .stroke(Theme.line, style: StrokeStyle(lineWidth: lineWidth, dash: [2, 5]))
            } else {
                Circle()
                    .stroke(ring.tint.opacity(0.18), lineWidth: lineWidth)
            }
            Circle()
                .trim(from: 0, to: CGFloat(fraction))
                .stroke(ring.tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(reduceMotion ? nil : .smooth(duration: 0.6), value: fraction)
        }
        .padding(lineWidth / 2 + inset)
        .overlay(alignment: .top) {
            Image(systemName: ring.icon)
                .font(.system(size: 8, weight: .bold))
                .foregroundStyle(Theme.onAccent)
                .frame(width: lineWidth, height: lineWidth)
                .background(Circle().fill(ring.tint))
                .offset(y: -lineWidth / 2)
                .opacity(ring.fraction == nil ? 0.4 : 1)
        }
    }
}
