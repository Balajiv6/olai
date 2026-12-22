import SwiftUI
import OlaiCore

/// Display names for the planner enums (stored values never change).
enum PlannerLabels {
    static func columnName(_ column: BoardColumn) -> String {
        switch column {
        case .planned: return tr("planner.lanePlanned")
        case .progress: return tr("planner.laneProgress")
        case .done: return tr("planner.laneDone")
        }
    }

    static func statusName(_ status: TodoStatus) -> String {
        switch status {
        case .yetToStart: return tr("planner.lanePlanned")
        case .inProgress: return tr("planner.laneProgress")
        case .blocked: return tr("planner.blocked")
        case .done: return tr("planner.laneDone")
        }
    }

    static func priorityName(_ priority: TodoPriority) -> String {
        switch priority {
        case .high: return tr("planner.priorityHigh")
        case .medium: return tr("planner.priorityMedium")
        case .low: return tr("planner.priorityLow")
        }
    }

    static func dueName(_ state: DueState) -> String? {
        switch state {
        case .overdue: return tr("planner.dueOverdue")
        case .today: return tr("planner.dueToday")
        case .tomorrow: return tr("planner.dueTomorrow")
        case .week, .later, .none: return nil
        }
    }

    /// "Mar 4, 17:30" style text of the item's date (empty when it has none).
    static func dateText(_ item: TodoItem) -> String {
        let day = item.isAppointment ? item.appointmentDate : item.dueDate
        let time = item.isAppointment ? item.appointmentTime : item.dueTime
        guard let day, !day.isEmpty else { return "" }
        let dayText = ScreenDates.dayText(day)
        let timeText = ScreenDates.timeText(time)
        return timeText.isEmpty ? dayText : "\(dayText), \(timeText)"
    }
}

/// One task or appointment on the board.
struct PlannerCard: View {
    let item: TodoItem
    let today: LocalDate
    let onAdvance: () -> Void
    let onOpen: () -> Void
    let onMove: () -> Void
    let onBlock: () -> Void
    let onArchive: () -> Void
    let onDelete: () -> Void

    private var status: TodoStatus { item.statusValue }
    private var column: BoardColumn { TodoView.column(of: status) }
    private var due: DueState { TodoView.dueState(item, today: today) }

    private var ringIcon: String {
        switch column {
        case .planned: return "circle"
        case .progress: return "circle.lefthalf.filled"
        case .done: return "checkmark.circle.fill"
        }
    }

    private var ringTint: Color {
        column == .done ? Theme.success : Theme.accentText
    }

    private var dueTone: Color {
        switch due {
        case .overdue: return Theme.danger
        case .today: return Theme.warning
        default: return Theme.brand
        }
    }

    var body: some View {
        HStack(alignment: .top, spacing: Spacing.xs) {
            Button {
                Haptics.tap()
                onAdvance()
            } label: {
                Image(systemName: ringIcon)
                    .font(.title2)
                    .foregroundStyle(ringTint)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(trf("planner.advanceAria", item.name, PlannerLabels.columnName(TodoView.nextForRing(column)))))

            Button(action: onOpen) {
                VStack(alignment: .leading, spacing: Spacing.sm) {
                    Text(item.name)
                        .font(Typo.headline)
                        .foregroundStyle(column == .done ? Theme.textSecondary : Theme.textPrimary)
                        .strikethrough(column == .done)
                        .multilineTextAlignment(.leading)
                        .lineLimit(3)
                    chips
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.vertical, Spacing.sm)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            Menu {
                Button(action: onOpen) {
                    Label(tr("planner.edit"), systemImage: "pencil")
                }
                Button(action: onMove) {
                    Label(tr("planner.moveTo"), systemImage: "arrow.left.arrow.right")
                }
                if column != .done {
                    Button(action: onBlock) {
                        Label(
                            status == .blocked ? tr("planner.unblock") : tr("planner.block"),
                            systemImage: status == .blocked ? "lock.open" : "lock"
                        )
                    }
                } else {
                    Button(action: onArchive) {
                        Label(tr("planner.archive"), systemImage: "tray.and.arrow.down")
                    }
                }
                Button(role: .destructive, action: onDelete) {
                    Label(tr("common.delete"), systemImage: "trash")
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.textSecondary)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel(Text(trf("planner.moreAria", item.name)))
        }
        .padding(.horizontal, Spacing.xs)
        .glassCard(padding: Spacing.xs)
        .accessibilityElement(children: .contain)
    }

    private var chips: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 6, alignment: .leading)], alignment: .leading, spacing: 6) {
            if status == .blocked {
                Chip(text: tr("planner.blocked"), systemImage: "lock.fill", tone: Theme.danger)
            }
            let dateText = PlannerLabels.dateText(item)
            if !dateText.isEmpty {
                Chip(
                    text: PlannerLabels.dueName(due).map { "\($0), \(dateText)" } ?? dateText,
                    systemImage: item.isAppointment ? "calendar" : "calendar.badge.clock",
                    tone: dueTone
                )
            }
            if item.priorityValue == .high {
                Chip(text: PlannerLabels.priorityName(.high), systemImage: "flag.fill", tone: Theme.warning)
            } else if item.priorityValue == .low {
                Chip(text: PlannerLabels.priorityName(.low), systemImage: "arrow.down", tone: Theme.brandDeep)
            }
            if let category = item.category, !category.isEmpty {
                Chip(text: category, systemImage: "tag", tone: Theme.brandDeep)
            }
            if item.isAppointment, let place = item.appointmentLocation, !place.isEmpty {
                Chip(text: place, systemImage: "mappin.and.ellipse", tone: Theme.brand)
            }
        }
    }
}
