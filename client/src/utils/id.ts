/** Collision-safe record id; falls back to time + random where crypto.randomUUID is unavailable. */
export const newId = (): string => {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 10)}`;
};
