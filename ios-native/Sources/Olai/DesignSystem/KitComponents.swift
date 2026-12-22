import SwiftUI
import UIKit
import OlaiCore

// Shared UI kit used by every screen. Signatures are documented in ios-native/UI_KIT.md: keep them stable.

// MARK: - GlassCard

/// Card container. Same surface as the `.glassCard()` modifier, as a view.
struct GlassCard<Content: View>: View {
    var padding: CGFloat
    let content: Content

    init(padding: CGFloat = Spacing.lg, @ViewBuilder content: () -> Content) {
        self.padding = padding
        self.content = content()
    }

    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .glassCard(padding: padding)
    }
}

// MARK: - GlassHeader

/// Page header: title (and optional subtitle) at the start, an action slot at the end. Not a card.
struct GlassHeader<Trailing: View>: View {
    let titleText: Text
    var subtitle: String?
    let trailing: Trailing

    init(title: LocalizedStringKey, subtitle: String? = nil, @ViewBuilder trailing: () -> Trailing) {
        self.titleText = Text(title)
        self.subtitle = subtitle
        self.trailing = trailing()
    }

    /// For a title that is already localised at run time (`tr(...)`): shown as is.
    init(verbatimTitle: String, subtitle: String? = nil, @ViewBuilder trailing: () -> Trailing) {
        self.titleText = Text(verbatim: verbatimTitle)
        self.subtitle = subtitle
        self.trailing = trailing()
    }

    var body: some View {
        HStack(alignment: .center, spacing: Spacing.md) {
            VStack(alignment: .leading, spacing: 2) {
                titleText
                    .font(Typo.title)
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .accessibilityAddTraits(.isHeader)
                if let subtitle, !subtitle.isEmpty {
                    Text(subtitle)
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                        .lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
        .padding(.vertical, Spacing.xs)
    }
}

extension GlassHeader where Trailing == EmptyView {
    init(title: LocalizedStringKey, subtitle: String? = nil) {
        self.init(title: title, subtitle: subtitle, trailing: { EmptyView() })
    }
}

/// 44pt round icon button for header actions. `prominent` = filled with the accent gradient.
struct HeaderIconButton: View {
    let systemImage: String
    let labelText: Text
    var prominent: Bool = false
    let action: () -> Void

    init(systemImage: String, label: LocalizedStringKey, prominent: Bool = false, action: @escaping () -> Void) {
        self.systemImage = systemImage
        self.labelText = Text(label)
        self.prominent = prominent
        self.action = action
    }

    /// For a label that is already localised at run time (`tr(...)`): used as is.
    init(systemImage: String, verbatimLabel: String, prominent: Bool = false, action: @escaping () -> Void) {
        self.systemImage = systemImage
        self.labelText = Text(verbatim: verbatimLabel)
        self.prominent = prominent
        self.action = action
    }

    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            HeaderIconLabel(systemImage: systemImage, prominent: prominent)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(labelText)
    }
}

/// The round 44pt icon used by `HeaderIconButton`; also usable as the label of a `Menu` in a header.
struct HeaderIconLabel: View {
    let systemImage: String
    var prominent: Bool = false

    var body: some View {
        Image(systemName: systemImage)
            .font(.body.weight(.semibold))
            .foregroundStyle(prominent ? Theme.onAccent : Theme.accentText)
            .frame(width: 44, height: 44)
            .background {
                if prominent {
                    Circle().fill(Theme.brandGradient)
                } else {
                    Circle().fill(.ultraThinMaterial)
                }
            }
            .overlay(Circle().strokeBorder(prominent ? Color.white.opacity(0.3) : Theme.line, lineWidth: 1))
    }
}

// MARK: - SlimBar

/// Planned-vs-actual bar. Fill = actual (green), the part beyond the plan is red, a tick marks the plan.
/// No actual (nil) = dashed outline with only the tick ("not entered").
struct SlimBar: View {
    let planned: Double
    let actual: Double?
    var height: CGFloat = 6
    var label: String = ""

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let scale = max(planned, actual ?? 0, 1)
        let plannedShare = CGFloat(Visuals.clamp01(planned / scale))
        GeometryReader { geo in
            let width = geo.size.width
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.line)
                if let actual {
                    let within = min(actual, planned)
                    Capsule()
                        .fill(Theme.success)
                        .frame(width: width * CGFloat(Visuals.clamp01(within / scale)))
                    if actual > planned {
                        Capsule()
                            .fill(Theme.danger)
                            .frame(width: width * CGFloat(Visuals.clamp01((actual - planned) / scale)))
                            .offset(x: width * plannedShare)
                    }
                } else {
                    Capsule()
                        .strokeBorder(Theme.textMuted.opacity(0.6), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                }
                Rectangle()
                    .fill(Theme.textPrimary)
                    .frame(width: 2, height: height + 4)
                    .offset(x: max(0, width * plannedShare - 1))
            }
            .animation(reduceMotion ? nil : .smooth(duration: 0.4), value: actual)
        }
        .frame(height: height + 4)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(label))
    }
}

/// Plain 0...1 progress bar with an accent or status colour.
struct SlimFractionBar: View {
    let fraction: Double
    var tint: Color = Theme.brand
    var height: CGFloat = 6

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.line)
                Capsule()
                    .fill(tint)
                    .frame(width: geo.size.width * CGFloat(Visuals.clamp01(fraction)))
            }
            .animation(reduceMotion ? nil : .smooth(duration: 0.4), value: fraction)
        }
        .frame(height: height)
        .accessibilityHidden(true)
    }
}

// MARK: - StatChip

/// Small metric pill: icon, value and a muted label.
struct StatChip: View {
    let label: String
    let value: String
    var systemImage: String?
    var tint: Color = Theme.brand

    var body: some View {
        HStack(spacing: Spacing.xs) {
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(tint)
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(value)
                    .font(.system(.subheadline, design: .rounded).weight(.bold))
                    .monospacedDigit()
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Text(label)
                    .font(.caption2)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
            }
        }
        .padding(.horizontal, Spacing.md)
        .padding(.vertical, Spacing.sm)
        .background(RoundedRectangle(cornerRadius: Radius.md, style: .continuous).fill(tint.opacity(0.12)))
        .overlay(RoundedRectangle(cornerRadius: Radius.md, style: .continuous).strokeBorder(tint.opacity(0.35), lineWidth: 1))
        .accessibilityElement(children: .combine)
    }
}

// MARK: - ResponsiveSheet

/// Standard sheet wrapper: navigation bar with title and a close button, detents, grabber, slate material.
/// Use as the root of a `.sheet { }` closure.
struct ResponsiveSheet<Content: View>: View {
    let title: LocalizedStringKey
    var detents: Set<PresentationDetent>
    let content: Content

    @Environment(\.dismiss) private var dismiss

    init(
        title: LocalizedStringKey,
        detents: Set<PresentationDetent> = [.medium, .large],
        @ViewBuilder content: () -> Content
    ) {
        self.title = title
        self.detents = detents
        self.content = content()
    }

    var body: some View {
        NavigationStack {
            content
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button {
                            dismiss()
                        } label: {
                            Image(systemName: "xmark")
                        }
                        .accessibilityLabel(Text("Close"))
                    }
                }
        }
        .ppSheet(detents: detents)
    }
}

// MARK: - CountUpText

/// Text that counts up to `value` (smoothly retargets on change). Shows the final value at once when
/// Reduce Motion is on, and always exposes the final value to VoiceOver.
struct CountUpText: View {
    let value: Double
    let format: (Double) -> String
    var duration: Double = 0.6

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown: Double = 0

    init(value: Double, duration: Double = 0.6, format: @escaping (Double) -> String) {
        self.value = value
        self.duration = duration
        self.format = format
    }

    init(value: Double, currency: CurrencyFormatter, duration: Double = 0.6) {
        self.value = value
        self.duration = duration
        self.format = { currency.string(from: $0) }
    }

    var body: some View {
        CountingText(value: shown, format: format)
            .monospacedDigit()
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(format(value)))
            .onAppear { move(to: value) }
            .onChange(of: value) { _, newValue in move(to: newValue) }
    }

    private func move(to target: Double) {
        if reduceMotion {
            shown = target
        } else {
            withAnimation(.easeOut(duration: duration)) { shown = target }
        }
    }
}

/// Interpolates its number while a SwiftUI animation runs.
private struct CountingText: View, Animatable {
    var value: Double
    let format: (Double) -> String

    var animatableData: Double {
        get { value }
        set { value = newValue }
    }

    var body: some View {
        Text(format(value))
    }
}

// MARK: - Small helpers

/// 12pt muted section label.
struct SectionLabel: View {
    let text: LocalizedStringKey

    init(_ text: LocalizedStringKey) {
        self.text = text
    }

    var body: some View {
        Text(text)
            .font(Typo.caption.weight(.semibold))
            .foregroundStyle(Theme.textSecondary)
            .textCase(.uppercase)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Profile photo (from the backup) or initials on the accent gradient.
struct AvatarButton: View {
    let name: String
    let pictureBase64: String?
    var size: CGFloat = 40
    let action: () -> Void

    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            avatar
                .frame(width: size, height: size)
                .clipShape(Circle())
                .overlay(Circle().strokeBorder(Color.white.opacity(0.3), lineWidth: 1))
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Open menu"))
    }

    @ViewBuilder
    private var avatar: some View {
        if let image = decodedImage {
            Image(uiImage: image)
                .resizable()
                .scaledToFill()
        } else {
            ZStack {
                Theme.brandGradient
                Text(initials)
                    .font(.system(.subheadline, design: .rounded).weight(.bold))
                    .foregroundStyle(Theme.onAccent)
            }
        }
    }

    private var initials: String {
        let first = name.trimmingCharacters(in: .whitespaces).first
        return first.map { String($0).uppercased() } ?? "M"
    }

    private var decodedImage: UIImage? {
        guard var text = pictureBase64, !text.isEmpty else { return nil }
        // The web app stores a data URL ("data:image/png;base64,....").
        if let comma = text.firstIndex(of: ","), text.hasPrefix("data:") {
            text = String(text[text.index(after: comma)...])
        }
        guard let data = Data(base64Encoded: text, options: .ignoreUnknownCharacters) else { return nil }
        return UIImage(data: data)
    }
}

// MARK: - Money bag

enum MoneyBagState {
    case under
    case over
    case none
}

private struct SackShape: Shape {
    func path(in rect: CGRect) -> Path {
        let w = rect.width
        let h = rect.height
        func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + w * x, y: rect.minY + h * y)
        }
        var p = Path()
        p.move(to: pt(0.40, 0.24))
        p.addLine(to: pt(0.60, 0.24))
        p.addCurve(to: pt(0.88, 0.72), control1: pt(0.62, 0.42), control2: pt(0.90, 0.50))
        p.addCurve(to: pt(0.50, 0.96), control1: pt(0.86, 0.92), control2: pt(0.68, 0.96))
        p.addCurve(to: pt(0.12, 0.72), control1: pt(0.32, 0.96), control2: pt(0.14, 0.92))
        p.addCurve(to: pt(0.40, 0.24), control1: pt(0.10, 0.50), control2: pt(0.38, 0.42))
        p.closeSubpath()
        return p
    }
}

/// Dashboard Budget tile visual: a sack of money. Under = calm accent bag, over = red outline with coins
/// dropping out (still when Reduce Motion is on; the over state keeps its red outline and badge), none = dashed.
struct MoneyBag: View {
    let state: MoneyBagState
    var size: CGFloat = 64
    var label: String

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var wobble: Double = 0
    @State private var drop = false

    var body: some View {
        ZStack {
            sack
                .rotationEffect(.degrees(wobble), anchor: .bottom)
            if state == .over {
                coins
                Image(systemName: "exclamationmark.circle.fill")
                    .font(.system(size: size * 0.28, weight: .bold))
                    .foregroundStyle(Theme.danger)
                    .background(Circle().fill(Theme.card))
                    .offset(x: size * 0.30, y: -size * 0.30)
            }
        }
        .frame(width: size, height: size)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(label))
        .onAppear { startMotion() }
    }

    @ViewBuilder
    private var sack: some View {
        switch state {
        case .under:
            ZStack {
                SackShape().fill(Theme.brandGradient)
                Capsule().fill(Theme.brandDeep).frame(width: size * 0.26, height: size * 0.08).offset(y: -size * 0.27)
                coinGlyph
            }
        case .over:
            ZStack {
                SackShape().fill(Theme.danger.opacity(0.16))
                SackShape().stroke(Theme.danger, lineWidth: 2.5)
                Capsule().fill(Theme.danger).frame(width: size * 0.26, height: size * 0.08).offset(y: -size * 0.27)
                coinGlyph
            }
            .scaleEffect(1.06)
        case .none:
            SackShape().stroke(Theme.textMuted, style: StrokeStyle(lineWidth: 2, dash: [4, 4]))
        }
    }

    private var coinGlyph: some View {
        ZStack {
            Circle().strokeBorder(Theme.onAccent.opacity(state == .over ? 0.0 : 0.9), lineWidth: 2)
                .frame(width: size * 0.34, height: size * 0.34)
            Rectangle().fill(Theme.onAccent.opacity(state == .over ? 0.0 : 0.9))
                .frame(width: 2, height: size * 0.18)
            if state == .over {
                Circle().strokeBorder(Theme.danger, lineWidth: 2)
                    .frame(width: size * 0.34, height: size * 0.34)
                Rectangle().fill(Theme.danger).frame(width: 2, height: size * 0.18)
            }
        }
        .offset(y: size * 0.14)
    }

    private var coins: some View {
        ZStack {
            ForEach(0..<3, id: \.self) { index in
                Circle()
                    .fill(Theme.warning)
                    .overlay(Circle().strokeBorder(Color.white.opacity(0.5), lineWidth: 1))
                    .frame(width: size * 0.16, height: size * 0.16)
                    .offset(
                        x: CGFloat(index - 1) * size * 0.16,
                        y: reduceMotion ? size * 0.40 : (drop ? size * 0.46 : -size * 0.18)
                    )
                    .opacity(reduceMotion ? 1 : (drop ? 0.0 : 1))
                    .animation(
                        reduceMotion ? nil : .easeIn(duration: 1.2).delay(Double(index) * 0.3).repeatCount(3, autoreverses: false),
                        value: drop
                    )
            }
        }
    }

    private func startMotion() {
        guard !reduceMotion else { return }
        if state == .over {
            drop = true
            withAnimation(.easeInOut(duration: 0.4).repeatCount(6, autoreverses: true)) { wobble = 3 }
        } else if state == .under {
            wobble = -2
            withAnimation(.easeOut(duration: 0.4)) { wobble = 0 }
        }
    }
}

/// Tiny jar for a goal (static water, no waves) used on dashboard tiles.
struct MiniJar: View {
    let fraction: Double
    var size: CGFloat = 44

    var body: some View {
        let outline = VesselKind.jar.outline
        ZStack {
            WaterShape(level: Visuals.clamp01(fraction), phase: 0, topInset: VesselKind.jar.topInset, amplitude: 1.5)
                .fill(LinearGradient(colors: [Theme.water1, Theme.water2], startPoint: .top, endPoint: .bottom))
        }
        .clipShape(outline)
        .background(outline.fill(Theme.card.opacity(0.6)))
        .overlay(outline.stroke(Theme.textMuted.opacity(0.5), lineWidth: 1.5))
        .frame(width: size * 0.8, height: size)
        .accessibilityHidden(true)
    }
}

/// Small progress ring without a label (dashboard steps tile).
struct MiniRing: View {
    let fraction: Double
    var size: CGFloat = 56
    var lineWidth: CGFloat = 7
    var tint: Color = Theme.success
    var systemImage: String = "figure.walk"

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown: Double = 0

    var body: some View {
        ZStack {
            Circle().stroke(tint.opacity(0.2), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: CGFloat(Visuals.clamp01(shown)))
                .stroke(tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Image(systemName: systemImage)
                .font(.system(size: size * 0.3, weight: .semibold))
                .foregroundStyle(tint)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
        .onAppear { move() }
        .onChange(of: fraction) { _, _ in move() }
    }

    private func move() {
        if reduceMotion {
            shown = fraction
        } else {
            withAnimation(.easeOut(duration: 0.6)) { shown = fraction }
        }
    }
}

// MARK: - Group tokens

/// Maps the design-token names stored in `ExpenseGroup.color` / `.icon` to SwiftUI values.
enum GroupStyle {
    static func color(_ token: String) -> Color {
        switch token {
        case "a": return Theme.brand
        case "ok": return Theme.success
        case "warn": return Theme.warning
        case "bad": return Theme.danger
        case "info": return Color(hex: 0x38BDF8)
        default: return Theme.textMuted
        }
    }

    static func symbol(_ token: String) -> String {
        switch token {
        case "home": return "house.fill"
        case "card": return "creditcard.fill"
        case "bank": return "building.columns.fill"
        case "heart": return "heart.fill"
        case "shopping": return "cart.fill"
        case "car": return "car.fill"
        case "medical": return "cross.case.fill"
        case "book": return "book.fill"
        case "gift": return "gift.fill"
        default: return "wallet.pass.fill"
        }
    }

    static let colorTokens: [String] = ["a", "ok", "warn", "bad", "info", "neutral"]
    static let iconTokens: [String] = ["home", "card", "bank", "heart", "shopping", "car", "medical", "book", "gift", "wallet"]
}
