import { describe, it, expect, vi } from 'vitest';
import { ERASE_WORD, clearBrowserStorage, eraseEverything, isEraseConfirmed, type EraseSteps } from './eraseAll';

const steps = (over: Partial<EraseSteps> = {}): EraseSteps => ({
  wipeData: vi.fn().mockResolvedValue(undefined),
  deleteCredentials: vi.fn().mockResolvedValue(undefined),
  cancelNotifications: vi.fn().mockResolvedValue(undefined),
  clearPreferences: vi.fn().mockResolvedValue(undefined),
  clearBrowserStorage: vi.fn().mockResolvedValue(undefined),
  ...over,
});

describe('typed confirmation', () => {
  it('needs the English word exactly (surrounding spaces are fine, case is not)', () => {
    expect(ERASE_WORD).toBe('ERASE');
    expect(isEraseConfirmed('ERASE')).toBe(true);
    expect(isEraseConfirmed('  ERASE ')).toBe(true);
    expect(isEraseConfirmed('erase')).toBe(false);
    expect(isEraseConfirmed('ERAS')).toBe(false);
    expect(isEraseConfirmed('')).toBe(false);
  });
});

describe('eraseEverything', () => {
  it('runs every step, data first', async () => {
    const order: string[] = [];
    const s = steps();
    (Object.keys(s) as (keyof EraseSteps)[]).forEach((k) => { s[k] = vi.fn(async () => { order.push(k); }); });
    const r = await eraseEverything(s);
    expect(r).toEqual({ ok: true, failed: [], remaining: [] });
    expect(order).toEqual(['wipeData', 'deleteCredentials', 'cancelNotifications', 'clearPreferences', 'clearBrowserStorage']);
  });

  it('keeps going when a step fails, and reports it', async () => {
    const s = steps({ deleteCredentials: vi.fn().mockRejectedValue(new Error('keychain')) });
    const r = await eraseEverything(s);
    expect(r).toEqual({ ok: true, failed: ['deleteCredentials'], remaining: [] });
    expect(s.clearBrowserStorage).toHaveBeenCalled();
  });

  it('is not ok when the data itself could not be wiped, but still clears the keys', async () => {
    const s = steps({ wipeData: vi.fn().mockRejectedValue(new Error('offline')) });
    const r = await eraseEverything(s);
    expect(r.ok).toBe(false);
    expect(r.failed).toEqual(['wipeData']);
    expect(s.deleteCredentials).toHaveBeenCalled();
  });

  it('reports what a failing wipe says is still there', async () => {
    const s = steps({ wipeData: vi.fn().mockRejectedValue(Object.assign(new Error('partial'), { remaining: ['files', 7] })) });
    const r = await eraseEverything(s);
    expect(r.ok).toBe(false);
    expect(r.remaining).toEqual(['files']);
  });
});

describe('clearBrowserStorage', () => {
  it('leaves no key, database, cache or worker behind', async () => {
    const store: Record<string, string> = { 'app.privacy': '{}', theme: 'dark', device_id: 'x' };
    const session: Record<string, string> = { auth_verified: 'true', current_user: 'a' };
    const dbs = ['one', 'two'];
    const cacheKeys = ['workbox-precache', 'runtime'];
    const unregister = vi.fn().mockResolvedValue(true);
    await clearBrowserStorage({
      localStorage: { clear: () => { for (const k of Object.keys(store)) delete store[k]; } },
      sessionStorage: { clear: () => { for (const k of Object.keys(session)) delete session[k]; } },
      indexedDB: { databases: async () => dbs.map((name) => ({ name })), deleteDatabase: (n: string) => { dbs.splice(dbs.indexOf(n), 1); } },
      caches: { keys: async () => [...cacheKeys], delete: async (k: string) => { cacheKeys.splice(cacheKeys.indexOf(k), 1); return true; } },
      navigator: { serviceWorker: { getRegistrations: async () => [{ unregister }, { unregister }] } },
    });
    expect(store).toEqual({});
    expect(session).toEqual({});
    expect(dbs).toEqual([]);
    expect(cacheKeys).toEqual([]);
    expect(unregister).toHaveBeenCalledTimes(2);
  });

  it('survives missing or throwing stores and works on the real jsdom storage', async () => {
    await expect(clearBrowserStorage({})).resolves.toBeUndefined();
    await expect(clearBrowserStorage({ localStorage: { clear: () => { throw new Error('blocked'); } }, caches: { keys: async () => { throw new Error('x'); }, delete: async () => false } })).resolves.toBeUndefined();
    localStorage.setItem('a', '1'); sessionStorage.setItem('b', '2');
    await clearBrowserStorage();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
