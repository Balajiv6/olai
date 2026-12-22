import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { resetCountUpSession, useCountUp } from './useCountUp';

const reduced = (on: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
};

beforeEach(() => { vi.useFakeTimers(); reduced(false); resetCountUpSession(); });
afterEach(() => { vi.useRealTimers(); });

describe('useCountUp', () => {
  it('counts from 0 to the target on the first mount of the session', () => {
    const { result } = renderHook(() => useCountUp(100, { duration: 400 }));
    expect(result.current).toBe(0);
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBeGreaterThan(0);
    expect(result.current).toBeLessThan(100);
    act(() => { vi.advanceTimersByTime(400); });
    expect(result.current).toBe(100);
  });
  it('does not replay on later mounts and retargets from the shown value', () => {
    renderHook(() => useCountUp(10));
    const { result, rerender } = renderHook(({ n }) => useCountUp(n, { duration: 400 }), { initialProps: { n: 50 } });
    expect(result.current).toBe(50);
    rerender({ n: 100 });
    act(() => { vi.advanceTimersByTime(160); });
    const mid = result.current;
    expect(mid).toBeGreaterThan(50);
    expect(mid).toBeLessThan(100);
    rerender({ n: 0 }); // interrupted: heads back from where it is, not from 50 or 100
    act(() => { vi.advanceTimersByTime(32); });
    expect(result.current).toBeLessThan(mid);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toBe(0);
  });
  it('returns the target at once with reduced motion or when disabled', () => {
    reduced(true);
    expect(renderHook(() => useCountUp(42)).result.current).toBe(42);
    reduced(false);
    expect(renderHook(() => useCountUp(7, { enabled: false })).result.current).toBe(7);
  });
  it('rounds to the requested decimals', () => {
    const { result } = renderHook(() => useCountUp(1.5, { decimals: 1, duration: 200 }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toBe(1.5);
  });
});
