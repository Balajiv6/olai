import { describe, it, expect, beforeEach } from 'vitest';
import { readMigrated } from './legacyStorage';

describe('readMigrated', () => {
  beforeEach(() => localStorage.clear());

  it('returns the new key when present and leaves the old one alone', () => {
    localStorage.setItem('olai_x', 'new');
    localStorage.setItem('old_x', 'old');
    expect(readMigrated('olai_x', 'old_x')).toBe('new');
    expect(localStorage.getItem('old_x')).toBe('old');
  });
  it('migrates the old value once', () => {
    localStorage.setItem('old_x', 'old');
    expect(readMigrated('olai_x', 'old_x')).toBe('old');
    expect(localStorage.getItem('olai_x')).toBe('old');
    expect(localStorage.getItem('old_x')).toBeNull();
  });
  it('returns null when neither exists', () => {
    expect(readMigrated('olai_x', 'old_x')).toBeNull();
  });
});
