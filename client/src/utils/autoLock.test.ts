import { describe, it, expect, beforeEach } from 'vitest';
import { getAutoLockMinutes, setAutoLockMinutes, shouldAutoLock, DEFAULT_AUTO_LOCK_MINUTES, AUTO_LOCK_KEY } from './autoLock';

describe('auto-lock setting', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to 1 minute and round-trips a valid choice', () => {
    expect(getAutoLockMinutes()).toBe(DEFAULT_AUTO_LOCK_MINUTES);
    expect(DEFAULT_AUTO_LOCK_MINUTES).toBe(1);
    setAutoLockMinutes(5);
    expect(getAutoLockMinutes()).toBe(5);
    setAutoLockMinutes(0);
    expect(getAutoLockMinutes()).toBe(0);
  });

  it('ignores invalid values', () => {
    setAutoLockMinutes(7);
    expect(localStorage.getItem(AUTO_LOCK_KEY)).toBeNull();
    localStorage.setItem(AUTO_LOCK_KEY, 'abc');
    expect(getAutoLockMinutes()).toBe(1);
  });

  it('works with an injected storage and without any storage', () => {
    const mem: Record<string, string> = {};
    const s = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    setAutoLockMinutes(15, s);
    expect(getAutoLockMinutes(s)).toBe(15);
    setAutoLockMinutes(2, undefined);
  });
});

describe('shouldAutoLock', () => {
  it('locks once the time in the background reaches the limit', () => {
    expect(shouldAutoLock(null, 1_000_000, 1)).toBe(false);
    expect(shouldAutoLock(0, 59_999, 1)).toBe(false);
    expect(shouldAutoLock(0, 60_000, 1)).toBe(true);
    expect(shouldAutoLock(100, 100, 0)).toBe(true);
    expect(shouldAutoLock(0, 4 * 60_000, 5)).toBe(false);
  });
});
