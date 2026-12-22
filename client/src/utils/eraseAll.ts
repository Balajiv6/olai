/**
 * "Erase everything": the typed confirmation rule and the wipe sequence. The platform specifics (server call,
 * Keychain, notifications) are passed in, so the order and the failure handling are testable without a device.
 */

/** The word the user must type, in English whatever the app language. */
export const ERASE_WORD = 'ERASE';

export function isEraseConfirmed(typed: string): boolean {
  return typed.trim() === ERASE_WORD;
}

export interface EraseSteps {
  /** The stored document, attachments, and on a phone the PIN and user. Must succeed for the erase to count. */
  wipeData: () => Promise<void>;
  /** Keychain items: biometric login credentials (PIN hash lives in the wiped database). Native only. */
  deleteCredentials: () => Promise<void>;
  /** Every scheduled notification. Native only. */
  cancelNotifications: () => Promise<void>;
  /** Capacitor Preferences (biometric switch and similar). Native only. */
  clearPreferences: () => Promise<void>;
  /** localStorage, sessionStorage, IndexedDB, Cache Storage and service workers. */
  clearBrowserStorage: () => Promise<void>;
}

export type EraseStep = keyof EraseSteps;
export interface EraseResult {
  /** True when the data itself was wiped; the rest is best effort and reported in `failed`. */
  ok: boolean;
  failed: EraseStep[];
  /** What a failing step said is still there (for example `files`, `database`), so the message can name it. */
  remaining: string[];
}

/** Runs every step even when one fails, so a failing Keychain call never leaves the data behind (or the reverse). */
export async function eraseEverything(steps: EraseSteps): Promise<EraseResult> {
  const order: EraseStep[] = ['wipeData', 'deleteCredentials', 'cancelNotifications', 'clearPreferences', 'clearBrowserStorage'];
  const failed: EraseStep[] = [];
  const remaining: string[] = [];
  for (const name of order) {
    try { await steps[name](); } catch (e) {
      failed.push(name);
      const left = (e as { remaining?: unknown } | null)?.remaining;
      if (Array.isArray(left)) remaining.push(...left.filter((x): x is string => typeof x === 'string'));
    }
  }
  return { ok: !failed.includes('wipeData'), failed, remaining };
}

/** Minimal shape of the browser globals used by `clearBrowserStorage`, so tests can pass fakes. */
export interface BrowserEnv {
  localStorage?: Pick<Storage, 'clear'>;
  sessionStorage?: Pick<Storage, 'clear'>;
  indexedDB?: { databases?: () => Promise<{ name?: string }[]>; deleteDatabase: (name: string) => unknown };
  caches?: { keys: () => Promise<string[]>; delete: (key: string) => Promise<boolean> };
  navigator?: { serviceWorker?: { getRegistrations: () => Promise<{ unregister: () => Promise<boolean> }[]> } };
}

/** Clears everything the page stored in this browser or webview. Each store is cleared independently. */
export async function clearBrowserStorage(env: BrowserEnv = globalThis as unknown as BrowserEnv): Promise<void> {
  const attempt = async (fn: () => unknown) => { try { await fn(); } catch { /* store unavailable, carry on */ } };
  await attempt(() => env.localStorage?.clear());
  await attempt(() => env.sessionStorage?.clear());
  await attempt(async () => {
    const idb = env.indexedDB;
    if (!idb?.databases) return;
    for (const db of await idb.databases()) if (db.name) idb.deleteDatabase(db.name);
  });
  await attempt(async () => {
    if (!env.caches) return;
    for (const key of await env.caches.keys()) await env.caches.delete(key);
  });
  await attempt(async () => {
    const sw = env.navigator?.serviceWorker;
    if (!sw) return;
    for (const reg of await sw.getRegistrations()) await reg.unregister();
  });
}

/** Returns to the app root with a fresh page load, so every in-memory state is gone and onboarding starts. */
export function reloadApp(): void {
  window.location.assign('/');
}
