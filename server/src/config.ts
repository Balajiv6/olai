import path from 'path';
import crypto from 'crypto';

/**
 * Root folder for all persisted server data (auth, per-user app data, attachments).
 * Defaults to `server/data`. Tests set OLAI_DATA_DIR to a temporary folder so they
 * never read, modify or delete real user data.
 */
// POCKETPILOT_DATA_DIR is the legacy name of OLAI_DATA_DIR and is still honoured as a fallback.
const configuredDataDir = process.env.OLAI_DATA_DIR || process.env.POCKETPILOT_DATA_DIR;
export const DATA_DIR = configuredDataDir
  ? path.resolve(configuredDataDir)
  : path.join(__dirname, '../data');

export const isProduction = (): boolean => process.env.NODE_ENV === 'production';

/** Origins allowed to call the API from a browser. Override with CORS_ORIGINS (comma separated). */
const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'capacitor://localhost', // iOS Capacitor webview
  'http://localhost',      // Android Capacitor webview
];

export function getAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS;
  if (raw && raw.trim()) {
    return raw.split(',').map((o) => o.trim()).filter(Boolean);
  }
  return DEFAULT_ORIGINS;
}

/**
 * Session secret from SESSION_SECRET. Required in production (throws). Outside production a random
 * per-boot secret is generated (sessions end when the server restarts) and a warning is logged.
 */
export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (isProduction()) {
    throw new Error('SESSION_SECRET (at least 16 characters) is required when NODE_ENV=production.');
  }
  if (process.env.NODE_ENV !== 'test') {
    console.warn('[security] SESSION_SECRET not set: using a random per-boot secret (sessions reset on restart).');
  }
  return crypto.randomBytes(32).toString('hex');
}

/** Test-only endpoints can never be enabled in production. */
export function testEndpointsEnabled(): boolean {
  if (process.env.ENABLE_TEST_ENDPOINTS !== '1') return false;
  if (isProduction()) {
    console.error('[security] ENABLE_TEST_ENDPOINTS is ignored when NODE_ENV=production.');
    return false;
  }
  return true;
}

export function getListenHost(): string {
  return process.env.HOST && process.env.HOST.trim() ? process.env.HOST.trim() : '127.0.0.1';
}

export type SameSiteMode = 'strict' | 'lax' | 'none';
export function getSameSite(): SameSiteMode {
  const v = (process.env.COOKIE_SAMESITE || 'strict').toLowerCase();
  return v === 'lax' || v === 'none' ? v : 'strict';
}
