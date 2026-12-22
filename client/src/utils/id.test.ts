import { describe, it, expect, vi, afterEach } from 'vitest';
import { newId } from './id';

describe('newId', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('uses crypto.randomUUID when available', () => {
    vi.stubGlobal('crypto', { randomUUID: () => 'uuid-1' });
    expect(newId()).toBe('uuid-1');
  });

  it('falls back to a unique time + random id without crypto', () => {
    vi.stubGlobal('crypto', undefined);
    const ids = new Set(Array.from({ length: 50 }, () => newId()));
    expect(ids.size).toBe(50);
    expect([...ids][0]).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
  });

  it('is unique in the normal environment', () => {
    expect(newId()).not.toBe(newId());
  });
});
