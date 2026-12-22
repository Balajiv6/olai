import { NativeBiometric, BiometryType } from 'capacitor-native-biometric';
import { Capacitor } from '@capacitor/core';
import { APP_NAME } from '../brand/brand';

/** Keychain service name for stored credentials; the old one is read once and migrated. */
const KEYCHAIN_SERVICE = 'olai.app';
const LEGACY_KEYCHAIN_SERVICE = 'pocketpilot.app';

interface BiometricOptions {
  reason?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  negativeButtonText?: string;
  maxAttempts?: number;
  confirmationRequired?: boolean;
  useFallback?: boolean;
}

export class BiometricService {
  private static isAvailableCache: boolean | null = null;
  private static biometryTypeCache: BiometryType | null = null;

  /**
   * Check if biometric authentication is available on this device
   */
  static async isAvailable(): Promise<boolean> {
    // Only available on native platforms
    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    // Return cached value if available
    if (this.isAvailableCache !== null) {
      return this.isAvailableCache;
    }

    try {
      const result = await NativeBiometric.isAvailable();
      this.isAvailableCache = result.isAvailable;
      this.biometryTypeCache = result.biometryType;
      return result.isAvailable;
    } catch (error) {
      console.error('Biometric availability check failed:', error);
      this.isAvailableCache = false;
      return false;
    }
  }

  /**
   * Get the type of biometric authentication available
   * @returns BiometryType (TOUCH_ID, FACE_ID, FINGERPRINT, FACE_AUTHENTICATION, IRIS_AUTHENTICATION) or null
   */
  static async getBiometryType(): Promise<BiometryType | null> {
    if (!Capacitor.isNativePlatform()) {
      return null;
    }

    if (this.biometryTypeCache !== null) {
      return this.biometryTypeCache;
    }

    try {
      const result = await NativeBiometric.isAvailable();
      this.biometryTypeCache = result.biometryType;
      return result.biometryType;
    } catch (error) {
      console.error('Failed to get biometry type:', error);
      return null;
    }
  }

  /**
   * Get user-friendly name for the biometric type
   */
  static async getBiometricName(): Promise<string> {
    const type = await this.getBiometryType();
    
    switch (type) {
      case BiometryType.TOUCH_ID:
        return 'Touch ID';
      case BiometryType.FACE_ID:
        return 'Face ID';
      case BiometryType.FINGERPRINT:
        return 'Fingerprint';
      case BiometryType.FACE_AUTHENTICATION:
        return 'Face Authentication';
      case BiometryType.IRIS_AUTHENTICATION:
        return 'Iris Authentication';
      default:
        return 'Biometric';
    }
  }

  /**
   * Authenticate user with biometrics
   * @param reason - Reason shown to user in biometric dialog
   * @returns true if authentication successful, false otherwise
   */
  static async authenticate(reason: string = 'Please authenticate to continue'): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    try {
      const options: BiometricOptions = {
        reason,
        title: 'Authentication Required',
        subtitle: APP_NAME,
        description: 'Use your biometric to unlock the app',
      };

      await NativeBiometric.verifyIdentity(options);
      return true;
    } catch (error) {
      console.error('Biometric authentication failed:', error);
      return false;
    }
  }

  /**
   * True when the phone can prove its owner is present: biometrics, or the device passcode as fallback
   * (iOS LAContext .deviceOwnerAuthentication). Not cached, the user may set a passcode at any time.
   */
  static async isDeviceAuthAvailable(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const result = await NativeBiometric.isAvailable({ useFallback: true });
      return result.isAvailable;
    } catch {
      return false;
    }
  }

  /**
   * Device-owner check for sensitive recovery actions: Face ID / Touch ID, or the phone passcode as fallback.
   * Never succeeds on web.
   */
  static async authenticateDeviceOwner(reason: string): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      await NativeBiometric.verifyIdentity({
        reason,
        title: 'Authentication Required',
        subtitle: APP_NAME,
        useFallback: true,
      });
      return true;
    } catch (error) {
      console.error('Device authentication failed:', error);
      return false;
    }
  }

  /**
   * Store credentials securely for biometric authentication
   * Note: This should only store a token or flag, never the actual PIN
   */
  static async setCredentials(username: string, token: string): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    try {
      await NativeBiometric.setCredentials({
        username,
        password: token,
        server: KEYCHAIN_SERVICE,
      });
      return true;
    } catch (error) {
      console.error('Failed to store biometric credentials:', error);
      return false;
    }
  }

  /**
   * Retrieve stored credentials
   */
  static async getCredentials(server: string = KEYCHAIN_SERVICE): Promise<{ username: string; password: string } | null> {
    if (!Capacitor.isNativePlatform()) {
      return null;
    }

    try {
      const result = await NativeBiometric.getCredentials({
        server,
      });
      return {
        username: result.username,
        password: result.password,
      };
    } catch (error) {
      if (server === KEYCHAIN_SERVICE) {
        const migrated = await this.migrateLegacyCredentials();
        if (migrated) return migrated;
      }
      console.error('Failed to retrieve biometric credentials:', error);
      return null;
    }
  }

  /**
   * Moves credentials saved under the previous service name to the current one (once).
   */
  private static async migrateLegacyCredentials(): Promise<{ username: string; password: string } | null> {
    try {
      const legacy = await NativeBiometric.getCredentials({ server: LEGACY_KEYCHAIN_SERVICE });
      await NativeBiometric.setCredentials({ username: legacy.username, password: legacy.password, server: KEYCHAIN_SERVICE });
      try { await NativeBiometric.deleteCredentials({ server: LEGACY_KEYCHAIN_SERVICE }); } catch { /* best effort */ }
      return { username: legacy.username, password: legacy.password };
    } catch {
      return null;
    }
  }

  /**
   * Delete stored credentials
   */
  static async deleteCredentials(server: string = KEYCHAIN_SERVICE): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      return false;
    }

    try {
      await NativeBiometric.deleteCredentials({
        server,
      });
      if (server === KEYCHAIN_SERVICE) {
        try { await NativeBiometric.deleteCredentials({ server: LEGACY_KEYCHAIN_SERVICE }); } catch { /* nothing stored under the old name */ }
      }
      return true;
    } catch (error) {
      console.error('Failed to delete biometric credentials:', error);
      return false;
    }
  }

  /**
   * Clear cached availability state (useful after settings changes)
   */
  static clearCache(): void {
    this.isAvailableCache = null;
    this.biometryTypeCache = null;
  }
}

export default BiometricService;
