import SwiftUI
import OlaiCore

// Water-filled vessels. Fill fractions come from OlaiCore (`Visuals.fillFraction`).

enum VesselKind {
    case jar
    case pouch

    /// Share of the height above the water line that is neck/crimp (water never rises into it).
    var topInset: CGFloat {
        switch self {
        case .jar: return 0.16
        case .pouch: return 0.10
        }
    }

    var outline: AnyShape {
        switch self {
        case .jar: return AnyShape(JarShape())
        case .pouch: return AnyShape(PouchShape())
        }
    }
}

/// Jar: narrow neck, rounded shoulders, rounded base.
struct JarShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let neckW = rect.width * 0.58
        let neckH = rect.height * 0.16
        let neckX = rect.midX - neckW / 2
        let r = rect.width * 0.2
        p.move(to: CGPoint(x: neckX, y: rect.minY))
        p.addLine(to: CGPoint(x: neckX + neckW, y: rect.minY))
        p.addLine(to: CGPoint(x: neckX + neckW, y: rect.minY + neckH))
        p.addQuadCurve(
            to: CGPoint(x: rect.maxX, y: rect.minY + neckH + r),
            control: CGPoint(x: rect.maxX, y: rect.minY + neckH)
        )
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - r))
        p.addQuadCurve(to: CGPoint(x: rect.maxX - r, y: rect.maxY), control: CGPoint(x: rect.maxX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX + r, y: rect.maxY))
        p.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.maxY - r), control: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: rect.minY + neckH + r))
        p.addQuadCurve(
            to: CGPoint(x: neckX, y: rect.minY + neckH),
            control: CGPoint(x: rect.minX, y: rect.minY + neckH)
        )
        p.closeSubpath()
        return p
    }
}

/// Pouch: slightly tapered body with a flat crimped top.
struct PouchShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let inset = rect.width * 0.06
        let r = rect.width * 0.16
        p.move(to: CGPoint(x: rect.minX + inset, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX - inset, y: rect.minY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - r))
        p.addQuadCurve(to: CGPoint(x: rect.maxX - r, y: rect.maxY), control: CGPoint(x: rect.maxX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX + r, y: rect.maxY))
        p.addQuadCurve(to: CGPoint(x: rect.minX, y: rect.maxY - r), control: CGPoint(x: rect.minX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// A wave-topped body of water. `level` (0...1) is animatable; `phase` is driven by a timeline.
struct WaterShape: Shape {
    var level: Double
    var phase: Double
    var topInset: CGFloat
    var amplitude: CGFloat = 4

    var animatableData: Double {
        get { level }
        set { level = newValue }
    }

    func path(in rect: CGRect) -> Path {
        var p = Path()
        let clamped = Visuals.clamp01(level)
        guard clamped > 0 else { return p }
        let usable = rect.height * (1 - topInset)
        let surface = rect.maxY - CGFloat(clamped) * usable
        // No ripple when empty or brim-full so the edge stays clean.
        let amp = (clamped >= 1) ? 0 : amplitude
        p.move(to: CGPoint(x: rect.minX, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.minX, y: surface))
        let step: CGFloat = 3
        var x = rect.minX
        while x <= rect.maxX {
            let t = (x - rect.minX) / max(rect.width, 1)
            let y = surface + sin(Double(t) * 2 * .pi * 1.5 + phase) * Double(amp)
            p.addLine(to: CGPoint(x: x, y: CGFloat(y)))
            x += step
        }
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        p.closeSubpath()
        return p
    }
}

/// Water-filled jar or pouch for a savings goal. Blue water, marks at 25/50/75/100 percent,
/// two sine waves (3.2s and 5s, opposite directions), still when Reduce Motion is on.
struct WaterVessel: View {
    let title: String
    let fraction: Double
    var kind: VesselKind = .jar
    var amountText: String?
    var height: CGFloat = 128

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown: Double = 0

    var body: some View {
        let target = Visuals.clamp01(fraction)
        VStack(spacing: Spacing.xs) {
            HStack(alignment: .top, spacing: Spacing.xs) {
                vessel
                    .frame(width: height * 0.72, height: height)
                marks
                    .frame(width: 26, height: height)
            }
            Text(title)
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(2)
                .multilineTextAlignment(.center)
            if let amountText {
                Text(amountText)
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .monospacedDigit()
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(Visuals.vesselSummary(title: title, fraction: target)))
        .onAppear { setLevel(target) }
        .onChange(of: target) { _, newValue in setLevel(newValue) }
    }

    private func setLevel(_ value: Double) {
        if reduceMotion {
            shown = value
        } else {
            withAnimation(.smooth(duration: 0.9)) { shown = value }
        }
    }

    private var vessel: some View {
        let outline = kind.outline
        return TimelineView(.animation(minimumInterval: nil, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : context.date.timeIntervalSinceReferenceDate
            ZStack {
                WaterShape(level: shown, phase: -t / 5 * 2 * .pi, topInset: kind.topInset, amplitude: 3)
                    .fill(Theme.water1.opacity(0.45))
                WaterShape(level: shown, phase: t / 3.2 * 2 * .pi, topInset: kind.topInset, amplitude: 4)
                    .fill(LinearGradient(colors: [Theme.water1, Theme.water2], startPoint: .top, endPoint: .bottom))
                Canvas { gc, size in
                    // Dashed guide lines at the 25/50/75/100 marks.
                    for mark in Visuals.vesselMarks {
                        let y = size.height - CGFloat(mark) * size.height * (1 - kind.topInset)
                        var line = Path()
                        line.move(to: CGPoint(x: 0, y: y))
                        line.addLine(to: CGPoint(x: size.width, y: y))
                        gc.stroke(
                            line,
                            with: .color(Theme.textPrimary.opacity(0.25)),
                            style: StrokeStyle(lineWidth: 1, dash: [3, 4])
                        )
                    }
                }
            }
            .clipShape(outline)
            .background(outline.fill(Theme.card.opacity(0.6)))
            .overlay(outline.stroke(Theme.line.opacity(1), lineWidth: 2))
            .overlay(outline.stroke(Theme.textMuted.opacity(0.35), lineWidth: 1))
        }
    }

    private var marks: some View {
        GeometryReader { geo in
            ForEach(Visuals.vesselMarks, id: \.self) { mark in
                Text("\(Int(mark * 100))")
                    .font(.caption2)
                    .monospacedDigit()
                    .foregroundStyle(Theme.textSecondary)
                    .position(
                        x: 12,
                        y: geo.size.height - CGFloat(mark) * geo.size.height * (1 - kind.topInset)
                    )
            }
        }
    }
}

/// Large percent label for a vessel in a detail sheet.
struct VesselPercentLabel: View {
    let fraction: Double

    var body: some View {
        Text("\(Visuals.percentValue(fraction))%")
            .font(Typo.heroValue)
            .monospacedDigit()
            .foregroundStyle(Theme.textPrimary)
    }
}
