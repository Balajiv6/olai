import SwiftUI

/// Card surface: tinted slate fill under a thin material, 1pt line, 22pt radius, soft shadow.
/// The tinted fill keeps text readable in both themes (no unreadable white block).
/// On iOS 26 and later (built with Xcode 26) it uses Liquid Glass instead.
struct GlassCardModifier: ViewModifier {
    var padding: CGFloat = Spacing.lg

    func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content
                .padding(padding)
                .background(Theme.card.opacity(0.55), in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
                .glassEffect(.regular, in: .rect(cornerRadius: Radius.card))
        } else {
            materialCard(content)
        }
        #else
        materialCard(content)
        #endif
    }

    private func materialCard(_ content: Content) -> some View {
        content
            .padding(padding)
            .background(Theme.card.opacity(0.72), in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: Radius.card, style: .continuous)
                    .strokeBorder(Theme.line, lineWidth: 1)
            )
            .shadow(color: Color.black.opacity(0.25), radius: 14, x: 0, y: 6)
    }
}

extension View {
    func glassCard(padding: CGFloat = Spacing.lg) -> some View {
        modifier(GlassCardModifier(padding: padding))
    }

    /// Frosted tab bar (the native bar floats on iOS 26 by itself).
    func glassTabBar() -> some View {
        self
            .toolbarBackground(.ultraThinMaterial, for: .tabBar)
            .toolbarBackground(.visible, for: .tabBar)
    }

    /// Standard look for every add/edit sheet: detents, grabber, rounded corners, slate material.
    func ppSheet(detents: Set<PresentationDetent> = [.medium, .large]) -> some View {
        self
            .presentationDetents(detents)
            .presentationDragIndicator(.visible)
            .presentationCornerRadius(28)
            .presentationBackground(.regularMaterial)
    }
}

/// Screen background: slate with two blurred accent washes. Only the background ignores the safe area.
struct AppBackground: View {
    var body: some View {
        ZStack {
            Theme.background
            Circle()
                .fill(Theme.brand.opacity(0.16))
                .frame(width: 320, height: 320)
                .blur(radius: 80)
                .offset(x: -140, y: -260)
            Circle()
                .fill(Theme.brandDeep.opacity(0.14))
                .frame(width: 280, height: 280)
                .blur(radius: 90)
                .offset(x: 160, y: 300)
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

/// Circular progress ring with a centre label.
struct ProgressRing: View {
    var progress: Double
    var lineWidth: CGFloat = 10
    var tint: Color = Theme.brand
    var labelColor: Color = Theme.textPrimary

    var body: some View {
        ZStack {
            Circle()
                .stroke(tint.opacity(0.18), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: CGFloat(min(1, max(0, progress))))
                .stroke(
                    tint,
                    style: StrokeStyle(lineWidth: lineWidth, lineCap: .round)
                )
                .rotationEffect(.degrees(-90))
                .animation(.smooth(duration: 0.6), value: progress)
            Text(progress, format: .percent.precision(.fractionLength(0)))
                .font(.system(.footnote, design: .rounded).weight(.semibold))
                .foregroundStyle(labelColor)
                .minimumScaleFactor(0.6)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Progress"))
        .accessibilityValue(Text(progress, format: .percent.precision(.fractionLength(0))))
    }
}

struct EmptyStateView: View {
    let titleText: Text
    let messageText: Text
    let systemImage: String

    init(title: LocalizedStringKey, message: LocalizedStringKey, systemImage: String) {
        self.titleText = Text(title)
        self.messageText = Text(message)
        self.systemImage = systemImage
    }

    /// For text that is already localised at run time (`tr(...)`): shown as is, not looked up again.
    init(verbatimTitle: String, verbatimMessage: String, systemImage: String) {
        self.titleText = Text(verbatim: verbatimTitle)
        self.messageText = Text(verbatim: verbatimMessage)
        self.systemImage = systemImage
    }

    var body: some View {
        VStack(spacing: Spacing.sm) {
            Image(systemName: systemImage)
                .font(.largeTitle)
                .foregroundStyle(Theme.accentText)
                .accessibilityHidden(true)
            titleText
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
            messageText
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(Spacing.xl)
        .glassCard()
        .accessibilityElement(children: .combine)
    }
}

/// Status, category or date label: icon prefix plus text, never colour alone.
struct Chip: View {
    let text: String
    var systemImage: String?
    var tone: Color = Theme.brand

    var body: some View {
        HStack(spacing: Spacing.xs) {
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.caption2.weight(.semibold))
                    .accessibilityHidden(true)
            }
            Text(text)
                .font(Typo.caption.weight(.semibold))
                .lineLimit(1)
        }
        .foregroundStyle(Theme.textPrimary)
        .padding(.horizontal, Spacing.sm)
        .padding(.vertical, Spacing.xs)
        .background(Capsule().fill(tone.opacity(0.18)))
        .overlay(Capsule().strokeBorder(tone.opacity(0.5), lineWidth: 1))
        .accessibilityElement(children: .combine)
    }
}
