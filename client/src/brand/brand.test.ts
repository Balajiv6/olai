import { describe, it, expect } from 'vitest';
import { APP_NAME, APP_SHORT_NAME, APP_TAGLINE, BRAND, brandSlug } from './brand';

describe('brand', () => {
  it('reads the name, tagline and bundle id from the config file', () => {
    expect(BRAND.appName).toBe(APP_NAME);
    expect(APP_NAME.length).toBeGreaterThan(0);
    expect(APP_SHORT_NAME.length).toBeGreaterThan(0);
    expect(APP_TAGLINE.length).toBeGreaterThan(0);
    expect(BRAND.bundleId).toMatch(/^[a-z0-9]+(\.[a-z0-9]+)+$/i);
  });
  it('builds a file-name-safe slug', () => {
    expect(brandSlug('Our Budget!')).toBe('our-budget');
    expect(brandSlug('  ')).toBe('app');
    expect(brandSlug()).toBe(brandSlug(APP_NAME));
  });
});
