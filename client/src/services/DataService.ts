/**
 * DataService Interface
 * Abstract interface for data operations that can be implemented by
 * different adapters (WebApiService for web, SQLiteService for mobile)
 */

import type { AppData } from '../types';

export type Platform = 'web' | 'ios' | 'android';

export interface DataService {
  /**
   * Initialize the data service (e.g., create database tables for SQLite)
   */
  initialize(): Promise<void>;

  /**
   * Get all app data
   */
  getData(): Promise<AppData | null>;

  /**
   * Update partial app data
   */
  updateData(partial: Partial<AppData>): Promise<void>;

  /**
   * Get the current user ID
   * For mobile: device UUID
   * For web: session user
   */
  getCurrentUserId(): string;

  /**
   * Get the current platform
   */
  getPlatform(): Platform;

  /**
   * Check if running in offline mode
   */
  isOffline(): boolean;

  /**
   * Upload files (only supported in web mode)
   */
  uploadFiles?(files: File[]): Promise<AppData>;

  /**
   * Web file mode: erase the user's data file and every attachment on the server (DELETE /api/data).
   */
  /** Web: the server re-checks the PIN before it removes the data, the user record and the session. */
  eraseAll?(pin?: string): Promise<void>;
}

export interface AuthService {
  /**
   * Initialize auth service
   */
  initialize(): Promise<void>;

  /**
   * Check if the system is set up (has a user)
   */
  isSetup(): Promise<boolean>;

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): Promise<boolean>;

  /**
   * Get current user info
   */
  getCurrentUser(): Promise<{ name: string; role: 'admin' | 'user' } | null>;

  /**
   * Get stored user name (for login screen, no auth required)
   */
  getUserName?(): Promise<string | null>;

  /**
   * Login with PIN
   */
  login(pin: string, userName?: string): Promise<{ success: boolean; error?: string }>;

  /**
   * Setup initial user
   */
  setup(pin: string, userName?: string): Promise<{ success: boolean; error?: string }>;

  /**
   * Logout
   */
  logout(): Promise<void>;

  /**
   * Verify PIN for sensitive operations
   */
  verifyPin(pin: string): Promise<boolean>;

  /**
   * Change current user's PIN
   */
  changePin?(currentPin: string, newPin: string): Promise<{ success: boolean; error?: string }>;

  /**
   * Reset PIN without requiring the current PIN (forgot PIN flow)
   */
  resetPin?(newPin: string): Promise<{ success: boolean; error?: string }>;

  /**
   * On-device only. True when the phone can prove its owner is present (biometrics or passcode).
   */
  canVerifyDeviceOwner?(): Promise<boolean>;

  /**
   * On-device only. Face ID / Touch ID / passcode check that must succeed right before resetPin.
   */
  verifyDeviceOwnerForReset?(reason: string): Promise<boolean>;

  /**
   * On-device only. Wipes all local data and the PIN so the app starts over (no proof of ownership needed).
   */
  eraseAllData?(): Promise<void>;

  /**
   * On-device only. Restores the session after the OS biometric check passed; returns the login name.
   */
  establishSession?(preferredName?: string): Promise<string | null>;

  /**
   * Get whether a recovery email is registered (for login screen)
   */
  getRecoveryEmailStatus?(): Promise<{ hasEmail: boolean; maskedEmail?: string }>;

  /**
   * Request a PIN recovery OTP to be sent to the registered email
   */
  requestOtp?(email: string): Promise<{ success: boolean; error?: string }>;

  /**
   * Verify OTP — returns userName on success (sets session recovery token)
   */
  verifyOtp?(email: string, otp: string): Promise<{ success: boolean; userName?: string; error?: string }>;

  /**
   * Update (or remove) the recovery email — requires current PIN for auth
   */
  updateRecoveryEmail?(pin: string, email: string): Promise<{ success: boolean; error?: string }>;
}

/**
 * Create a data service based on the current platform
 */
export async function createDataService(): Promise<DataService> {
  // Dynamic import to avoid issues when @capacitor/core is not available
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { SQLiteService } = await import('./SQLiteService');
      const service = new SQLiteService();
      await service.initialize();
      return service;
    }
  } catch (e) {
    // @capacitor/core not available, use web service
    console.log('Capacitor not available, using WebApiService');
  }

  const { WebApiService } = await import('./WebApiService');
  return new WebApiService();
}

/**
 * Create an auth service based on the current platform
 */
export async function createAuthService(): Promise<AuthService> {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.isNativePlatform()) {
      const { SQLiteAuthService } = await import('./SQLiteService');
      const service = new SQLiteAuthService();
      await service.initialize();
      return service;
    }
  } catch (e) {
    // @capacitor/core not available, use web service
    console.log('Capacitor not available, using WebAuthService');
  }

  const { WebAuthService } = await import('./WebApiService');
  return new WebAuthService();
}
