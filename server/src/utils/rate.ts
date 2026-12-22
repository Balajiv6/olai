/**
 * Interest rates are stored as decimals (0.0935 = 9.35%). Excel imports and older data may hold
 * percentages (9.35). Anything >= 1 is treated as a percentage, matching the client calculator.
 */
export function normalizeRate(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n >= 1 ? n / 100 : n;
}
