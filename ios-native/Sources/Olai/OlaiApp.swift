import SwiftUI
import OlaiCore

@main
struct OlaiApp: App {
    @State private var store = AppStore()
    @State private var lock = LockManager()
    @State private var theme = ThemeSettings()
    @State private var router = AppRouter()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(lock)
                .environment(theme)
                .environment(router)
                // Dark by default; nil follows the system setting.
                .preferredColorScheme(theme.colorScheme)
                .tint(Theme.brand)
                .onChange(of: scenePhase) { _, newPhase in
                    // Lock as soon as the app leaves the foreground.
                    if newPhase == .background {
                        lock.lock()
                    }
                }
        }
    }
}

struct RootView: View {
    @Environment(LockManager.self) private var lock
    @Environment(\.scenePhase) private var scenePhase
    var body: some View {
        ZStack {
            if lock.isLockEnabled && !lock.isUnlocked {
                LockScreenView()
            } else {
                RootTabView()
            }

            // Hides content in the app switcher snapshot.
            if lock.isLockEnabled && scenePhase != .active {
                PrivacyShield()
            }
        }
    }
}

private struct PrivacyShield: View {
    var body: some View {
        ZStack {
            AppBackground()
            Image(systemName: "lock.shield.fill")
                .font(.system(size: 56))
                .foregroundStyle(Theme.brandGradient)
        }
        .accessibilityHidden(true)
    }
}
