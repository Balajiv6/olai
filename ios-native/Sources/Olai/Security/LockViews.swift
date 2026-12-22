import SwiftUI
import OlaiCore

/// Full-screen lock: PIN keypad plus Face ID / Touch ID button.
@MainActor
struct LockScreenView: View {
    @Environment(LockManager.self) private var lock
    @State private var pin = ""
    @State private var message: LocalizedStringKey?

    private let columns = Array(repeating: GridItem(.fixed(76), spacing: Spacing.lg), count: 3)

    @ViewBuilder
    var body: some View {
        if lock.needsPINRecovery {
            RecoveryLockView()
        } else {
            pinLock
        }
    }

    private var pinLock: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let lockedOut = lock.lockout.isLocked(now: context.date)
            let remaining = lock.lockout.remainingSeconds(now: context.date)

            VStack(spacing: Spacing.xl) {
                Spacer(minLength: Spacing.lg)

                VStack(spacing: Spacing.sm) {
                    Image(systemName: "lock.shield.fill")
                        .font(.system(size: 48))
                        .foregroundStyle(Theme.brandGradient)
                        .accessibilityHidden(true)
                    Text("Olai is locked")
                        .font(Typo.title)
                        .foregroundStyle(Theme.textPrimary)
                    Text("Enter your PIN to continue")
                        .font(Typo.caption)
                        .foregroundStyle(Theme.textSecondary)
                }
                .accessibilityElement(children: .combine)

                dots

                Group {
                    if lockedOut {
                        Text("Too many attempts. Try again in \(Self.format(seconds: remaining)).")
                            .foregroundStyle(Theme.danger)
                    } else if let message {
                        Text(message)
                            .foregroundStyle(Theme.danger)
                    } else {
                        Text(" ")
                    }
                }
                .font(Typo.caption)
                .multilineTextAlignment(.center)
                .frame(minHeight: 32)
                .accessibilityAddTraits(.updatesFrequently)

                keypad(disabled: lockedOut)

                Button("Unlock") { submit() }
                    .buttonStyle(.primary)
                    .disabled(lockedOut || pin.count < PinPolicy.minLength)
                    .padding(.horizontal, Spacing.xxl)

                Spacer(minLength: Spacing.lg)
            }
            .frame(maxWidth: .infinity)
        }
        .background(AppBackground())
        .task {
            await lock.unlockWithBiometrics()
        }
    }

    private var dots: some View {
        HStack(spacing: Spacing.md) {
            ForEach(0..<max(PinPolicy.minLength, pin.count), id: \.self) { index in
                Circle()
                    .fill(index < pin.count ? Theme.brand : Theme.brand.opacity(0.2))
                    .frame(width: 14, height: 14)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("PIN entry"))
        .accessibilityValue(Text("\(pin.count) digits entered"))
    }

    private func keypad(disabled: Bool) -> some View {
        LazyVGrid(columns: columns, spacing: Spacing.lg) {
            ForEach(1...9, id: \.self) { digit in
                digitButton("\(digit)")
            }

            if lock.biometricsEnabled && lock.biometricsAvailable {
                Button {
                    Task { await lock.unlockWithBiometrics() }
                } label: {
                    Image(systemName: lock.biometryName == "Touch ID" ? "touchid" : "faceid")
                        .font(.title2)
                        .frame(width: 76, height: 76)
                        .foregroundStyle(Theme.accentText)
                }
                .accessibilityLabel(Text("Unlock with \(lock.biometryName)"))
            } else {
                Color.clear.frame(width: 76, height: 76)
            }

            digitButton("0")

            Button {
                if !pin.isEmpty { pin.removeLast() }
                message = nil
            } label: {
                Image(systemName: "delete.left.fill")
                    .font(.title2)
                    .frame(width: 76, height: 76)
                    .foregroundStyle(Theme.textSecondary)
            }
            .accessibilityLabel(Text("Delete"))
        }
        .disabled(disabled)
        .opacity(disabled ? 0.4 : 1)
    }

    private func digitButton(_ digit: String) -> some View {
        Button {
            guard pin.count < PinPolicy.maxLength else { return }
            Haptics.tap()
            pin.append(digit)
            message = nil
        } label: {
            Text(digit)
                .font(.system(.title, design: .rounded).weight(.semibold))
                .foregroundStyle(Theme.textPrimary)
                .frame(width: 76, height: 76)
                .background(.ultraThinMaterial, in: Circle())
                .overlay(Circle().strokeBorder(Theme.glassBorder, lineWidth: 1))
        }
        .accessibilityLabel(Text(digit))
    }

    private func submit() {
        switch lock.unlock(withPIN: pin) {
        case .success:
            Haptics.success()
        case .wrongPIN(let remaining):
            Haptics.error()
            message = "Wrong PIN. \(remaining) attempts left."
            pin = ""
        case .lockedOut:
            Haptics.error()
            message = nil
            pin = ""
        }
    }

    private static func format(seconds: Int) -> String {
        String(format: "%d:%02d", seconds / 60, seconds % 60)
    }
}

/// Sheet to choose a new PIN (also used to change it).
@MainActor
struct PinSetupSheet: View {
    @Environment(LockManager.self) private var lock
    @Environment(\.dismiss) private var dismiss

    @State private var pin = ""
    @State private var confirmation = ""
    @State private var error: LocalizedStringKey?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    SecureField("New PIN", text: $pin)
                        .keyboardType(.numberPad)
                        .textContentType(.newPassword)
                    SecureField("Confirm PIN", text: $confirmation)
                        .keyboardType(.numberPad)
                        .textContentType(.newPassword)
                } footer: {
                    Text("Use \(PinPolicy.minLength) to \(PinPolicy.maxLength) digits. Easy PINs such as 0000 or 1234 are not accepted.")
                }

                if let error {
                    Section {
                        Text(error).foregroundStyle(Theme.danger)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle("App lock")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }
                        .disabled(pin.isEmpty || confirmation.isEmpty)
                }
            }
        }
    }

    private func save() {
        guard pin == confirmation else {
            error = "The PINs do not match."
            return
        }
        do {
            try lock.setPIN(pin)
            Haptics.success()
            dismiss()
        } catch LockError.invalidPIN {
            error = "The PIN must be 4 to 6 digits."
        } catch LockError.weakPIN {
            error = "That PIN is too easy to guess. Choose another one."
        } catch {
            self.error = "The PIN could not be saved securely on this device."
        }
    }
}

/// Asks for the current PIN before a sensitive change (for example turning the lock off).
@MainActor
struct PinConfirmSheet: View {
    @Environment(LockManager.self) private var lock
    @Environment(\.dismiss) private var dismiss

    let title: LocalizedStringKey
    /// Called with the confirmed PIN after the sheet has dismissed.
    let onConfirmed: (String) -> Void

    @State private var pin = ""
    @State private var failed = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    SecureField("Current PIN", text: $pin)
                        .keyboardType(.numberPad)
                } footer: {
                    if failed {
                        Text("That PIN is not correct.").foregroundStyle(Theme.danger)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Confirm") {
                        if lock.confirm(pin: pin) {
                            let confirmed = pin
                            dismiss()
                            onConfirmed(confirmed)
                        } else {
                            failed = true
                            pin = ""
                            Haptics.error()
                        }
                    }
                    .disabled(pin.isEmpty)
                }
            }
        }
    }
}

/// Shown when the app lock was on but this iPhone has no PIN (a backup was restored here). Nothing is
/// displayed until the device-owner check (Face ID or the iPhone passcode) succeeds and a new PIN is set.
@MainActor
struct RecoveryLockView: View {
    @Environment(LockManager.self) private var lock
    @Environment(AppStore.self) private var store

    @State private var showPinSetup = false
    @State private var showEraseConfirm = false
    @State private var authFailed = false

    var body: some View {
        VStack(spacing: Spacing.xl) {
            Spacer(minLength: Spacing.lg)

            VStack(spacing: Spacing.sm) {
                Image(systemName: "lock.shield.fill")
                    .font(.system(size: 48))
                    .foregroundStyle(Theme.brandGradient)
                    .accessibilityHidden(true)
                Text("Set a new PIN")
                    .font(Typo.title)
                    .foregroundStyle(Theme.textPrimary)
                Text("This data was protected by an app lock on another iPhone. Confirm it is you, then choose a new PIN.")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.textSecondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Spacing.xxl)
            }
            .accessibilityElement(children: .combine)

            if authFailed {
                Text("Could not confirm it is you. Make sure this iPhone has a passcode and try again.")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.danger)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Spacing.xxl)
            }

            Button(LocalizedStringKey(lock.recoveryAuthenticated ? "Choose a new PIN" : "Confirm with Face ID or passcode")) {
                if lock.recoveryAuthenticated {
                    showPinSetup = true
                } else {
                    Task { await verify() }
                }
            }
            .buttonStyle(.primary)
            .padding(.horizontal, Spacing.xxl)

            Button("Erase data and start over", role: .destructive) { showEraseConfirm = true }
                .font(Typo.caption)

            Spacer(minLength: Spacing.lg)
        }
        .frame(maxWidth: .infinity)
        .background(AppBackground())
        .sheet(isPresented: $showPinSetup) {
            PinSetupSheet().ppSheet(detents: [.large])
        }
        .confirmationDialog("Erase all data?", isPresented: $showEraseConfirm, titleVisibility: .visible) {
            Button("Erase everything", role: .destructive) {
                store.resetAllData()
                lock.abandonLockAfterErase()
                Haptics.warning()
            }
        } message: {
            Text("This removes everything stored in this app on this iPhone. Import your backup file afterwards if you have one.")
        }
        .task { await verify() }
    }

    private func verify() async {
        let ok = await lock.authenticateDeviceOwnerForRecovery()
        authFailed = !ok
        if ok { showPinSetup = true }
    }
}
