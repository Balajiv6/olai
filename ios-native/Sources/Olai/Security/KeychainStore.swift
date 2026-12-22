import Foundation
import Security

enum KeychainError: Error {
    case unexpectedStatus(OSStatus)
}

/// Minimal generic-password Keychain wrapper. Items are device-only and never synced or backed up.
enum KeychainStore {
    static let service = "olai.app"
    /// Service name used by earlier builds; read once and migrated to `service`.
    private static let legacyService = "pocketpilot.app"

    private static func baseQuery(account: String, service: String = KeychainStore.service) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    static func set(_ data: Data, account: String) throws {
        let query = baseQuery(account: account)
        let status = SecItemCopyMatching(query as CFDictionary, nil)

        if status == errSecSuccess {
            let update: [String: Any] = [kSecValueData as String: data]
            let updateStatus = SecItemUpdate(query as CFDictionary, update as CFDictionary)
            guard updateStatus == errSecSuccess else { throw KeychainError.unexpectedStatus(updateStatus) }
        } else if status == errSecItemNotFound {
            var attributes = query
            attributes[kSecValueData as String] = data
            attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            let addStatus = SecItemAdd(attributes as CFDictionary, nil)
            guard addStatus == errSecSuccess else { throw KeychainError.unexpectedStatus(addStatus) }
        } else {
            throw KeychainError.unexpectedStatus(status)
        }
    }

    static func get(account: String) -> Data? {
        var query = baseQuery(account: account)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne

        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecSuccess { return result as? Data }
        return migrateLegacy(account: account)
    }

    /// Moves an item saved under the previous service name to the current one, then removes the old item.
    private static func migrateLegacy(account: String) -> Data? {
        var query = baseQuery(account: account, service: legacyService)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        if (try? set(data, account: account)) != nil {
            SecItemDelete(baseQuery(account: account, service: legacyService) as CFDictionary)
        }
        return data
    }

    static func remove(account: String) {
        SecItemDelete(baseQuery(account: account) as CFDictionary)
        SecItemDelete(baseQuery(account: account, service: legacyService) as CFDictionary)
    }
}
