import SwiftUI
import UIKit

/// Filled brand-gradient capsule. One per screen.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Typo.headline)
            .foregroundStyle(Theme.onAccent)
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.horizontal, Spacing.lg)
            .background(Theme.brandGradient, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.white.opacity(0.3), lineWidth: 1))
            .shadow(color: Theme.brandDeep.opacity(0.35), radius: 10, x: 0, y: 6)
            .opacity(isEnabled ? 1 : 0.5)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

/// Quiet glass capsule for secondary actions.
struct SecondaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(Typo.headline)
            .foregroundStyle(Theme.accentText)
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.horizontal, Spacing.lg)
            .background(.ultraThinMaterial, in: Capsule())
            .overlay(Capsule().strokeBorder(Theme.line, lineWidth: 1))
            .opacity(isEnabled ? 1 : 0.5)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

/// Whole-card button: scales to 0.98 on press with a soft haptic. Minimum height 64.
struct PressableCardStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(minHeight: 64)
            .contentShape(Rectangle())
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.smooth(duration: 0.2), value: configuration.isPressed)
            .onChange(of: configuration.isPressed) { _, pressed in
                if pressed { Haptics.soft() }
            }
    }
}

extension ButtonStyle where Self == PressableCardStyle {
    static var pressableCard: PressableCardStyle { PressableCardStyle() }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    static var primary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension ButtonStyle where Self == SecondaryButtonStyle {
    static var secondary: SecondaryButtonStyle { SecondaryButtonStyle() }
}

/// Haptic feedback. Callable from anywhere; the UIKit generators are always driven on the main thread.
enum Haptics {
    static func tap() {
        onMain { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    }

    static func soft() {
        onMain { UIImpactFeedbackGenerator(style: .soft).impactOccurred() }
    }

    /// Light tick for tab, segment and palette changes.
    static func selection() {
        onMain { UISelectionFeedbackGenerator().selectionChanged() }
    }

    static func success() {
        onMain { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    }

    static func warning() {
        onMain { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
    }

    static func error() {
        onMain { UINotificationFeedbackGenerator().notificationOccurred(.error) }
    }

    private static func onMain(_ work: @escaping @MainActor @Sendable () -> Void) {
        if Thread.isMainThread {
            MainActor.assumeIsolated { work() }
        } else {
            Task { @MainActor in work() }
        }
    }
}
