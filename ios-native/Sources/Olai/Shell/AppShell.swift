import SwiftUI
import Observation
import OlaiCore

// App shell: 4 bottom tabs (Dashboard, Finance, Fitness, Planner) under a slim header with the avatar button.
// Finance is a hub with Expenses, Savings and Loans. See UI_KIT.md for the hooks other tabs can use.

enum AppTab: Hashable {
    case dashboard, finance, fitness, planner
}

enum FinanceSection: String, CaseIterable, Identifiable {
    case expenses, savings, loans
    var id: String { rawValue }
}

/// Things the Quick add sheet hands to another tab. The destination opens its own add form and clears it.
enum QuickAddTarget: String, Identifiable {
    case todo, note, measurement, voice
    var id: String { rawValue }
}

@MainActor
@Observable
final class AppRouter {
    var tab: AppTab = .dashboard
    var financeSection: FinanceSection = .expenses
    var showDrawer = false
    var showQuickAdd = false
    /// See `QuickAddTarget`. Planner handles `.todo`, `.note`, `.voice`; Fitness handles `.measurement`.
    var pendingAdd: QuickAddTarget?
    /// Expense group id to open when the Expenses screen appears (set by the dashboard Budget tile chips).
    var expenseGroupFocus: String?
    /// Opens the Expenses add sheet on arrival.
    var pendingAddExpense = false

    func open(_ tab: AppTab) {
        self.tab = tab
    }

    func openFinance(_ section: FinanceSection) {
        financeSection = section
        tab = .finance
    }
}

struct RootTabView: View {
    @Environment(AppRouter.self) private var router

    var body: some View {
        @Bindable var router = router

        VStack(spacing: 0) {
            ShellHeader()

            TabView(selection: $router.tab) {
                DashboardView()
                    .tabItem { Label("Dashboard", systemImage: "square.grid.2x2.fill") }
                    .tag(AppTab.dashboard)

                FinanceHubView()
                    .tabItem { Label("Finance", systemImage: "creditcard.fill") }
                    .tag(AppTab.finance)

                FitnessView()
                    .tabItem { Label("Fitness", systemImage: "figure.run") }
                    .tag(AppTab.fitness)

                PlannerView()
                    .tabItem { Label("Planner", systemImage: "checklist") }
                    .tag(AppTab.planner)
            }
            .sensoryFeedback(.selection, trigger: router.tab)
        }
        .background(AppBackground())
        .sheet(isPresented: $router.showDrawer) {
            DrawerSheet()
        }
        .sheet(isPresented: $router.showQuickAdd) {
            QuickAddSheet()
        }
    }
}

/// Slim bar above every tab: avatar (opens the drawer) and the app name.
struct ShellHeader: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router

    var body: some View {
        let settings = store.settings
        HStack(spacing: Spacing.sm) {
            AvatarButton(
                name: settings.greetingName ?? AppBrand.displayName(settings: settings),
                pictureBase64: settings.profilePictureBase64
            ) {
                router.showDrawer = true
            }

            Spacer(minLength: 0)

            Text(AppBrand.displayName(settings: settings))
                .font(Typo.headline)
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
                .accessibilityAddTraits(.isHeader)

            Spacer(minLength: 0)

            // Keeps the title centred.
            Color.clear.frame(width: 44, height: 44)
        }
        .padding(.horizontal, Spacing.md)
        .frame(minHeight: 48)
        .background(.ultraThinMaterial)
        .overlay(alignment: .bottom) {
            Rectangle().fill(Theme.line).frame(height: 1)
        }
    }
}

/// Finance hub: Expenses, Savings and Loans behind one tab.
struct FinanceHubView: View {
    @Environment(AppRouter.self) private var router

    var body: some View {
        @Bindable var router = router

        VStack(spacing: 0) {
            Picker("Finance", selection: $router.financeSection) {
                Text("Expenses").tag(FinanceSection.expenses)
                Text("Savings").tag(FinanceSection.savings)
                Text("Loans").tag(FinanceSection.loans)
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, Spacing.lg)
            .padding(.vertical, Spacing.sm)
            .sensoryFeedback(.selection, trigger: router.financeSection)

            switch router.financeSection {
            case .expenses:
                ExpensesView()
            case .savings:
                SavingsView()
            case .loans:
                LoansView()
            }
        }
        .background(AppBackground())
    }
}
