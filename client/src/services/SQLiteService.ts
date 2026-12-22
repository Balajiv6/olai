/**
 * SQLiteService
 * DataService implementation for mobile platforms using SQLite
 * Provides fully offline data storage with single-user isolation
 */

import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { AppData } from '../types';
import type { DataService, AuthService, Platform } from './DataService';
import { BiometricService } from './BiometricService';
import { fileStorage } from './FileStorageService';
import { hashPin, verifyPinHash, parseLockout, registerFailure, remainingLockMs, formatRemaining, EMPTY_LOCKOUT, type LockoutState } from '../utils/pinSecurity';

/** app_settings key holding the persisted lockout counter, so killing the app does not reset it. */
const LOCKOUT_KEY = 'pin_lockout';
/** How long a device-owner check stays valid for a PIN reset. */
const RESET_PROOF_MS = 5 * 60 * 1000;
/** Time of the last successful device-owner check (Face ID / passcode); consumed by resetPin. */
let resetProofAt = 0;

const DB_NAME = 'myfinance_db';
const DB_VERSION = 1;

// Singleton SQLite connection
let sqlite: SQLiteConnection | null = null;
let db: SQLiteDBConnection | null = null;

// Device ID used as user_id for per-device isolation
let deviceId: string = '';

// Current logged in user
let currentUserName: string = '';

async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;

  try {
    const { Device } = await import('@capacitor/device');
    const info = await Device.getId();
    deviceId = info.identifier || `device_${Date.now()}`;
  } catch {
    // Fallback if Device plugin not available
    const stored = localStorage.getItem('device_id');
    if (stored) {
      deviceId = stored;
    } else {
      deviceId = `device_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
      localStorage.setItem('device_id', deviceId);
    }
  }

  return deviceId;
}

async function initDatabase(): Promise<SQLiteDBConnection> {
  if (db) return db;

  sqlite = new SQLiteConnection(CapacitorSQLite);

  // Check connection consistency
  const ret = await sqlite.checkConnectionsConsistency();
  const isConn = (await sqlite.isConnection(DB_NAME, false)).result;

  if (ret.result && isConn) {
    db = await sqlite.retrieveConnection(DB_NAME, false);
  } else {
    db = await sqlite.createConnection(
      DB_NAME,
      false,
      'no-encryption',
      DB_VERSION,
      false
    );
  }

  await db.open();

  // Create tables
  await db.execute(`
    CREATE TABLE IF NOT EXISTS app_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      data_key TEXT NOT NULL,
      data_value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, data_key)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      pin_hash TEXT,
      role TEXT NOT NULL DEFAULT 'admin',
      mobile_pin_set INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Mark as preloaded on first launch (no preload data — start empty)
  await preloadDataIfNeeded(db);

  return db;
}

/**
 * On first launch, just mark data_preloaded so we don't try again.
 * Data starts empty via getDefaultAppData().
 */
async function preloadDataIfNeeded(database: SQLiteDBConnection): Promise<void> {
  const settingsResult = await database.query(
    `SELECT value FROM app_settings WHERE key = ?`,
    ['data_preloaded']
  );

  if (settingsResult.values && settingsResult.values.length > 0) {
    return; // Already done
  }

  await database.run(
    `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
    ['data_preloaded', 'true']
  );
}

/**
 * Default empty AppData for new users so all pages render with "Add" buttons.
 */
function getDefaultAppData(): AppData {
  return {
    income: [],
    totalIncome: 0,
    expenses: [],
    recurringExpenses: [],
    expensePeriods: [
      { id: 'period1', name: 'Period 1' },
      { id: 'period2', name: 'Period 2' },
    ],
    activePeriodId: 'period1',
    savingsGoals: [],
    savingsStatus: [],
    indiaExpenses: [],
    loanTransactions: [],
    homeLoan: {} as any,
    constructionTransactions: [],
    constructionSummary: {} as any,
    emiSchedule: [],
    actualExpenses: [],
    todos: [],
    notes: [],
    events: [],
    personalInfo: [],
    credentials: [],
    fitnessEntries: [],
    workoutPlans: [],
    settings: {
      eurToInrRate: 1,
      displayCurrency: '',
      regions: [],
      setupCompleted: false,
      appName: '',
      users: [],
      configDropdowns: {
        expenseCategories: [],
        todoCategories: [],
        personalInfoTypes: ['Bank info', 'ID card', 'Other'],
        credentialTypes: ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'],
        fitnessFields: [],
        noteCategories: [],
        customCostCategories: [],
        benefitTypes: ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'],
        familyMembers: [],
      },
    },
  };
}

/**
 * Get the current user ID for data storage.
 * Uses username (lowercase) for per-user isolation.
 * Restores from sessionStorage if module variable was reset (e.g. page reload).
 */
function getCurrentDataUserId(): string {
  if (!currentUserName) {
    currentUserName = sessionStorage.getItem('current_user') || '';
  }
  return currentUserName.toLowerCase() || 'default';
}

/**
 * Migrate app data to latest schema
 */
function migrateAppData(data: AppData): AppData {
  const defaultCredentialTypes = ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'];

  // Migrate income foodCard to benefits array
  if (data.income) {
    data.income = data.income.map((inc: any) => {
      // If benefits array doesn't exist but foodCard does, migrate it
      if (!inc.benefits && inc.foodCard !== undefined && inc.foodCard > 0) {
        return {
          ...inc,
          benefits: [{ type: 'Food Card', amount: inc.foodCard }],
        };
      }
      // If benefits doesn't exist, initialize as empty array
      if (!inc.benefits) {
        return { ...inc, benefits: [] };
      }
      return inc;
    });
  }

  // Ensure benefitTypes exists in settings
  if (data.settings?.configDropdowns && !data.settings.configDropdowns.benefitTypes) {
    data.settings.configDropdowns.benefitTypes = ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'];
  }

  if (data.settings?.configDropdowns) {
    if (!data.settings.configDropdowns.credentialTypes) {
      data.settings.configDropdowns.credentialTypes = defaultCredentialTypes;
    } else {
      defaultCredentialTypes.forEach((type) => {
        if (!data.settings!.configDropdowns!.credentialTypes.includes(type)) {
          data.settings!.configDropdowns!.credentialTypes.push(type);
        }
      });
    }
  }

  if (data.credentials && Array.isArray(data.credentials)) {
    data.credentials = data.credentials.map((item: any) => {
      const isCard = item?.type === 'Debit Card' || item?.type === 'Credit Card';
      if (isCard) {
        return { ...item, username: '', password: '' };
      }
      return { ...item, pin: '', cardNumber: '', cvv: '', expiryDate: '' };
    });
  }

  // A-6: lock fitness/workout person to General full name when available.
  const fullName = String(data.settings?.userName || '').trim();
  if (fullName) {
    if (data.fitnessEntries && Array.isArray(data.fitnessEntries)) {
      data.fitnessEntries = data.fitnessEntries.map((entry: any) => ({ ...entry, person: fullName }));
    }
    if (data.workoutPlans && Array.isArray(data.workoutPlans)) {
      data.workoutPlans = data.workoutPlans.map((plan: any) => ({ ...plan, person: fullName }));
    }
  }

  // Auto-detect family members from existing personalInfo and credentials if not set
  if (data.settings?.configDropdowns && !data.settings.configDropdowns.familyMembers) {
    const existingMembers = new Set<string>();
    
    // Extract from personalInfo.belongsTo
    if (data.personalInfo && Array.isArray(data.personalInfo)) {
      data.personalInfo.forEach((item: any) => {
        if (item.belongsTo && typeof item.belongsTo === 'string') {
          existingMembers.add(item.belongsTo);
        }
      });
    }
    
    // Extract from credentials.belongsTo
    if (data.credentials && Array.isArray(data.credentials)) {
      data.credentials.forEach((item: any) => {
        if (item.belongsTo && typeof item.belongsTo === 'string') {
          existingMembers.add(item.belongsTo);
        }
      });
    }
    
    // Use detected members if any, otherwise use defaults (limit to max 5)
    data.settings.configDropdowns.familyMembers = existingMembers.size > 0
      ? Array.from(existingMembers).slice(0, 5)
      : ['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1'];
  }

  // Ensure recurring expense rules array exists for P1-6.
  if (!data.recurringExpenses) {
    data.recurringExpenses = [];
  }

  // Migrate legacy bank info records to country-aware bank fields.
  if (data.personalInfo && Array.isArray(data.personalInfo)) {
    data.personalInfo = data.personalInfo.map((item: any) => {
      const isBankInfo = item?.type === 'Bank info' || item?.type === 'Bank Info';
      if (!isBankInfo) return item;

      const routingCode = String(item.bankRoutingCode || item.ifscCode || '').trim().toUpperCase();
      const inferredCountry = String(item.bankCountry || (item.ifscCode ? 'India' : 'Other')).trim();
      const normalizedCountry = inferredCountry.toLowerCase();
      let routingLabel = item.bankRoutingCodeLabel || 'Routing / Bank Code';

      if (normalizedCountry.includes('india')) routingLabel = 'IFSC Code';
      else if (normalizedCountry.includes('belgium')) routingLabel = 'National Bank Code';
      else if (normalizedCountry.includes('united kingdom') || normalizedCountry.includes('uk')) routingLabel = 'Sort Code';
      else if (normalizedCountry.includes('united states') || normalizedCountry.includes('usa')) routingLabel = 'Routing Number';
      else if (normalizedCountry.includes('canada')) routingLabel = 'Transit / Institution Code';

      return {
        ...item,
        bankCountry: inferredCountry || 'Other',
        bankRoutingCodeLabel: routingLabel,
        bankRoutingCode: routingCode,
        ifscCode: routingLabel === 'IFSC Code' ? routingCode : item.ifscCode,
        iban: item.iban ? String(item.iban).trim().toUpperCase() : item.iban,
        swiftBic: item.swiftBic ? String(item.swiftBic).trim().toUpperCase() : item.swiftBic,
      };
    });
  }

  return data;
}

export class SQLiteService implements DataService {
  private userId: string = '';

  async initialize(): Promise<void> {
    await initDatabase();
    this.userId = getCurrentDataUserId();
  }

  async getData(): Promise<AppData | null> {
    const database = await initDatabase();
    const userId = getCurrentDataUserId();

    let result = await database.query(
      `SELECT data_value FROM app_data WHERE user_id = ? AND data_key = ?`,
      [userId, 'app_data']
    );

    // Migration: if no data under username, check old deviceId storage and migrate it
    if ((!result.values || result.values.length === 0) && userId !== 'default') {
      const deviceIdVal = await getDeviceId();
      if (deviceIdVal !== userId) {
        const oldResult = await database.query(
          `SELECT data_value FROM app_data WHERE user_id = ? AND data_key = ?`,
          [deviceIdVal, 'app_data']
        );
        if (oldResult.values && oldResult.values.length > 0) {
          // Migrate old data to the username key
          const now = new Date().toISOString();
          await database.run(
            `INSERT OR REPLACE INTO app_data (user_id, data_key, data_value, updated_at)
             VALUES (?, ?, ?, ?)`,
            [userId, 'app_data', oldResult.values[0].data_value, now]
          );
          // Remove old deviceId entry
          await database.run(
            `DELETE FROM app_data WHERE user_id = ? AND data_key = ?`,
            [deviceIdVal, 'app_data']
          );
          result = oldResult;
          console.log('Migrated app data from deviceId to user:', userId);
        }
      }
    }

    if (result.values && result.values.length > 0) {
      try {
        const parsed = JSON.parse(result.values[0].data_value);
        return migrateAppData(parsed);
      } catch {
        return getDefaultAppData();
      }
    }

    // New user with no data yet — return empty defaults so all pages render with Add buttons
    return getDefaultAppData();
  }

  async updateData(partial: Partial<AppData>): Promise<void> {
    const database = await initDatabase();
    const userId = getCurrentDataUserId();

    // Get existing data
    const existing = await this.getData();
    const updated = existing ? { ...existing, ...partial } : partial;
    const dataJson = JSON.stringify(updated);
    const now = new Date().toISOString();

    // Upsert
    await database.run(
      `INSERT INTO app_data (user_id, data_key, data_value, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, data_key) DO UPDATE SET
         data_value = excluded.data_value,
         updated_at = excluded.updated_at`,
      [userId, 'app_data', dataJson, now]
    );
  }

  getCurrentUserId(): string {
    return this.userId || deviceId;
  }

  getPlatform(): Platform {
    const platform = Capacitor.getPlatform();
    if (platform === 'ios') return 'ios';
    if (platform === 'android') return 'android';
    return 'web';
  }

  isOffline(): boolean {
    // SQLite is always offline-first
    return true;
  }
}

export class SQLiteAuthService implements AuthService {
  async initialize(): Promise<void> {
    await initDatabase();
  }

  async isSetup(): Promise<boolean> {
    const database = await initDatabase();
    const result = await database.query(`SELECT COUNT(*) as count FROM users`);
    return !!(result.values && result.values.length > 0 && result.values[0].count > 0);
  }

  async getUserName(): Promise<string | null> {
    const database = await initDatabase();
    
    // First, try to get the full name from app data settings
    try {
      const sqliteData = new SQLiteService();
      const data = await sqliteData.getData();
      if (data?.settings?.userName) {
        // Convert to Title Case (Camel Case)
        return data.settings.userName
          .split(' ')
          .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ');
      }
    } catch {
      // Continue to fallback
    }
    
    // Fallback: get login name from app_settings
    const result = await database.query(`SELECT value FROM app_settings WHERE key = ?`, ['user_name']);
    if (result.values && result.values.length > 0) {
      const name = result.values[0].value || null;
      if (name) {
        return name
          .split(' ')
          .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ');
      }
    }
    
    // Last resort: get name from users table
    const userResult = await database.query(`SELECT name FROM users LIMIT 1`);
    if (userResult.values && userResult.values.length > 0) {
      const name = userResult.values[0].name || null;
      if (name) {
        return name
          .split(' ')
          .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ');
      }
    }
    return null;
  }

  async isAuthenticated(): Promise<boolean> {
    // For mobile, check if PIN has been verified in current session
    const verified = sessionStorage.getItem('auth_verified');
    return verified === 'true';
  }

  async getCurrentUser(): Promise<{ name: string; role: 'admin' | 'user' } | null> {
    if (!(await this.isAuthenticated())) return null;

    const userName = sessionStorage.getItem('current_user') || currentUserName;
    if (!userName) return null;

    const database = await initDatabase();
    const result = await database.query(
      `SELECT name, role FROM users WHERE name = ?`,
      [userName]
    );

    if (result.values && result.values.length > 0) {
      return {
        name: result.values[0].name,
        role: result.values[0].role as 'admin' | 'user',
      };
    }

    return null;
  }

  async login(pin: string, userName?: string): Promise<{ success: boolean; error?: string }> {
    const database = await initDatabase();

    // Use the single user if no userName provided
    let targetUser = userName;
    if (!targetUser) {
      const result = await database.query(`SELECT name FROM users LIMIT 1`);
      targetUser = result.values?.[0]?.name;
    }

    if (!targetUser) {
      return { success: false, error: 'No user found.' };
    }

    const check = await this.checkPin(database, targetUser, pin);
    if (check === 'unknown-user') return { success: false, error: 'User not found.' };
    if (typeof check === 'object') {
      return { success: false, error: `Too many wrong PINs. Try again in ${formatRemaining(check.lockedMs)}.` };
    }
    if (check === 'ok') {
      sessionStorage.setItem('auth_verified', 'true');
      sessionStorage.setItem('current_user', targetUser);
      currentUserName = targetUser;
      return { success: true };
    }

    return { success: false, error: 'Invalid PIN.' };
  }

  /** Restores the session after the OS-level Face ID / Touch ID check passed. Returns the login name, or null. */
  async establishSession(preferredName?: string): Promise<string | null> {
    const database = await initDatabase();
    let name: string | undefined;
    if (preferredName) {
      const byName = await database.query(`SELECT name FROM users WHERE LOWER(name) = LOWER(?)`, [preferredName]);
      name = byName.values?.[0]?.name;
    }
    if (!name) {
      // Single-user app: the stored biometric label may be the full name, not the login name.
      const first = await database.query(`SELECT name FROM users LIMIT 1`);
      name = first.values?.[0]?.name;
    }
    if (!name) return null;
    sessionStorage.setItem('auth_verified', 'true');
    sessionStorage.setItem('current_user', name);
    currentUserName = name;
    return name;
  }

  private async readLockout(database: SQLiteDBConnection): Promise<LockoutState> {
    const r = await database.query(`SELECT value FROM app_settings WHERE key = ?`, [LOCKOUT_KEY]);
    return parseLockout(r.values?.[0]?.value);
  }

  private async writeLockout(database: SQLiteDBConnection, state: LockoutState): Promise<void> {
    await database.run(`INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`, [LOCKOUT_KEY, JSON.stringify(state)]);
  }

  /**
   * Single place where a PIN is compared: honours the persisted escalating lockout, counts failures,
   * and silently upgrades a legacy SHA-256 hash to PBKDF2 after a successful check.
   */
  private async checkPin(
    database: SQLiteDBConnection,
    userName: string,
    pin: string,
  ): Promise<'ok' | 'wrong' | 'unknown-user' | { lockedMs: number }> {
    const lockout = await this.readLockout(database);
    const lockedMs = remainingLockMs(lockout, Date.now());
    if (lockedMs > 0) return { lockedMs };

    const result = await database.query(`SELECT pin_hash FROM users WHERE name = ?`, [userName]);
    if (!result.values || result.values.length === 0) return 'unknown-user';

    const verdict = await verifyPinHash(pin, result.values[0].pin_hash);
    if (!verdict.ok) {
      const next = registerFailure(lockout, Date.now());
      await this.writeLockout(database, next);
      const nowLocked = remainingLockMs(next, Date.now());
      return nowLocked > 0 ? { lockedMs: nowLocked } : 'wrong';
    }
    if (lockout.failed > 0) await this.writeLockout(database, EMPTY_LOCKOUT);
    if (verdict.needsMigration) {
      await database.run(`UPDATE users SET pin_hash = ? WHERE name = ?`, [await hashPin(pin), userName]);
    }
    return 'ok';
  }

  async setup(pin: string, userName?: string): Promise<{ success: boolean; error?: string }> {
    const database = await initDatabase();
    const name = (userName && userName.trim()) ? userName.trim() : 'User';

    // Hash PIN and store
    const pinHash = await hashPin(pin);

    // Check if user exists already
    const existing = await database.query(`SELECT id FROM users WHERE name = ?`, [name]);

    if (existing.values && existing.values.length > 0) {
      await database.run(
        `UPDATE users SET pin_hash = ?, mobile_pin_set = 1 WHERE name = ?`,
        [pinHash, name]
      );
    } else {
      await database.run(
        `INSERT INTO users (name, pin_hash, role, mobile_pin_set) VALUES (?, ?, 'admin', 1)`,
        [name, pinHash]
      );
    }

    // Store user name in app_settings for login screen
    await database.run(
      `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
      ['user_name', name]
    );

    sessionStorage.setItem('auth_verified', 'true');
    sessionStorage.setItem('current_user', name);
    currentUserName = name;
    return { success: true };
  }

  async logout(): Promise<void> {
    sessionStorage.removeItem('auth_verified');
    sessionStorage.removeItem('current_user');
    currentUserName = '';
  }

  async verifyPin(pin: string): Promise<boolean> {
    const userName = sessionStorage.getItem('current_user') || currentUserName;
    if (!userName) return false;

    const database = await initDatabase();
    return (await this.checkPin(database, userName, pin)) === 'ok';
  }

  async changePin(currentPin: string, newPin: string): Promise<{ success: boolean; error?: string }> {
    const userName = sessionStorage.getItem('current_user') || currentUserName;
    if (!userName) return { success: false, error: 'Not logged in.' };

    const isValid = await this.verifyPin(currentPin);
    if (!isValid) return { success: false, error: 'Current PIN is incorrect.' };

    if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin))
      return { success: false, error: 'PIN must be 4-6 digits.' };

    const database = await initDatabase();
    const pinHash = await hashPin(newPin);
    await database.run(`UPDATE users SET pin_hash = ?, mobile_pin_set = 1 WHERE name = ?`, [pinHash, userName]);
    return { success: true };
  }

  /** True when the phone can prove its owner is present (biometrics or the device passcode). */
  async canVerifyDeviceOwner(): Promise<boolean> {
    return BiometricService.isDeviceAuthAvailable();
  }

  /** Asks Face ID / Touch ID / the phone passcode. A success unlocks resetPin for a few minutes. */
  async verifyDeviceOwnerForReset(reason: string): Promise<boolean> {
    const ok = await BiometricService.authenticateDeviceOwner(reason);
    resetProofAt = ok ? Date.now() : 0;
    return ok;
  }

  /**
   * Last resort without proof of ownership: wipes everything on this phone so the app starts fresh. Rows are
   * overwritten (secure_delete) and the file is compacted (VACUUM), then the whole Documents app folder (Backups, PDFs,
   * attachments) is removed. Throws an error with `remaining` (what is still there) when a part could not be wiped.
   */
  async eraseAllData(): Promise<void> {
    const remaining: string[] = [];
    try {
      const database = await initDatabase();
      await database.execute('PRAGMA secure_delete = ON;', false);
      await database.execute(`DELETE FROM app_data; DELETE FROM users; DELETE FROM settings; DELETE FROM app_settings;`);
      try { await database.execute('VACUUM;', false); } catch { remaining.push('database-free-pages'); }
    } catch {
      remaining.push('database');
    }
    if (!(await fileStorage.removeAppFolder())) remaining.push('files');
    try { await BiometricService.deleteCredentials(); } catch { /* nothing stored */ }
    resetProofAt = 0;
    await this.logout();
    if (remaining.length > 0) throw Object.assign(new Error(`Erase incomplete: ${remaining.join(', ')}`), { remaining });
  }

  async resetPin(newPin: string): Promise<{ success: boolean; error?: string }> {
    if (!newPin || newPin.length !== 4 || !/^\d+$/.test(newPin))
      return { success: false, error: 'PIN must be exactly 4 digits.' };

    // Proof of ownership is enforced here, not only in the UI: a fresh Face ID / passcode check is required.
    if (!resetProofAt || Date.now() - resetProofAt > RESET_PROOF_MS) {
      return { success: false, error: 'Device verification required.' };
    }
    resetProofAt = 0;

    const database = await initDatabase();
    // Get the existing user (any user)
    const result = await database.query(`SELECT name FROM users LIMIT 1`, []);
    if (!result.values || result.values.length === 0)
      return { success: false, error: 'No user found to reset PIN for.' };

    const userName = result.values[0].name;
    const pinHash = await hashPin(newPin);
    await database.run(`UPDATE users SET pin_hash = ?, mobile_pin_set = 1 WHERE name = ?`, [pinHash, userName]);
    await this.writeLockout(database, EMPTY_LOCKOUT);

    // Restore session so the user is logged in immediately after reset
    sessionStorage.setItem('auth_verified', 'true');
    sessionStorage.setItem('current_user', userName);
    currentUserName = userName;
    return { success: true };
  }
}
