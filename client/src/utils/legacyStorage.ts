/**
 * One-time migration of a renamed localStorage key. Returns the value under `newKey`; when absent, reads
 * `oldKey`, copies it to `newKey` and removes the old entry. Never throws (storage may be unavailable).
 */
export function readMigrated(newKey: string, oldKey: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const current = localStorage.getItem(newKey);
    if (current !== null) return current;
    const legacy = localStorage.getItem(oldKey);
    if (legacy === null) return null;
    localStorage.setItem(newKey, legacy);
    localStorage.removeItem(oldKey);
    return legacy;
  } catch {
    return null;
  }
}
