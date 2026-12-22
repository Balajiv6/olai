import SwiftUI
import OlaiCore

/// Dashboard Quick add: 2x2 grid (expense, to-do, note, measurement) plus a voice shortcut.
/// Expense and to-do are created here; note, measurement and voice open the Planner or Fitness tab.
@MainActor
struct QuickAddSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    @State private var showExpense = false
    @State private var showTodo = false

    private let columns = [GridItem(.flexible(), spacing: Spacing.md), GridItem(.flexible(), spacing: Spacing.md)]

    var body: some View {
        ResponsiveSheet(title: "Quick add", detents: [.medium]) {
            ScrollView {
                VStack(spacing: Spacing.md) {
                    LazyVGrid(columns: columns, spacing: Spacing.md) {
                        card("Expense", systemImage: "creditcard.fill", tone: Theme.warning) {
                            showExpense = true
                        }
                        card("To-do", systemImage: "checkmark.circle.fill", tone: Theme.success) {
                            showTodo = true
                        }
                        card("Note", systemImage: "note.text", tone: Theme.brand) {
                            hand(to: .note, tab: .planner)
                        }
                        card("Measurement", systemImage: "scalemass.fill", tone: Theme.water1) {
                            hand(to: .measurement, tab: .fitness)
                        }
                    }

                    Button {
                        hand(to: .voice, tab: .planner)
                    } label: {
                        Label("Speak it", systemImage: "mic.fill")
                    }
                    .buttonStyle(.secondary)
                    .accessibilityHint(Text("Opens the Planner to dictate a task, appointment or note"))
                }
                .padding(Spacing.lg)
            }
            .background(AppBackground())
        }
        .sheet(isPresented: $showExpense) {
            ExpenseEditSheet(originalName: nil) {
                dismiss()
            }
        }
        .sheet(isPresented: $showTodo) {
            QuickTodoSheet {
                dismiss()
            }
        }
    }

    private func card(_ title: LocalizedStringKey, systemImage: String, tone: Color, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            VStack(spacing: Spacing.sm) {
                Image(systemName: systemImage)
                    .font(.title2)
                    .foregroundStyle(tone)
                    .frame(width: 44, height: 44)
                    .background(Circle().fill(tone.opacity(0.16)))
                    .accessibilityHidden(true)
                Text(title)
                    .font(Typo.headline)
                    .foregroundStyle(Theme.textPrimary)
            }
            .frame(maxWidth: .infinity, minHeight: 88)
            .glassCard(padding: Spacing.md)
        }
        .buttonStyle(.pressableCard)
    }

    private func hand(to target: QuickAddTarget, tab: AppTab) {
        router.pendingAdd = target
        router.tab = tab
        dismiss()
    }
}

/// Minimal to-do form: name, priority, optional due date. More options live in the Planner.
@MainActor
private struct QuickTodoSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(\.dismiss) private var dismiss

    let onSaved: () -> Void

    @State private var name = ""
    @State private var priority: TodoPriority = .medium
    @State private var hasDue = false
    @State private var due = Date()

    private var validation: ValidationResult { TodoView.validateTaskName(name) }

    var body: some View {
        ResponsiveSheet(title: "New to-do", detents: [.medium, .large]) {
            Form {
                Section {
                    TextField("Task name", text: $name)
                        .textInputAutocapitalization(.sentences)
                    Picker("Priority", selection: $priority) {
                        Text("High").tag(TodoPriority.high)
                        Text("Medium").tag(TodoPriority.medium)
                        Text("Low").tag(TodoPriority.low)
                    }
                    Toggle("Due date", isOn: $hasDue)
                    if hasDue {
                        DatePicker("Due", selection: $due, displayedComponents: .date)
                    }
                }

                Section {
                    Button("Save") { save() }
                        .buttonStyle(.primary)
                        .disabled(!validation.isValid)
                        .listRowBackground(Color.clear)
                    Button("More options in Planner") {
                        router.pendingAdd = .todo
                        router.tab = .planner
                        dismiss()
                        onSaved()
                    }
                    .buttonStyle(.secondary)
                    .listRowBackground(Color.clear)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
        }
    }

    private func save() {
        guard validation.isValid else { return }
        let todo = TodoItem(
            id: "todo_\(Int(store.now.timeIntervalSince1970 * 1000))",
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            priority: priority.rawValue,
            status: TodoStatus.yetToStart.rawValue,
            isAppointment: false,
            dueDate: hasDue ? LocalDate(date: due).isoString : nil
        )
        store.update { data in
            var todos = data.todos
            todos.append(todo)
            data.todos = todos
        }
        Haptics.success()
        dismiss()
        onSaved()
    }
}
