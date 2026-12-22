/** Helpers for building exports (backup, "my data", full PDF). */

/** Copy of the data with the credentials vault emptied, for exports that must not carry secrets. */
export function withoutCredentials<T extends { credentials?: unknown }>(data: T): T {
  return { ...data, credentials: [] };
}
