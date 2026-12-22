/**
 * PIN hashing and lockout rules for the on-device (Capacitor/SQLite) login.
 * Pure functions on top of WebCrypto so they can be unit tested.
 *
 * Stored format: `pbkdf2-sha256$<iterations>$<saltHex>$<hashHex>` with a random salt per hash.
 * Legacy format (migrated on the next successful login): 64 hex chars of SHA-256(pin + fixed salt).
 */

export const PBKDF2_ITERATIONS = 150_000;
const PBKDF2_PREFIX = 'pbkdf2-sha256';
const LEGACY_SALT = 'myfinance_salt_v1';

const toHex = (bytes: Uint8Array): string => Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string): Uint8Array => {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
};

/** Compares two strings without returning early on the first difference. */
export function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function generateSaltHex(bytes = 16): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function pbkdf2Hex(pin: string, saltHex: string, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex) as BufferSource, iterations },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

/** Hashes a PIN with a fresh random salt. */
export async function hashPin(pin: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const salt = generateSaltHex();
  return `${PBKDF2_PREFIX}$${iterations}$${salt}$${await pbkdf2Hex(pin, salt, iterations)}`;
}

async function legacySha256(pin: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin + LEGACY_SALT));
  return toHex(new Uint8Array(digest));
}

export const isLegacyHash = (stored: string | null | undefined): boolean => !!stored && /^[0-9a-f]{64}$/.test(stored);

/**
 * Checks a PIN against a stored hash. `needsMigration` is true when it matched a legacy hash or a
 * PBKDF2 hash with fewer iterations than the current policy, so the caller can re-hash it.
 */
export async function verifyPinHash(
  pin: string,
  stored: string | null | undefined,
  iterations = PBKDF2_ITERATIONS,
): Promise<{ ok: boolean; needsMigration: boolean }> {
  if (!stored) return { ok: false, needsMigration: false };
  if (isLegacyHash(stored)) {
    return { ok: constantTimeEqual(await legacySha256(pin), stored), needsMigration: true };
  }
  const [prefix, iterStr, salt, hash] = stored.split('$');
  const iter = Number(iterStr);
  if (prefix !== PBKDF2_PREFIX || !Number.isInteger(iter) || iter < 1 || !/^[0-9a-f]+$/.test(salt || '') || !hash) {
    return { ok: false, needsMigration: false };
  }
  const ok = constantTimeEqual(await pbkdf2Hex(pin, salt, iter), hash);
  return { ok, needsMigration: ok && iter < iterations };
}

// ---- Lockout ----------------------------------------------------------------

export interface LockoutState { failed: number; lockedUntil: number }
export const EMPTY_LOCKOUT: LockoutState = { failed: 0, lockedUntil: 0 };

const MINUTE = 60_000;
/** Lock duration after the Nth consecutive failure: free tries, then 1, 5, 15, 60 minutes, then 4 hours. */
const FREE_ATTEMPTS = 4;
const LOCK_STEPS_MS = [1 * MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE, 240 * MINUTE];

export function lockoutDelayMs(failed: number): number {
  if (failed <= FREE_ATTEMPTS) return 0;
  return LOCK_STEPS_MS[Math.min(failed - FREE_ATTEMPTS, LOCK_STEPS_MS.length) - 1];
}

export const remainingLockMs = (state: LockoutState, now: number): number => Math.max(0, state.lockedUntil - now);

export function registerFailure(state: LockoutState, now: number): LockoutState {
  const failed = state.failed + 1;
  const delay = lockoutDelayMs(failed);
  return { failed, lockedUntil: delay ? now + delay : state.lockedUntil };
}

export function formatRemaining(ms: number): string {
  const secs = Math.ceil(ms / 1000);
  if (secs < 60) return `${secs} s`;
  const mins = Math.ceil(secs / 60);
  if (mins < 60) return `${mins} min`;
  return `${Math.ceil(mins / 60)} h`;
}

/** Parses the persisted lockout JSON defensively; anything malformed means "no lockout". */
export function parseLockout(raw: string | null | undefined): LockoutState {
  try {
    const v = JSON.parse(raw || '');
    if (Number.isFinite(v?.failed) && Number.isFinite(v?.lockedUntil)) return { failed: Math.max(0, v.failed), lockedUntil: v.lockedUntil };
  } catch { /* fall through */ }
  return { ...EMPTY_LOCKOUT };
}
