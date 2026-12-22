import Foundation
import Observation
import LocalAuthentication
import OlaiCore

enum UnlockResult: Equatable {
    case success
    case wrongPIN(attemptsRemaining: Int)
    case lockedOut(secondsRemaining: Int)
}

enum LockError: Error, Equatable {
    case invalidPIN
    case weakPIN
    case storageFailed
}

/// App lock: PIN (salted hash in the Keychain) with optional Face ID / Touch ID.
/// When no PIN has been set the app is not locked.
@MainActor
@Observable
final class LockManager {
    private enum Account {
        static let hash = "pin.hash"
        static let salt = "pin.salt"
        static let lockout = "pin.lockout"
    }

    private static let biometricsKey = "olai.biometricsEnabled"
    /// Non-secret marker: "the user turned the lock on". It lives in UserDefaults, which (unlike the
    /// device-only Keychain PIN) travels with an iCloud or computer backup. If a backup is restored
    /// on another iPhone the marker is present but the PIN is not, and the app must not open freely.
    private static let lockRequiredKey = "olai.lockRequired"

    private(set) var isLockEnabled: Bool
    private(set) var isUnlocked: Bool
    private(set) var lockout: LockoutState
    private(set) var biometricsAvailable = false
    private(set) var biometryName = "Face ID"
    private(set) var biometricsEnabled: Bool
    /// True when the lock was enabled but this device has no PIN (restored backup). The user must pass
    /// the device-owner check and then choose a new PIN before any data is shown.
    private(set) var needsPINRecovery: Bool
    /// Set after the device-owner check succeeded during recovery; cleared whenever the app locks.
    private(set) var recoveryAuthenticated = false

    init() {
        let hasPIN = KeychainStore.get(account: Account.hash) != nil
        let defaults = UserDefaults.standard
        if hasPIN && !defaults.bool(forKey: LockManager.lockRequiredKey) {
            // Installs from before the marker existed.
            defaults.set(true, forKey: LockManager.lockRequiredKey)
        }
        let recovery = !hasPIN && defaults.bool(forKey: LockManager.lockRequiredKey)
        self.needsPINRecovery = recovery
        self.isLockEnabled = hasPIN || recovery
        self.isUnlocked = !(hasPIN || recovery)
        self.biometricsEnabled = UserDefaults.standard.bool(forKey: LockManager.biometricsKey)
        if let stored = KeychainStore.get(account: Account.lockout),
           let state = try? JSONDecoder().decode(LockoutState.self, from: stored) {
            self.lockout = state
        } else {
            self.lockout = LockoutState()
        }
        refreshBiometricAvailability()
    }

    // MARK: PIN management

    /// Sets or replaces the PIN and unlocks the session.
    func setPIN(_ pin: String) throws {
        guard PinPolicy.isValid(pin) else { throw LockError.invalidPIN }
        guard !PinPolicy.isWeak(pin) else { throw LockError.weakPIN }

        let salt = PinHasher.makeSalt()
        let hash = PinHasher.hash(pin: pin, salt: salt)
        do {
            try KeychainStore.set(salt, account: Account.salt)
            try KeychainStore.set(hash, account: Account.hash)
        } catch {
            throw LockError.storageFailed
        }
        resetLockout()
        UserDefaults.standard.set(true, forKey: LockManager.lockRequiredKey)
        needsPINRecovery = false
        recoveryAuthenticated = false
        isLockEnabled = true
        isUnlocked = true
    }

    /// Recovery after a restore on a new device: proves the person holds the device (Face ID or the
    /// device passcode). It does not unlock; the user must then choose a new PIN with `setPIN`.
    @discardableResult
    func authenticateDeviceOwnerForRecovery() async -> Bool {
        guard needsPINRecovery else { return false }
        let context = LAContext()
        var error: NSError?
        // A device with no passcode cannot prove ownership; fail closed.
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else { return false }
        do {
            let ok = try await context.evaluatePolicy(
                .deviceOwnerAuthentication,
                localizedReason: "Confirm it is you to set a new PIN for Olai"
            )
            recoveryAuthenticated = ok
            return ok
        } catch {
            return false
        }
    }

    /// Escape hatch for recovery when device authentication is impossible: the caller erases the data
    /// first, then the lock requirement is dropped because there is nothing left to protect.
    func abandonLockAfterErase() {
        guard needsPINRecovery else { return }
        UserDefaults.standard.removeObject(forKey: LockManager.lockRequiredKey)
        needsPINRecovery = false
        recoveryAuthenticated = false
        isLockEnabled = false
        isUnlocked = true
        setBiometricsEnabled(false)
    }

    /// Removes the lock after the current PIN is confirmed.
    func disableLock(currentPIN: String) -> Bool {
        guard verifyWithoutSideEffects(currentPIN) else { return false }
        KeychainStore.remove(account: Account.hash)
        KeychainStore.remove(account: Account.salt)
        KeychainStore.remove(account: Account.lockout)
        UserDefaults.standard.removeObject(forKey: LockManager.lockRequiredKey)
        isLockEnabled = false
        isUnlocked = true
        setBiometricsEnabled(false)
        lockout = LockoutState()
        return true
    }

    /// Confirms the PIN for a sensitive action while already unlocked (no lockout accounting).
    func confirm(pin: String) -> Bool {
        verifyWithoutSideEffects(pin)
    }

    func setBiometricsEnabled(_ enabled: Bool) {
        biometricsEnabled = enabled
        UserDefaults.standard.set(enabled, forKey: LockManager.biometricsKey)
    }

    // MARK: Unlocking

    func unlock(withPIN pin: String, now: Date = Date()) -> UnlockResult {
        // No PIN exists in recovery mode, so there is nothing to unlock with.
        guard !needsPINRecovery else { return .wrongPIN(attemptsRemaining: lockout.attemptsRemaining) }
        if lockout.isLocked(now: now) {
            return .lockedOut(secondsRemaining: lockout.remainingSeconds(now: now))
        }

        if verifyWithoutSideEffects(pin) {
            resetLockout()
            isUnlocked = true
            return .success
        }

        lockout.registerFailure(now: now)
        persistLockout()
        if lockout.isLocked(now: now) {
            return .lockedOut(secondsRemaining: lockout.remainingSeconds(now: now))
        }
        return .wrongPIN(attemptsRemaining: lockout.attemptsRemaining)
    }

    func lock() {
        if isLockEnabled {
            isUnlocked = false
            recoveryAuthenticated = false
        }
    }

    // MARK: Biometrics

    func refreshBiometricAvailability() {
        let context = LAContext()
        var error: NSError?
        biometricsAvailable = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
        switch context.biometryType {
        case .touchID: biometryName = "Touch ID"
        case .faceID: biometryName = "Face ID"
        default: biometryName = "Face ID"
        }
    }

    /// Prompts for biometrics. Returns true and unlocks on success; the PIN stays available as a fallback.
    @discardableResult
    func unlockWithBiometrics() async -> Bool {
        guard isLockEnabled, !needsPINRecovery, biometricsEnabled, biometricsAvailable else { return false }
        if lockout.isLocked(now: Date()) { return false }

        let context = LAContext()
        context.localizedFallbackTitle = ""
        do {
            let ok = try await context.evaluatePolicy(
                .deviceOwnerAuthenticationWithBiometrics,
                localizedReason: "Unlock Olai"
            )
            if ok { isUnlocked = true }
            return ok
        } catch {
            return false
        }
    }

    /// Face ID / Touch ID check for a sensitive action while unlocked (for example exporting a backup).
    /// Returns false when biometrics are off or fail; the caller then falls back to the PIN.
    func confirmWithBiometrics(reason: String) async -> Bool {
        guard isLockEnabled, !needsPINRecovery, biometricsEnabled, biometricsAvailable else { return false }
        let context = LAContext()
        context.localizedFallbackTitle = ""
        do {
            return try await context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason)
        } catch {
            return false
        }
    }

    // MARK: Private

    private func verifyWithoutSideEffects(_ pin: String) -> Bool {
        guard let salt = KeychainStore.get(account: Account.salt),
              let expected = KeychainStore.get(account: Account.hash) else { return false }
        return PinHasher.verify(pin: pin, salt: salt, expected: expected)
    }

    private func resetLockout() {
        lockout = LockoutState()
        KeychainStore.remove(account: Account.lockout)
    }

    private func persistLockout() {
        if let data = try? JSONEncoder().encode(lockout) {
            try? KeychainStore.set(data, account: Account.lockout)
        }
    }
}
