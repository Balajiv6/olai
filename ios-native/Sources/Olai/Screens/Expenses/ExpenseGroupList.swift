import SwiftUI
import OlaiCore

/// The category panel: group header rows (worst first) that expand into thin expense rows.
/// Status is the four-state model from OlaiCore (Over by / Overdue / Not entered / On track).
@MainActor
struct ExpenseGroupList: View {
    @Environment(AppStore.self) private var store

    @Binding var region: RegionFilter
    @Binding var attentionOnly: Bool
    var focusGroupId: String?
    let onEdit: (String) -> Void
    let onAdd: () -> Void
    let onOrganise: () -> Void

    /// Groups the user flipped relative to their default open/closed state.
    @State private var toggled: Set<String> = []

    var body: some View {
        let allGroups = store.groupRows(region: region)
        let attentionCount = allGroups.reduce(0) { $0 + $1.status.attention }
        let visible = attentionOnly
            ? allGroups.filter { $0.status.attention > 0 }
            : allGroups
        let rowCount = allGroups.reduce(0) { $0 + $1.rows.count }

        VStack(alignment: .leading, spacing: 0) {
            panelHeader(count: rowCount, attentionCount: attentionCount)

            if region != .all {
                regionTotal(allGroups)
            }

            if store.needsOrganise {
                organiseBanner
            }

            if rowCount == 0 {
                emptyState
            } else {
                hint(allGroups)
                ForEach(visible) { group in
                    GroupSection(
                        group: group,
                        isOpen: isOpen(group, groupCount: visible.count),
                        attentionOnly: attentionOnly,
                        onToggle: { toggle(group, groupCount: visible.count) },
                        onEdit: onEdit
                    )
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard(padding: 0)
        .onChange(of: attentionCount) { _, newValue in
            if newValue == 0 { attentionOnly = false }
        }
    }

    // MARK: Open state

    private func defaultOpen(_ group: GroupRow, groupCount: Int) -> Bool {
        group.status.attention > 0 || groupCount == 1 || group.group.id == focusGroupId
    }

    private func isOpen(_ group: GroupRow, groupCount: Int) -> Bool {
        defaultOpen(group, groupCount: groupCount) != toggled.contains(group.id)
    }

    private func toggle(_ group: GroupRow, groupCount: Int) {
        Haptics.selection()
        withAnimation(.smooth(duration: 0.24)) {
            if toggled.contains(group.id) {
                toggled.remove(group.id)
            } else {
                toggled.insert(group.id)
            }
        }
    }

    // MARK: Pieces

    private func panelHeader(count: Int, attentionCount: Int) -> some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            HStack(spacing: Spacing.sm) {
                Text("Categories")
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
                    .accessibilityAddTraits(.isHeader)
                Text("\(count)")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textMuted)
                Spacer(minLength: 0)
                if attentionCount > 0 {
                    Button {
                        Haptics.selection()
                        attentionOnly.toggle()
                    } label: {
                        Chip(
                            text: L10n.fmt("Needs attention (%d)", attentionCount),
                            systemImage: attentionOnly ? "line.3.horizontal.decrease.circle.fill" : "exclamationmark.triangle.fill",
                            tone: Theme.danger
                        )
                        .frame(minHeight: 44)
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(attentionOnly ? [.isSelected] : [])
                }
            }

            if store.settings.regions.count >= 2 {
                Picker("Region", selection: $region) {
                    Text("All").tag(RegionFilter.all)
                    Text(store.settings.regions[0].name).tag(RegionFilter.region1)
                    Text(store.settings.regions[1].name).tag(RegionFilter.region2)
                }
                .pickerStyle(.segmented)
                .sensoryFeedback(.selection, trigger: region)
            }
        }
        .padding(.horizontal, Spacing.lg)
        .padding(.top, Spacing.md)
        .padding(.bottom, Spacing.sm)
    }

    private func regionTotal(_ groups: [GroupRow]) -> some View {
        let planned = groups.reduce(0) { $0 + $1.planned }
        let actual = groups.reduce(0) { $0 + $1.actual }
        let name: String
        switch region {
        case .region1: name = store.settings.regions.first?.name ?? ""
        case .region2: name = store.settings.regions.count > 1 ? store.settings.regions[1].name : ""
        case .all: name = ""
        }
        return Text(L10n.fmt("%@: planned %@, actual %@", name, store.currency.string(from: planned), store.currency.string(from: actual)))
            .font(Typo.caption)
            .foregroundStyle(Theme.textSecondary)
            .padding(.horizontal, Spacing.lg)
            .padding(.bottom, Spacing.sm)
    }

    private var organiseBanner: some View {
        HStack(spacing: Spacing.md) {
            Image(systemName: "square.grid.2x2.fill")
                .foregroundStyle(Theme.accentText)
                .accessibilityHidden(true)
            Text("Sort your expenses into groups to see what needs attention.")
                .font(Typo.caption)
                .foregroundStyle(Theme.textPrimary)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button("Organise") { onOrganise() }
                .font(Typo.caption.weight(.bold))
                .frame(minWidth: 44, minHeight: 44)
        }
        .padding(.horizontal, Spacing.lg)
        .frame(minHeight: 56)
        .background(Theme.brand.opacity(0.10))
    }

    private var emptyState: some View {
        VStack(spacing: Spacing.sm) {
            Image(systemName: "wallet.pass.fill")
                .font(.largeTitle)
                .foregroundStyle(Theme.accentText)
                .accessibilityHidden(true)
            Text(region == .all ? "No expenses yet" : "Nothing in this region")
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
            if region == .all {
                Text("Add what you plan to spend, then fill in the actual amount as you go.")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .multilineTextAlignment(.center)
                Button("Add expense") { onAdd() }
                    .buttonStyle(.primary)
                    .padding(.horizontal, Spacing.xl)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(Spacing.xl)
    }

    @ViewBuilder
    private func hint(_ groups: [GroupRow]) -> some View {
        let anyActual = groups.contains { $0.hasActuals }
        let isFuture = store.selectedMonth > store.currentMonth
        if isFuture {
            hintRow(L10n.tr("Future month: plan only."))
        } else if !anyActual {
            hintRow(L10n.fmt("No actuals entered for %@ yet. Tap a category to add one.", MonthFormat.long(store.selectedMonth)))
        }
    }

    private func hintRow(_ text: String) -> some View {
        Label(text, systemImage: "info.circle")
            .font(Typo.caption)
            .foregroundStyle(Theme.textSecondary)
            .padding(.horizontal, Spacing.lg)
            .padding(.vertical, Spacing.sm)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - One group

@MainActor
private struct GroupSection: View {
    @Environment(AppStore.self) private var store

    let group: GroupRow
    let isOpen: Bool
    let attentionOnly: Bool
    let onToggle: () -> Void
    let onEdit: (String) -> Void

    private var tone: Color { GroupStyle.color(group.group.color) }

    private var shownRows: [MonthRow] {
        guard attentionOnly else { return group.rows }
        return group.rows.filter {
            let status = group.statuses[$0.name] ?? .notEntered
            return status == .overdue || status == .over
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            Divider().overlay(Theme.line.opacity(0.6))
            header
            if isOpen {
                VStack(spacing: 0) {
                    ForEach(shownRows) { row in
                        ExpenseRowButton(
                            row: row,
                            status: group.statuses[row.name] ?? .notEntered,
                            onTap: { onEdit(row.name) }
                        )
                    }
                }
                .padding(.leading, Spacing.xl)
            }
        }
    }

    private var statusTag: some View {
        let status = group.status
        if status.attention > 0 {
            return Chip(
                text: L10n.fmt("%d of %d need attention", status.attention, status.total),
                systemImage: "exclamationmark.triangle.fill",
                tone: Theme.danger
            )
        }
        if status.notEntered > 0 {
            return Chip(text: L10n.fmt("%d not entered", status.notEntered), systemImage: "clock", tone: Theme.textMuted)
        }
        return Chip(text: L10n.tr("On track"), systemImage: "checkmark.circle.fill", tone: Theme.success)
    }

    private var header: some View {
        let name = store.groupName(group.group)
        let bad = group.status.attention > 0
        return Button(action: onToggle) {
            HStack(alignment: .top, spacing: Spacing.sm) {
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(Theme.textMuted)
                    .rotationEffect(.degrees(isOpen ? 90 : 0))
                    .frame(width: 16, height: 32)
                    .accessibilityHidden(true)
                Image(systemName: GroupStyle.symbol(group.group.icon))
                    .font(.subheadline)
                    .foregroundStyle(tone)
                    .frame(width: 32, height: 32)
                    .background(RoundedRectangle(cornerRadius: Radius.sm, style: .continuous).fill(tone.opacity(0.16)))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: Spacing.xs) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(name)
                            .font(.system(.body, design: .rounded).weight(.bold))
                            .foregroundStyle(Theme.textPrimary)
                            .lineLimit(1)
                        Spacer(minLength: Spacing.sm)
                        HStack(spacing: 0) {
                            Text(store.currency.string(from: group.actual))
                                .font(.system(.subheadline, design: .rounded).weight(.bold))
                                .foregroundStyle(Theme.textPrimary)
                            Text(" / \(store.currency.string(from: group.planned))")
                                .font(.caption)
                                .foregroundStyle(Theme.textMuted)
                        }
                        .monospacedDigit()
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    }
                    HStack(spacing: Spacing.sm) {
                        SlimBar(
                            planned: group.planned,
                            actual: group.hasActuals ? group.actual : nil,
                            height: 6,
                            label: L10n.fmt("%@: %@ of %@", name, store.currency.string(from: group.actual), store.currency.string(from: group.planned))
                        )
                        statusTag
                    }
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.vertical, Spacing.sm)
            .frame(minHeight: 60)
            .background(tone.opacity(0.06))
            .overlay(alignment: .leading) {
                if bad {
                    Rectangle().fill(Theme.danger).frame(width: 3)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        .accessibilityValue(Text(L10n.tr(isOpen ? "Expanded" : "Collapsed")))
    }
}

// MARK: - One expense row

private struct ExpenseRowButton: View {
    @Environment(AppStore.self) private var store

    let row: MonthRow
    let status: ItemStatus
    let onTap: () -> Void

    private var statusTone: Color {
        switch status {
        case .overdue, .over: return Theme.danger
        case .onTrack: return Theme.success
        case .notEntered: return Theme.textMuted
        }
    }

    private var statusText: String {
        let actual = row.actual ?? 0
        switch status {
        case .overdue: return L10n.tr("Overdue")
        case .over: return L10n.fmt("Over by %@", store.currency.string(from: actual - row.planned))
        case .notEntered: return L10n.tr("Not entered")
        case .onTrack:
            return actual < row.planned
                ? L10n.fmt("Under by %@", store.currency.string(from: row.planned - actual))
                : L10n.tr("On track")
        }
    }

    private var statusIcon: String {
        switch status {
        case .overdue: return "exclamationmark.circle.fill"
        case .over: return "exclamationmark.triangle.fill"
        case .notEntered: return "clock"
        case .onTrack: return "checkmark.circle.fill"
        }
    }

    var body: some View {
        Button {
            Haptics.tap()
            onTap()
        } label: {
            HStack(alignment: .top, spacing: Spacing.md) {
                Text(String(row.name.prefix(1)).uppercased())
                    .font(.system(.footnote, design: .rounded).weight(.bold))
                    .foregroundStyle(statusTone)
                    .frame(width: 28, height: 28)
                    .background(RoundedRectangle(cornerRadius: Radius.sm, style: .continuous).fill(statusTone.opacity(0.16)))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(row.name)
                            .font(.system(.subheadline, design: .rounded).weight(.semibold))
                            .foregroundStyle(Theme.textPrimary)
                            .lineLimit(1)
                        Spacer(minLength: Spacing.sm)
                        if let actual = row.actual {
                            HStack(spacing: 0) {
                                Text(store.currency.string(from: actual))
                                    .font(.system(.subheadline, design: .rounded).weight(.bold))
                                    .foregroundStyle(status == .over ? Theme.danger : Theme.textPrimary)
                                Text(" / \(store.currency.string(from: row.planned))")
                                    .font(.caption)
                                    .foregroundStyle(Theme.textMuted)
                            }
                            .monospacedDigit()
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                        } else {
                            Text(store.currency.string(from: row.planned))
                                .font(.system(.subheadline, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Theme.textMuted)
                        }
                    }
                    HStack(spacing: Spacing.sm) {
                        SlimBar(planned: row.planned, actual: row.actual, height: 5, label: statusText)
                        Chip(text: statusText, systemImage: statusIcon, tone: statusTone)
                    }
                }
            }
            .padding(.horizontal, Spacing.lg)
            .padding(.vertical, Spacing.sm)
            .frame(minHeight: 56)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(L10n.fmt(
            "%@: %@ of %@, %@. Edit",
            row.name,
            store.currency.string(from: row.actual ?? 0),
            store.currency.string(from: row.planned),
            statusText
        )))
        .accessibilityAddTraits(.isButton)
    }
}
