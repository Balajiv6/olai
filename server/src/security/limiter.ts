/**
 * In-memory brute-force protection: escalating lockouts and fixed-window rate limits.
 * All state is process-local; resetSecurityState() clears it (used on first-time setup and by tests).
 */

/** Lock durations after each successive lockout: 1 min, 5 min, 15 min, 1 h, 6 h, 24 h (cap). */
export const LOCK_STEPS_MS = [60_000, 300_000, 900_000, 3_600_000, 21_600_000, 86_400_000];
const LEVEL_DECAY_MS = 24 * 3_600_000;
const MAX_ENTRIES = 10_000;

export function lockDurationMs(level: number): number {
  return LOCK_STEPS_MS[Math.min(Math.max(level, 0), LOCK_STEPS_MS.length - 1)];
}

interface Entry { fails: number; level: number; lockedUntil: number; lastFail: number }

export interface LockState { locked: boolean; until: number; remaining: number }

export class LockoutTracker {
  private entries = new Map<string, Entry>();
  constructor(private readonly maxAttempts: number) {}

  private get(key: string): Entry {
    let e = this.entries.get(key);
    if (!e) {
      if (this.entries.size >= MAX_ENTRIES) this.prune();
      e = { fails: 0, level: 0, lockedUntil: 0, lastFail: 0 };
      this.entries.set(key, e);
    }
    return e;
  }

  private prune(): void {
    const now = Date.now();
    for (const [k, e] of this.entries) {
      if (e.lockedUntil < now && now - e.lastFail > LEVEL_DECAY_MS) this.entries.delete(k);
    }
    if (this.entries.size >= MAX_ENTRIES) this.entries.clear();
  }

  check(key: string): LockState {
    const e = this.entries.get(key);
    const now = Date.now();
    if (e && e.lockedUntil > now) return { locked: true, until: e.lockedUntil, remaining: 0 };
    return { locked: false, until: 0, remaining: this.maxAttempts - (e?.fails ?? 0) };
  }

  /** Count an attempt. Call BEFORE awaiting the (slow) credential check so parallel guesses all count. */
  recordFailure(key: string): LockState {
    const e = this.get(key);
    const now = Date.now();
    if (now - e.lastFail > LEVEL_DECAY_MS) e.level = 0;
    e.lastFail = now;
    e.fails += 1;
    if (e.fails >= this.maxAttempts) {
      e.lockedUntil = now + lockDurationMs(e.level);
      e.level += 1;
      e.fails = 0;
      return { locked: true, until: e.lockedUntil, remaining: 0 };
    }
    return { locked: false, until: 0, remaining: this.maxAttempts - e.fails };
  }

  recordSuccess(key: string): void {
    this.entries.delete(key);
  }

  reset(): void {
    this.entries.clear();
  }
}

/** Fixed-window counter: allows `max` hits per `windowMs` per key. */
export class WindowLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly max: number, private readonly windowMs: number) {}

  /** Returns true when the hit is allowed. */
  hit(key: string): boolean {
    const now = Date.now();
    if (this.hits.size >= MAX_ENTRIES) {
      for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
      if (this.hits.size >= MAX_ENTRIES) this.hits.clear();
    }
    const cur = this.hits.get(key);
    if (!cur || cur.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }
    cur.count += 1;
    return cur.count <= this.max;
  }

  reset(): void {
    this.hits.clear();
  }
}

export const LOGIN_IP_MAX_ATTEMPTS = 5;
export const ACCOUNT_MAX_ATTEMPTS = 10;
export const loginIpTracker = new LockoutTracker(LOGIN_IP_MAX_ATTEMPTS);
export const pinCheckTracker = new LockoutTracker(LOGIN_IP_MAX_ATTEMPTS);
export const otpRequestLimiter = new WindowLimiter(5, 15 * 60_000);
export const otpVerifyLimiter = new WindowLimiter(20, 15 * 60_000);
export const resetPinLimiter = new WindowLimiter(10, 15 * 60_000);

export function resetSecurityState(): void {
  loginIpTracker.reset();
  pinCheckTracker.reset();
  otpRequestLimiter.reset();
  otpVerifyLimiter.reset();
  resetPinLimiter.reset();
}

export function formatDuration(ms: number): string {
  const s = Math.ceil(ms / 1000);
  if (s < 90) return `${s} seconds`;
  const m = Math.ceil(s / 60);
  if (m < 90) return `${m} minutes`;
  return `${Math.ceil(m / 60)} hours`;
}
