import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_PRIVACY, MASK_TEXT, PRIVACY_STORAGE_KEY, isMasked, loadPrivacy, maskText, sanitizePrivacy, savePrivacy } from './privacy';

describe('privacy prefs', () => {
  beforeEach(() => localStorage.clear());

  it('hides amounts by default, for 60 seconds, with demo off', () => {
    expect(DEFAULT_PRIVACY).toEqual({ hideAmounts: true, revealSeconds: 60, demo: false });
    expect(loadPrivacy()).toEqual(DEFAULT_PRIVACY);
  });
  it('repairs invalid stored values', () => {
    expect(sanitizePrivacy({ hideAmounts: 'no', revealSeconds: 7, demo: 1 })).toEqual(DEFAULT_PRIVACY);
    expect(sanitizePrivacy(null)).toEqual(DEFAULT_PRIVACY);
    expect(sanitizePrivacy({ hideAmounts: false, revealSeconds: 300, demo: true })).toEqual({ hideAmounts: false, revealSeconds: 300, demo: true });
  });
  it('round-trips through storage and survives corrupt JSON', () => {
    savePrivacy({ hideAmounts: false, revealSeconds: 120, demo: true });
    expect(loadPrivacy()).toEqual({ hideAmounts: false, revealSeconds: 120, demo: true });
    localStorage.setItem(PRIVACY_STORAGE_KEY, '{oops');
    expect(loadPrivacy()).toEqual(DEFAULT_PRIVACY);
  });
  it('masks only while hiding is on and not revealed', () => {
    expect(isMasked(DEFAULT_PRIVACY, false)).toBe(true);
    expect(isMasked(DEFAULT_PRIVACY, true)).toBe(false);
    expect(isMasked({ ...DEFAULT_PRIVACY, hideAmounts: false }, false)).toBe(false);
  });
  it('replaces text by the mask', () => {
    expect(maskText('€1,200', true)).toBe(MASK_TEXT);
    expect(maskText('€1,200', false)).toBe('€1,200');
  });
});
