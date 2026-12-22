import SwiftUI
import OlaiCore

/// One month as a small jar: water level = saved / planned, number = planned total, caption = status.
/// State is never colour alone: border style, caption icon and words all change.
struct MonthJarTile: View {
    let cell: MonthCell
    /// Spoken description of the month, for VoiceOver.
    let spoken: String

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown: Double = 0

    private var month: YearMonth? { YearMonth(planKey: cell.ym) }

    private var kind: PlanStatusKind { cell.status.kind }

    private var borderColor: Color {
        switch kind {
        case .onPlan, .ahead, .completed: return Theme.success.opacity(0.6)
        case .behind: return Theme.danger
        case .toGo: return Theme.brand
        case .planned, .none: return Theme.line
        }
    }

    private var borderStyle: StrokeStyle {
        switch kind {
        case .planned: return StrokeStyle(lineWidth: 1, dash: [4, 3])
        case .none: return StrokeStyle(lineWidth: 1, dash: [1, 3])
        case .behind: return StrokeStyle(lineWidth: 1.5)
        case .toGo: return StrokeStyle(lineWidth: 2)
        default: return StrokeStyle(lineWidth: 1)
        }
    }

    var body: some View {
        let caption = SavingsText.caption(cell.status, compact: { MonthFormat.compact($0) })
        VStack(spacing: 2) {
            HStack(spacing: 2) {
                Text(month.map { MonthFormat.short($0) } ?? cell.ym)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(cell.relation == .current ? Theme.textPrimary : Theme.textMuted)
                if cell.showYear, let month {
                    Text(MonthFormat.yearSuffix(month))
                        .font(.system(size: 10))
                        .foregroundStyle(Theme.textMuted)
                }
                if cell.relation == .current {
                    Circle().fill(Theme.brand).frame(width: 5, height: 5)
                }
            }
            Spacer(minLength: 0)
            Text(cell.planned > 0 ? MonthFormat.compact(cell.planned) : "-")
                .font(.system(.body, design: .rounded).weight(.bold))
                .monospacedDigit()
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            HStack(spacing: 2) {
                if !caption.symbol.isEmpty {
                    Image(systemName: caption.symbol).font(.system(size: 9, weight: .bold))
                }
                Text(caption.text)
                    .font(.system(size: 11, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
            }
            .foregroundStyle(kind == .behind ? Theme.danger : Theme.textSecondary)
            .frame(minHeight: 14)
        }
        .padding(.horizontal, 4)
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity, minHeight: 92)
        .background(alignment: .bottom) { water }
        .background(RoundedRectangle(cornerRadius: Radius.md, style: .continuous).fill(Theme.card.opacity(0.6)))
        .clipShape(RoundedRectangle(cornerRadius: Radius.md, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                .strokeBorder(borderColor, style: borderStyle)
        )
        .overlay(alignment: .topTrailing) {
            if cell.overflow && cell.planned > 0 {
                Image(systemName: "plus.circle.fill")
                    .font(.caption)
                    .foregroundStyle(Theme.success)
                    .padding(4)
                    .accessibilityHidden(true)
            }
        }
        .opacity(kind == .none ? 0.7 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(spoken))
        .accessibilityAddTraits(cell.relation == .current ? [.isButton, .isSelected] : [.isButton])
        .onAppear { move() }
        .onChange(of: cell.fill) { _, _ in move() }
    }

    private var water: some View {
        GeometryReader { geo in
            Rectangle()
                .fill(LinearGradient(colors: [Theme.water1.opacity(0.55), Theme.water2.opacity(0.55)], startPoint: .top, endPoint: .bottom))
                .frame(height: geo.size.height * CGFloat(Visuals.clamp01(shown)))
                .overlay(alignment: .top) {
                    Rectangle().fill(Color.white.opacity(0.35)).frame(height: 2)
                }
                .frame(maxHeight: .infinity, alignment: .bottom)
        }
        .accessibilityHidden(true)
    }

    private func move() {
        if reduceMotion {
            shown = cell.fill
        } else {
            withAnimation(.easeOut(duration: 0.6)) { shown = cell.fill }
        }
    }
}

/// The month plan grid (16 months, pageable by 12).
struct MonthPlanGrid: View {
    let cells: [MonthCell]
    let rangeLabel: String
    let canGoEarlier: Bool
    let canGoLater: Bool
    let showToday: Bool
    let amountsNote: String
    let spoken: (MonthCell) -> String
    let onSelect: (MonthCell) -> Void
    let onEarlier: () -> Void
    let onLater: () -> Void
    let onToday: () -> Void

    private let columns = [GridItem(.adaptive(minimum: 76), spacing: Spacing.sm)]

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            HStack(spacing: Spacing.sm) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Monthly plan")
                        .font(Typo.headline)
                        .foregroundStyle(Theme.textPrimary)
                        .accessibilityAddTraits(.isHeader)
                    Text(rangeLabel)
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
                Spacer(minLength: 0)
                if showToday {
                    Button("This month") { onToday() }
                        .font(Typo.caption.weight(.semibold))
                        .frame(minHeight: 44)
                }
                Button { onEarlier() } label: {
                    Image(systemName: "chevron.left").frame(width: 44, height: 44)
                }
                .disabled(!canGoEarlier)
                .accessibilityLabel(Text("Earlier months"))
                Button { onLater() } label: {
                    Image(systemName: "chevron.right").frame(width: 44, height: 44)
                }
                .disabled(!canGoLater)
                .accessibilityLabel(Text("Later months"))
            }
            .buttonStyle(.borderless)

            Text(amountsNote)
                .font(Typo.caption)
                .foregroundStyle(Theme.textMuted)

            LazyVGrid(columns: columns, spacing: Spacing.sm) {
                ForEach(cells) { cell in
                    Button {
                        Haptics.tap()
                        onSelect(cell)
                    } label: {
                        MonthJarTile(cell: cell, spoken: spoken(cell))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard()
    }
}
