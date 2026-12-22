import fs from 'fs';
import path from 'path';
import { AuthData } from '../types';
import { DATA_DIR } from '../config';

export const AUTH_FILE = path.join(DATA_DIR, 'auth.json');

/** Returns the auth data, or null when it does not exist or cannot be parsed. */
export function readAuth(): AuthData | null {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8'));
    }
  } catch {
    // ignore
  }
  return null;
}

export function authFileExists(): boolean {
  return fs.existsSync(AUTH_FILE);
}

/** Atomic write (temp file + rename), owner-only permissions where the OS supports them. */
export function writeAuth(data: AuthData): void {
  const dir = path.dirname(AUTH_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmp = `${AUTH_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, AUTH_FILE);
}
