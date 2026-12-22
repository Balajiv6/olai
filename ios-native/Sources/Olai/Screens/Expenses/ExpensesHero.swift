import SwiftUI
import OlaiCore

/// One summary for the selected month: Left to save, Income (expands into the income sources),
/// Planned and Actual, with an over/under plan pill. Numbers come from `ExpenseMonths.summarize`.
struct ExpensesHero: View {
    let month: YearMonth
    let summary: RowsSummary
    let incomes: [Income]
    let currency: CurrencyFormatter
    @Binding var incomeOpen: Bool
    let onEditIncome: () -> Void

    private var income: Double { FinanceSummary.totalIncome(incomes) }
    private var left: Double { Rounding.round2(income - summary.effectiveSpent) }

    private enum Tone {
        case over, under, neutral
    }

    private var tone: Tone {
        guard let diff = summary.diff else { return left < 0 ? .over : .neutral }
        if diff > 0 || left < 0 { return .over }
        return .under
    }

    private var toneColor: Color {
        switch tone {
        case .over: return Theme.danger
        case .under: return Theme.success
        case .neutral: return Theme.textMuted
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.md) {
            HStack(spacing: Spacing.sm) {
                Text(MonthFormat.long(month))
                    .font(Typo.caption.weight(.semibold))
                    .foregroundStyle(Theme.textSecondary)
                if summary.hasActuals {
                    Chip(text: L10n.tr("Based on actuals"), systemImage: "checkmark.circle.fill", tone: Theme.success)
                } else {
                    Chip(text: L10n.tr("Based on plan (no actuals yet)"), systemImage: "calendar", tone: Theme.textMuted)
                }
            }

            HStack(alignment: .center, spacing: Spacing.md) {
                VStack(alignment: .leading, spacing: Spacing.xs) {
                    if income > 0 {
                        Text(left >= 0 ? LocalizedStringKey("Left to save") : LocalizedStringKey("Short by"))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                        CountUpText(value: abs(left), currency: currency)
                            .font(Typo.heroValue)
                            .foregroundStyle(left >= 0 ? Theme.textPrimary : Theme.danger)
                            .minimumScaleFactor(0.6)
                            .lineLimit(1)
                    } else {
                        Text("Add income to see what is left")
                            .font(Typo.headline)
                            .foregroundStyle(Theme.textPrimary)
                        Button("Add income") { onEditIncome() }
                            .font(Typo.caption.weight(.semibold))
                            .frame(minHeight: 44, alignment: .leading)
                    }
                    diffPill
                }
                Spacer(minLength: 0)
                if income > 0 {
                    ProgressRing(
                        progress: Visuals.fillFraction(saved: summary.effectiveSpent, target: income),
                        lineWidth: 8,
                        tint: toneColor
                    )
                    .frame(width: 72, height: 72)
                    .accessibilityLabel(Text("Spent of income"))
                }
            }

            Divider().overlay(Theme.line)

            HStack(alignment: .top, spacing: 0) {
                incomeCell
                cellDivider
                cell(title: "Planned", value: summary.planned, caption: nil)
                cellDivider
                if summary.hasActuals {
                    cell(title: "Actual", value: summary.actual, caption: nil)
                } else {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Actual").font(.caption).foregroundStyle(Theme.textSecondary)
                        Text("–").font(.system(.subheadline, design: .rounded).weight(.bold)).foregroundStyle(Theme.textPrimary)
                        Text("Not entered").font(.caption2).foregroundStyle(Theme.textMuted)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, Spacing.sm)
                    .accessibilityElement(children: .combine)
                }
            }

            if incomeOpen {
                incomePanel
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard()
        .overlay(
            RoundedRectangle(cornerRadius: Radius.card, style: .continuous)
                .strokeBorder(toneColor.opacity(0.45), lineWidth: 1.5)
        )
    }

    // MARK: Pieces

    @ViewBuilder
    private var diffPill: some View {
        if let diff = summary.diff {
            if diff > 0 {
                Chip(text: L10n.fmt("Over plan by %@", currency.string(from: diff)), systemImage: "exclamationmark.triangle.fill", tone: Theme.danger)
            } else if diff == 0 {
                Chip(text: L10n.tr("On plan"), systemImage: "checkmark.circle.fill", tone: Theme.success)
            } else {
                Chip(text: L10n.fmt("Under plan by %@", currency.string(from: -diff)), systemImage: "checkmark.circle.fill", tone: Theme.success)
            }
        } else {
            Chip(text: L10n.tr("Planned only"), systemImage: "calendar", tone: Theme.textMuted)
        }
    }

    private var cellDivider: some View {
        Rectangle().fill(Theme.line).frame(width: 1, height: 40)
    }

    private func cell(title: LocalizedStringKey, value: Double, caption: String?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(Theme.textSecondary)
            Text(currency.string(from: value))
                .font(.system(.subheadline, design: .rounded).weight(.bold))
                .monospacedDigit()
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            if let caption {
                Text(caption).font(.caption2).foregroundStyle(Theme.textMuted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, Spacing.sm)
        .accessibilityElement(children: .combine)
    }

    private var incomeCell: some View {
        Button {
            Haptics.selection()
            withAnimation(.smooth(duration: 0.24)) { incomeOpen.toggle() }
        } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text("Income").font(.caption).foregroundStyle(Theme.textSecondary)
                    Image(systemName: "chevron.down")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(Theme.textSecondary)
                        .rotationEffect(.degrees(incomeOpen ? 180 : 0))
                }
                Text(income > 0 ? currency.string(from: income) : "–")
                    .font(.system(.subheadline, design: .rounded).weight(.bold))
                    .monospacedDigit()
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Text(L10n.fmt("%d sources", incomes.count))
                    .font(.caption2)
                    .foregroundStyle(Theme.textMuted)
            }
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text("Show income sources"))
        .accessibilityValue(Text(currency.string(from: income)))
        .accessibilityAddTraits(.isButton)
    }

    private var incomePanel: some View {
        VStack(spacing: 0) {
            if incomes.isEmpty {
                Text("No income yet")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textMuted)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            }
            ForEach(Array(incomes.enumerated()), id: \.offset) { _, source in
                Button { onEditIncome() } label: {
                    HStack(spacing: Spacing.md) {
                        Image(systemName: "banknote.fill")
                            .foregroundStyle(Theme.success)
                            .frame(width: 32, height: 32)
                            .background(RoundedRectangle(cornerRadius: Radius.sm, style: .continuous).fill(Theme.success.opacity(0.15)))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(source.name.isEmpty ? L10n.tr("Income") : source.name)
                                .font(Typo.body)
                                .foregroundStyle(Theme.textPrimary)
                                .lineLimit(1)
                            Text(L10n.fmt(
                                "Salary %@ + benefits %@",
                                currency.string(from: source.salary),
                                currency.string(from: source.monthlyTotal - source.salary)
                            ))
                            .font(Typo.caption)
                            .foregroundStyle(Theme.textSecondary)
                            .lineLimit(1)
                        }
                        Spacer(minLength: Spacing.sm)
                        Text(currency.string(from: source.monthlyTotal))
                            .font(Typo.headline)
                            .monospacedDigit()
                            .foregroundStyle(Theme.textPrimary)
                        Image(systemName: "chevron.right")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Theme.textMuted)
                            .accessibilityHidden(true)
                    }
                    .frame(minHeight: 48)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
                Divider().overlay(Theme.line.opacity(0.6))
            }
            Button { onEditIncome() } label: {
                Label("Add income", systemImage: "plus.circle.fill")
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            }
        }
    }
}
