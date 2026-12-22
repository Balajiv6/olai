import { describe, it, expect, vi, beforeEach } from 'vitest';

// Minimal in-memory stand-in for the SQLite plugin: only the statements SQLiteAuthService issues.
type Row = Record<string, unknown>;
let users: Row[];
let appSettings: Map<string, string>;
let appData: Row[];

const fakeDb = {
  open: vi.fn().mockResolvedValue(undefined),
  execute: vi.fn(async (sql: string) => {
    if (/DELETE FROM app_data/.test(sql)) { appData = []; users = []; appSettings = new Map(); }
    return {};
  }),
  query: vi.fn(async (sql: string, p: unknown[] = []) => {
    if (/COUNT\(\*\) as count FROM users/.test(sql)) return { values: [{ count: users.length }] };
    if (/SELECT name FROM users LIMIT 1/.test(sql)) return { values: users.slice(0, 1) };
    if (/LOWER\(name\) = LOWER/.test(sql)) return { values: users.filter((u) => String(u.name).toLowerCase() === String(p[0]).toLowerCase()) };
    if (/SELECT pin_hash FROM users WHERE name/.test(sql)) return { values: users.filter((u) => u.name === p[0]) };
    if (/SELECT name, role FROM users/.test(sql)) return { values: users.filter((u) => u.name === p[0]) };
    if (/SELECT value FROM app_settings/.test(sql)) { const v = appSettings.get(String(p[0])); return { values: v === undefined ? [] : [{ value: v }] }; }
    return { values: [] };
  }),
  run: vi.fn(async (sql: string, p: unknown[] = []) => {
    if (/INSERT OR REPLACE INTO app_settings/.test(sql)) appSettings.set(String(p[0]), String(p[1]));
    else if (/INSERT INTO users/.test(sql)) users.push({ name: p[0], pin_hash: p[1], role: 'admin' });
    else if (/UPDATE users SET pin_hash = \?, mobile_pin_set = 1/.test(sql)) { const u = users.find((x) => x.name === p[1]); if (u) u.pin_hash = p[0]; }
    else if (/UPDATE users SET pin_hash = \? WHERE name/.test(sql)) { const u = users.find((x) => x.name === p[1]); if (u) u.pin_hash = p[0]; }
    return {};
  }),
};

vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class {
    checkConnectionsConsistency = async () => ({ result: false });
    isConnection = async () => ({ result: false });
    retrieveConnection = async () => fakeDb;
    createConnection = async () => fakeDb;
  },
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' } }));
vi.mock('@capacitor/device', () => ({ Device: { getId: async () => ({ identifier: 'dev' }) } }));
const biometric = { isDeviceAuthAvailable: vi.fn(), authenticateDeviceOwner: vi.fn(), deleteCredentials: vi.fn() };
vi.mock('./BiometricService', () => ({ BiometricService: biometric }));
const removeAppFolder = vi.fn();
vi.mock('./FileStorageService', () => ({ fileStorage: { removeAppFolder: (...a: unknown[]) => removeAppFolder(...a) } }));

const { SQLiteAuthService } = await import('./SQLiteService');
const { hashPin } = await import('../utils/pinSecurity');

const legacyHash = async (pin: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin + 'myfinance_salt_v1'));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

beforeEach(() => {
  users = []; appSettings = new Map(); appData = [];
  sessionStorage.clear();
  vi.clearAllMocks();
  removeAppFolder.mockResolvedValue(true);
  vi.useRealTimers();
});

describe('SQLiteAuthService PIN handling', () => {
  it('setup stores a salted PBKDF2 hash, and login works with it', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    const stored = String(users[0].pin_hash);
    expect(stored.startsWith('pbkdf2-sha256$')).toBe(true);
    await svc.logout();
    expect((await svc.login('1234')).success).toBe(true);
    expect((await svc.login('9999')).success).toBe(false);
  });

  it('migrates a legacy SHA-256 hash on the next successful login', async () => {
    users.push({ name: 'Asha', pin_hash: await legacyHash('1234'), role: 'admin' });
    const svc = new SQLiteAuthService();
    expect((await svc.login('0000')).success).toBe(false);
    expect((await svc.login('1234')).success).toBe(true);
    expect(String(users[0].pin_hash).startsWith('pbkdf2-sha256$')).toBe(true);
    expect((await svc.login('1234')).success).toBe(true);
  });

  it('no longer accepts the last 32 hex characters of the hash as the PIN proof', async () => {
    const legacy = await legacyHash('1234');
    users.push({ name: 'Asha', pin_hash: legacy.slice(-32), role: 'admin' });
    const svc = new SQLiteAuthService();
    await svc.login('1234'); // sets current user attempt
    sessionStorage.setItem('current_user', 'Asha');
    expect(await svc.verifyPin('1234')).toBe(false);
  });

  it('locks with an escalating, persisted lockout and counts the wrong guess that triggers it', async () => {
    users.push({ name: 'Asha', pin_hash: await hashPin('1234', 1000), role: 'admin' });
    const svc = new SQLiteAuthService();
    for (let i = 0; i < 4; i++) expect((await svc.login('0000')).error).toBe('Invalid PIN.');
    const fifth = await svc.login('0000');
    expect(fifth.error).toMatch(/Too many wrong PINs. Try again in 1 min/);
    // even the right PIN is refused while locked, and the state survives a new service instance
    expect((await new SQLiteAuthService().login('1234')).success).toBe(false);
    expect(JSON.parse(appSettings.get('pin_lockout') as string).failed).toBe(5);
  });

  it('a successful login after the lock expires clears the counter', async () => {
    users.push({ name: 'Asha', pin_hash: await hashPin('1234', 1000), role: 'admin' });
    appSettings.set('pin_lockout', JSON.stringify({ failed: 2, lockedUntil: 0 }));
    const svc = new SQLiteAuthService();
    expect((await svc.login('1234')).success).toBe(true);
    expect(JSON.parse(appSettings.get('pin_lockout') as string).failed).toBe(0);
  });

  it('changePin stores a new salted hash after verifying the current PIN', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    expect((await svc.changePin('0000', '4321')).success).toBe(false);
    expect((await svc.changePin('1234', '4321')).success).toBe(true);
    expect(await svc.verifyPin('4321')).toBe(true);
  });
});

describe('SQLiteAuthService recovery', () => {
  it('resetPin is refused without a fresh device-owner check, even if the UI is bypassed', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    await svc.logout();
    const result = await svc.resetPin('1111');
    expect(result.success).toBe(false);
    expect((await svc.login('1234')).success).toBe(true);
  });

  it('after a successful device check one reset is allowed, then the proof is used up', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    await svc.logout();
    biometric.authenticateDeviceOwner.mockResolvedValue(true);
    expect(await svc.verifyDeviceOwnerForReset('why')).toBe(true);
    expect((await svc.resetPin('1111')).success).toBe(true);
    expect(sessionStorage.getItem('auth_verified')).toBe('true');
    expect((await svc.resetPin('2222')).success).toBe(false);
    await svc.logout();
    expect((await svc.login('1111')).success).toBe(true);
  });

  it('a failed or expired device check does not unlock the reset', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    biometric.authenticateDeviceOwner.mockResolvedValue(false);
    expect(await svc.verifyDeviceOwnerForReset('why')).toBe(false);
    expect((await svc.resetPin('1111')).success).toBe(false);

    vi.useFakeTimers();
    biometric.authenticateDeviceOwner.mockResolvedValue(true);
    await svc.verifyDeviceOwnerForReset('why');
    vi.advanceTimersByTime(6 * 60_000);
    expect((await svc.resetPin('1111')).success).toBe(false);
  });

  it('reports whether the phone can verify its owner', async () => {
    biometric.isDeviceAuthAvailable.mockResolvedValue(true);
    expect(await new SQLiteAuthService().canVerifyDeviceOwner()).toBe(true);
  });

  it('eraseAllData wipes users and settings and signs out', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    await svc.eraseAllData();
    expect(users).toHaveLength(0);
    expect(sessionStorage.getItem('auth_verified')).toBeNull();
    expect(biometric.deleteCredentials).toHaveBeenCalled();
    expect(await svc.isSetup()).toBe(false);
  });

  it('eraseAllData overwrites deleted rows, compacts the file and removes the app folder', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    fakeDb.execute.mockClear();
    await svc.eraseAllData();
    const sql = fakeDb.execute.mock.calls.map((c) => String(c[0]));
    const iSecure = sql.findIndex((x) => /secure_delete = ON/.test(x));
    const iDelete = sql.findIndex((x) => /DELETE FROM app_data/.test(x));
    const iVacuum = sql.findIndex((x) => /VACUUM/.test(x));
    expect(iSecure).toBeGreaterThanOrEqual(0);
    expect(iSecure).toBeLessThan(iDelete);
    expect(iDelete).toBeLessThan(iVacuum);
    expect(removeAppFolder).toHaveBeenCalledTimes(1);
  });

  it('eraseAllData still signs out but throws with what remains when files cannot be removed', async () => {
    removeAppFolder.mockResolvedValue(false);
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    await expect(svc.eraseAllData()).rejects.toMatchObject({ remaining: ['files'] });
    expect(users).toHaveLength(0);
    expect(sessionStorage.getItem('auth_verified')).toBeNull();
  });

  it('eraseAllData reports the database as remaining when the delete fails', async () => {
    const svc = new SQLiteAuthService();
    await svc.setup('1234', 'Asha');
    fakeDb.execute.mockImplementationOnce(async () => ({})).mockImplementationOnce(async () => { throw new Error('locked'); });
    await expect(svc.eraseAllData()).rejects.toMatchObject({ remaining: ['database'] });
    expect(removeAppFolder).toHaveBeenCalled();
  });

  it('establishSession (Face ID) falls back to the only user when the stored label is the full name', async () => {
    users.push({ name: 'asha', pin_hash: 'x', role: 'admin' });
    const svc = new SQLiteAuthService();
    expect(await svc.establishSession('Asha Rao')).toBe('asha');
    expect(await svc.isAuthenticated()).toBe(true);
    expect((await svc.getCurrentUser())?.name).toBe('asha');
    expect(await svc.establishSession('ASHA')).toBe('asha');
    users = [];
    expect(await svc.establishSession('x')).toBeNull();
  });
});
