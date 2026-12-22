import SwiftUI
import OlaiCore

// Small building blocks shared by the Loans, Planner and Fitness screens. They take plain Strings (already
// translated with `tr`) so they never depend on the key lookup of `LocalizedStringKey`.

/// Label + value tile on a glass card.
struct ScreenStat: View {
    let title: String
    let value: String
    var systemImage: String?
    var tint: Color = Theme.brand

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.xs) {
            HStack(spacing: Spacing.xs) {
                if let systemImage {
                    Image(systemName: systemImage)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(tint)
                        .accessibilityHidden(true)
                }
                Text(title)
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Text(value)
                .font(Typo.statValue)
                .monospacedDigit()
                .foregroundStyle(Theme.textPrimary)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard(padding: Spacing.md)
        .accessibilityElement(children: .combine)
    }
}

/// One "label ... value" line. Falls back to two lines for long text and large Dynamic Type.
struct FactRow: View {
    let label: String
    let value: String
    var valueTint: Color = Theme.textPrimary

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline, spacing: Spacing.md) {
                Text(label)
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .lineLimit(1)
                Spacer(minLength: Spacing.sm)
                Text(value)
                    .font(Typo.body.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(valueTint)
                    .lineLimit(1)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(label)
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                Text(value)
                    .font(Typo.body.weight(.semibold))
                    .monospacedDigit()
                    .foregroundStyle(valueTint)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
    }
}

/// A rounded text field background used inside cards and sheets.
struct FieldBox<Content: View>: View {
    let title: String
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.xs) {
            Text(title)
                .font(Typo.caption)
                .foregroundStyle(Theme.textSecondary)
            content()
                .padding(.horizontal, Spacing.md)
                .frame(minHeight: 44)
                .background(Theme.card.opacity(0.7), in: RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        }
    }
}

/// Round icon button with a 44pt hit area (toolbar and card actions).
struct IconAction: View {
    let systemImage: String
    let label: String
    var tint: Color = Theme.accentText
    let action: () -> Void

    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Image(systemName: systemImage)
                .font(.body.weight(.semibold))
                .foregroundStyle(tint)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(label))
    }
}

/// Standard toolbar of a sheet: a Close button.
struct SheetCloseToolbar: ToolbarContent {
    let action: () -> Void

    var body: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) {
            Button(tr("common.close"), action: action)
        }
    }
}
