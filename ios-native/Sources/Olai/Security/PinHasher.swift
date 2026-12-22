import Foundation
import CryptoKit
import Security
import OlaiCore

/// Salted, iterated SHA-256 PIN hashing. There are no default or bypass PINs anywhere.
///
/// The salt is random per installation. The hash and salt live in the Keychain, never in
/// AppData or in a backup.
enum PinHasher {
    static let saltLength = 16
    /// Extra hashing rounds to make offline guessing of a short PIN slower.
    static let rounds = 10_000

    static func makeSalt() -> Data {
        var bytes = [UInt8](repeating: 0, count: saltLength)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        if status != errSecSuccess {
            var generator = SystemRandomNumberGenerator()
            bytes = (0..<saltLength).map { _ in UInt8.random(in: 0...255, using: &generator) }
        }
        return Data(bytes)
    }

    static func hash(pin: String, salt: Data) -> Data {
        var digest = Data(SHA256.hash(data: salt + Data(pin.utf8)))
        for _ in 0..<rounds {
            digest = Data(SHA256.hash(data: digest + salt))
        }
        return digest
    }

    static func verify(pin: String, salt: Data, expected: Data) -> Bool {
        PinPolicy.constantTimeEquals(hash(pin: pin, salt: salt), expected)
    }
}
