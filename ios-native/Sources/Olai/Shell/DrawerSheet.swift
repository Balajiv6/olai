import SwiftUI
import OlaiCore

/// Opened by the avatar button: profile summary, navigation, settings and appearance, lock.
@MainActor
struct DrawerSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(LockManager.self) private var lock
    @Environment(\.dismiss) private var dismiss

    @State private var showSettings = false

    var body: some View {
        let settings = store.settings
        NavigationStack {
            List {
                Section {
                    HStack(spacing: Spacing.md) {
                        AvatarButton(
                            name: settings.greetingName ?? AppBrand.displayName(settings: settings),
                            pictureBase64: settings.profilePictureBase64,
                            size: 48
                        ) {}
                        .allowsHitTesting(false)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(displayName(settings))
                                .font(Typo.headline)
                                .foregroundStyle(Theme.textPrimary)
                            if let email = settings.email, !email.isEmpty {
                                Text(email)
                                    .font(Typo.caption)
                                    .foregroundStyle(Theme.textSecondary)
                            }
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
                .listRowBackground(Theme.card.opacity(0.85))

                Section("Go to") {
                    navRow("Dashboard", systemImage: "square.grid.2x2.fill") { router.open(.dashboard) }
                    navRow("Expenses", systemImage: "creditcard.fill") { router.openFinance(.expenses) }
                    navRow("Savings", systemImage: "target") { router.openFinance(.savings) }
                    navRow("Loans", systemImage: "building.columns.fill") { router.openFinance(.loans) }
                    navRow("Fitness", systemImage: "figure.run") { router.open(.fitness) }
                    navRow("Planner", systemImage: "checklist") { router.open(.planner) }
                }
                .listRowBackground(Theme.card.opacity(0.85))

                Section {
                    Button {
                        showSettings = true
                    } label: {
                        Label("Settings and appearance", systemImage: "gearshape.fill")
                            .frame(minHeight: 44, alignment: .leading)
                    }
                    if lock.isLockEnabled {
                        Button {
                            dismiss()
                            lock.lock()
                        } label: {
                            Label("Lock now", systemImage: "lock.fill")
                                .frame(minHeight: 44, alignment: .leading)
                        }
                    }
                }
                .listRowBackground(Theme.card.opacity(0.85))
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(AppBrand.displayName(settings: settings))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
            .sheet(isPresented: $showSettings) {
                SettingsView()
                    .ppSheet(detents: [.large])
            }
        }
        .ppSheet(detents: [.large])
    }

    private func displayName(_ settings: AppSettings) -> String {
        if let name = settings.greetingName { return name }
        return AppBrand.displayName(settings: settings)
    }

    private func navRow(_ title: LocalizedStringKey, systemImage: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.selection()
            action()
            dismiss()
        } label: {
            Label(title, systemImage: systemImage)
                .frame(minHeight: 44, alignment: .leading)
        }
    }
}
