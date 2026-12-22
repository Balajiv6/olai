import { describe, it, expect, afterEach, vi } from 'vitest';
import { canHover, installOriginTracker, installSpotlight, prefersReducedMotion } from './motion';

const mockMatchMedia = (matches: (q: string) => boolean) => {
  window.matchMedia = ((q: string) => ({ matches: matches(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
};

const original = window.matchMedia;
afterEach(() => { window.matchMedia = original; document.body.innerHTML = ''; document.documentElement.removeAttribute('style'); vi.restoreAllMocks(); });

describe('motion feature checks', () => {
  it('is safe without matchMedia', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(prefersReducedMotion()).toBe(false);
    expect(canHover()).toBe(false);
  });
  it('reads reduced motion and hover from media queries', () => {
    mockMatchMedia((q) => q.includes('reduce'));
    expect(prefersReducedMotion()).toBe(true);
    expect(canHover()).toBe(false);
    mockMatchMedia((q) => q.includes('hover'));
    expect(canHover()).toBe(true);
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('installSpotlight', () => {
  it('is a no-op without a fine hover pointer', () => {
    mockMatchMedia(() => false);
    const off = installSpotlight();
    document.body.innerHTML = '<div class="pp-spot" id="s"></div>';
    document.getElementById('s')!.dispatchEvent(new Event('pointermove', { bubbles: true }));
    expect(document.getElementById('s')!.style.getPropertyValue('--mx')).toBe('');
    off();
  });
  it('writes --mx/--my on the closest .pp-spot and cleans up', () => {
    mockMatchMedia((q) => q.includes('hover'));
    const off = installSpotlight();
    document.body.innerHTML = '<div class="pp-spot" id="s"><span id="c"></span></div>';
    const ev = new MouseEvent('pointermove', { bubbles: true, clientX: 30, clientY: 20 });
    document.getElementById('c')!.dispatchEvent(ev);
    expect(document.getElementById('s')!.style.getPropertyValue('--mx')).toBe('30px');
    expect(document.getElementById('s')!.style.getPropertyValue('--my')).toBe('20px');
    off();
  });
  it('does nothing with reduced motion', () => {
    mockMatchMedia(() => true);
    document.body.innerHTML = '<div class="pp-spot" id="s"></div>';
    installSpotlight()();
    expect(document.getElementById('s')!.style.getPropertyValue('--mx')).toBe('');
  });
});

describe('installOriginTracker', () => {
  it('stores the pressed card centre and clears it on other targets', () => {
    const off = installOriginTracker();
    document.body.innerHTML = '<div class="pp-itemcard" id="c"></div><p id="p"></p>';
    document.getElementById('c')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(document.documentElement.style.getPropertyValue('--pp-ox')).toBe('0px');
    expect(document.documentElement.style.getPropertyValue('--pp-oy')).toBe('0px');
    document.getElementById('p')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(document.documentElement.style.getPropertyValue('--pp-ox')).toBe('');
    off();
  });
});
