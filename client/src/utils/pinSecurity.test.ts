import { describe, it, expect } from 'vitest';
import {
  constantTimeEqual, hashPin, verifyPinHash, isLegacyHash, lockoutDelayMs, registerFailure, remainingLockMs,
  formatRemaining, parseLockout, EMPTY_LOCKOUT, generateSaltHex,
} from './pinSecurity';

const sha256Legacy = async (pin: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin + 'myfinance_salt_v1'));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
};

describe('constantTimeEqual', () => {
  it('compares equal and different strings, including different lengths', () => {
    expect(constantTimeEqual('abc', 'abc')).toBe(true);
    expect(constantTimeEqual('abc', 'abd')).toBe(false);
    expect(constantTimeEqual('abc', 'abcd')).toBe(false);
    expect(constantTimeEqual('', '')).toBe(true);
  });
});

describe('PBKDF2 PIN hashing', () => {
  it('uses a fresh random salt per hash and verifies the right PIN only', async () => {
    const a = await hashPin('1234', 1000);
    const b = await hashPin('1234', 1000);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^pbkdf2-sha256\$1000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(await verifyPinHash('1234', a, 1000)).toEqual({ ok: true, needsMigration: false });
    expect((await verifyPinHash('1235', a, 1000)).ok).toBe(false);
    expect(generateSaltHex(8)).toHaveLength(16);
  });

  it('asks for a re-hash when the stored iteration count is below the policy', async () => {
    const weak = await hashPin('1234', 1000);
    expect(await verifyPinHash('1234', weak, 2000)).toEqual({ ok: true, needsMigration: true });
    expect((await verifyPinHash('0000', weak, 2000)).needsMigration).toBe(false);
  });

  it('accepts a legacy SHA-256 hash exactly and flags it for migration; a truncated hash is no longer accepted', async () => {
    const legacy = await sha256Legacy('4321');
    expect(isLegacyHash(legacy)).toBe(true);
    expect(await verifyPinHash('4321', legacy)).toEqual({ ok: true, needsMigration: true });
    expect((await verifyPinHash('1111', legacy)).ok).toBe(false);
    // the old "last 32 hex chars" acceptance is gone
    expect((await verifyPinHash('4321', legacy.slice(-32))).ok).toBe(false);
  });

  it('rejects missing or malformed stored values', async () => {
    for (const bad of [null, undefined, '', 'garbage', 'pbkdf2-sha256$x$zz$yy', 'other$1$ab$cd', 'pbkdf2-sha256$1$ab$']) {
      expect((await verifyPinHash('1234', bad)).ok).toBe(false);
    }
  });
});

describe('escalating lockout', () => {
  it('gives 4 free tries, then 1, 5, 15, 60 minutes and 4 hours', () => {
    const mins = [1, 2, 3, 4, 5, 6, 7, 8, 9, 20].map((n) => lockoutDelayMs(n) / 60000);
    expect(mins).toEqual([0, 0, 0, 0, 1, 5, 15, 60, 240, 240]);
  });

  it('registers failures, keeps counting while locked and reports remaining time', () => {
    let s = { ...EMPTY_LOCKOUT };
    for (let i = 0; i < 4; i++) s = registerFailure(s, 1000);
    expect(s).toEqual({ failed: 4, lockedUntil: 0 });
    s = registerFailure(s, 1000);
    expect(s.failed).toBe(5);
    expect(remainingLockMs(s, 1000)).toBe(60000);
    expect(remainingLockMs(s, 999999)).toBe(0);
    s = registerFailure(s, 61000);
    expect(s.lockedUntil).toBe(61000 + 5 * 60000);
  });

  it('formats remaining time and parses persisted state defensively', () => {
    expect(formatRemaining(30000)).toBe('30 s');
    expect(formatRemaining(61000)).toBe('2 min');
    expect(formatRemaining(61 * 60000)).toBe('2 h');
    expect(parseLockout('{"failed":6,"lockedUntil":5}')).toEqual({ failed: 6, lockedUntil: 5 });
    expect(parseLockout('nope')).toEqual(EMPTY_LOCKOUT);
    expect(parseLockout(null)).toEqual(EMPTY_LOCKOUT);
    expect(parseLockout('{"failed":-3,"lockedUntil":1}').failed).toBe(0);
  });
});
