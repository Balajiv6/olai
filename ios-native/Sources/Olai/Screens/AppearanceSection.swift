import SwiftUI
import OlaiCore

/// Settings > Appearance: Dark / Light / System and the eight accent palettes. Both choices persist.
@MainActor
struct AppearanceSection: View {
    @Environment(ThemeSettings.self) private var theme

    private let columns = Array(repeating: GridItem(.flexible(), spacing: Spacing.sm), count: 4)

    var body: some View {
        @Bindable var theme = theme

        Section {
            Picker("Mode", selection: $theme.mode) {
                Text("Dark").tag(ThemeMode.dark)
                Text("Light").tag(ThemeMode.light)
                Text("Auto").tag(ThemeMode.system)
            }
            .pickerStyle(.segmented)
            .sensoryFeedback(.selection, trigger: theme.mode)
            .accessibilityLabel(Text("Appearance mode"))

            LazyVGrid(columns: columns, spacing: Spacing.sm) {
                ForEach(ThemePalette.all) { palette in
                    PaletteSwatch(palette: palette, isSelected: palette.id == theme.paletteID) {
                        Haptics.selection()
                        theme.paletteID = palette.id
                    }
                }
            }
            .padding(.vertical, Spacing.xs)
        } header: {
            Text("Appearance")
        } footer: {
            Text("Dark is the default. Auto follows the system setting.")
        }
        .listRowBackground(Theme.card.opacity(0.85))
    }
}

private struct PaletteSwatch: View {
    let palette: ThemePalette
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: Spacing.xs) {
                ZStack {
                    Circle()
                        .fill(LinearGradient(
                            colors: [Color(hex: palette.accent), Color(hex: palette.accent2)],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        ))
                        .frame(width: 40, height: 40)
                    if isSelected {
                        Image(systemName: "checkmark")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(Color(hex: palette.readableOnAccent))
                            .accessibilityHidden(true)
                    }
                }
                .overlay(
                    Circle()
                        .strokeBorder(isSelected ? Theme.textPrimary : Color.clear, lineWidth: 2)
                        .frame(width: 48, height: 48)
                )
                Text(palette.name)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, minHeight: 64)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(palette.name))
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
    }
}
