import { describe, it, expect } from 'vitest';
import { APP_NAME, displayAppName } from './appBrand';

describe('displayAppName', () => {
  it('falls back to the brand when empty or missing', () => {
    expect(displayAppName(undefined)).toBe(APP_NAME);
    expect(displayAppName(null)).toBe(APP_NAME);
    expect(displayAppName('   ')).toBe(APP_NAME);
  });
  it('maps old default names to the new brand', () => {
    expect(displayAppName('PocketPilot')).toBe('Olai');
    expect(displayAppName('Pocket Pilot')).toBe('Olai');
    expect(displayAppName('Balaji Family Finance')).toBe('Olai');
    expect(displayAppName('MyDay Hub')).toBe('Olai');
    expect(displayAppName(' myday hub ')).toBe('Olai');
  });
  it('keeps a custom name', () => {
    expect(displayAppName('Our Budget')).toBe('Our Budget');
    expect(displayAppName('  Our Budget ')).toBe('Our Budget');
  });
});
