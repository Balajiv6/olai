/** Auto-lock settings and rule, kept pure so they can be unit tested. */

export const AUTO_LOCK_KEY = 'autolock_minutes';
export const DEFAULT_AUTO_LOCK_MINUTES = 1;
/** Minutes in the background before the app asks for the PIN again. 0 = every time it leaves the foreground. */
export const AUTO_LOCK_OPTIONS = [0, 1, 2, 5, 15] as const;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function getAutoLockMinutes(storage: StorageLike | undefined = safeStorage()): number {
  const raw = storage?.getItem(AUTO_LOCK_KEY);
  if (raw === null || raw === undefined) return DEFAULT_AUTO_LOCK_MINUTES;
  const n = Number(raw);
  return (AUTO_LOCK_OPTIONS as readonly number[]).includes(n) ? n : DEFAULT_AUTO_LOCK_MINUTES;
}

export function setAutoLockMinutes(minutes: number, storage: StorageLike | undefined = safeStorage()): void {
  if ((AUTO_LOCK_OPTIONS as readonly number[]).includes(minutes)) storage?.setItem(AUTO_LOCK_KEY, String(minutes));
}

/** True when the app was hidden at `hiddenAt` and has now been away for at least `minutes`. */
export function shouldAutoLock(hiddenAt: number | null, now: number, minutes: number): boolean {
  if (hiddenAt === null) return false;
  return now - hiddenAt >= minutes * 60_000;
}

function safeStorage(): StorageLike | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; }
}
