import SwiftUI
import OlaiCore

/// 12-month overview. Bar = spent share (green within plan, red over plan, hatched when the month is plan only),
/// tick = planned level. Tap a month to select it. Scale is shared so months compare.
struct MonthStrip: View {
    let points: [MonthPoint]
    let income: Double
    let selected: YearMonth
    let formatAmount: (Double) -> String
    let onSelect: (YearMonth) -> Void

    private let barHeight: CGFloat = 36

    var body: some View {
        let scale = ExpenseMonths.stripScale(points, income: income)
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Spacing.xs) {
                    ForEach(points) { point in
                        item(point, scale: scale)
                            .id(point.iso)
                    }
                }
                .padding(.horizontal, Spacing.md)
                .padding(.vertical, Spacing.sm)
            }
            .glassCard(padding: 0)
            .onAppear { center(proxy, animated: false) }
            .onChange(of: selected) { _, _ in center(proxy, animated: true) }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Last 12 months"))
    }

    private func center(_ proxy: ScrollViewProxy, animated: Bool) {
        let target = selected.planKey
        if animated {
            withAnimation(.smooth(duration: 0.3)) { proxy.scrollTo(target, anchor: .center) }
        } else {
            proxy.scrollTo(target, anchor: .center)
        }
    }

    private func item(_ point: MonthPoint, scale: Double) -> some View {
        let isSelected = point.yearMonth == selected
        let fractions = ExpenseMonths.barFractions(point, scale: scale)
        let over = (point.diff ?? 0) > 0
        let plannedOnly = ExpenseMonths.plannedLabel(point) != .actual
        let fill: Color = over ? Theme.danger : Theme.success
        let showYear = point.yearMonth.month == 1 || point.id == points.first?.id

        return Button {
            Haptics.selection()
            onSelect(point.yearMonth)
        } label: {
            VStack(spacing: 4) {
                VStack(spacing: 0) {
                    Text(MonthFormat.short(point.yearMonth))
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(isSelected ? Theme.textPrimary : Theme.textMuted)
                    Text(showYear ? MonthFormat.yearSuffix(point.yearMonth) : " ")
                        .font(.system(size: 10))
                        .foregroundStyle(Theme.textMuted)
                }
                ZStack(alignment: .bottom) {
                    RoundedRectangle(cornerRadius: 4, style: .continuous)
                        .fill(Theme.line.opacity(0.5))
                    if plannedOnly {
                        RoundedRectangle(cornerRadius: 4, style: .continuous)
                            .fill(Theme.textMuted.opacity(0.18))
                            .overlay(HatchShape().stroke(Theme.textMuted.opacity(0.6), lineWidth: 1).clipShape(RoundedRectangle(cornerRadius: 4, style: .continuous)))
                            .frame(height: max(2, barHeight * CGFloat(fractions.spent)))
                    } else {
                        RoundedRectangle(cornerRadius: 4, style: .continuous)
                            .fill(isSelected ? Theme.brand : fill)
                            .frame(height: max(2, barHeight * CGFloat(fractions.spent)))
                    }
                    Rectangle()
                        .fill(Theme.textPrimary)
                        .frame(height: 2)
                        .offset(y: -barHeight * CGFloat(fractions.planned) + 1)
                }
                .frame(width: 28, height: barHeight)
                Circle()
                    .fill(point.isFuture ? Theme.textMuted : Color.clear)
                    .frame(width: 4, height: 4)
            }
            .frame(width: 48, height: 76)
            .background(
                RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                    .fill(isSelected ? Theme.brand.opacity(0.18) : Color.clear)
            )
            .overlay(
                RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
                    .strokeBorder(isSelected ? Theme.brand : Color.clear, lineWidth: 1.5)
            )
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(label(point, over: over, plannedOnly: plannedOnly)))
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }

    private func label(_ point: MonthPoint, over: Bool, plannedOnly: Bool) -> String {
        var text = L10n.fmt(
            "%@: spent %@ of %@ income",
            MonthFormat.long(point.yearMonth),
            formatAmount(point.spent),
            formatAmount(income)
        )
        if plannedOnly {
            text += ", " + L10n.tr("planned only")
        } else if over {
            text += ", " + L10n.tr("over plan")
        }
        return text
    }
}

private struct HatchShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        var x = -rect.height
        while x < rect.width {
            path.move(to: CGPoint(x: x, y: rect.height))
            path.addLine(to: CGPoint(x: x + rect.height, y: 0))
            x += 6
        }
        return path
    }
}
