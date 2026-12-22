import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useReveal, copyText, cancelClipboardClear, REVEAL_MS, CLIPBOARD_CLEAR_MS } from './useReveal';

describe('useReveal', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('reveals an id and hides it automatically after the timeout', () => {
    const { result } = renderHook(() => useReveal());
    expect(result.current.isRevealed('a')).toBe(false);
    act(() => result.current.toggle('a'));
    expect(result.current.isRevealed('a')).toBe(true);
    act(() => { vi.advanceTimersByTime(REVEAL_MS - 1); });
    expect(result.current.isRevealed('a')).toBe(true);
    act(() => { vi.advanceTimersByTime(2); });
    expect(result.current.isRevealed('a')).toBe(false);
  });

  it('toggles off manually and tracks ids independently', () => {
    const { result } = renderHook(() => useReveal(1000));
    act(() => { result.current.toggle('a'); result.current.toggle('b'); });
    act(() => result.current.toggle('a'));
    expect(result.current.isRevealed('a')).toBe(false);
    expect(result.current.isRevealed('b')).toBe(true);
    act(() => result.current.hide('zzz')); // hiding something that is not revealed is a no-op
    expect(result.current.isRevealed('b')).toBe(true);
  });

  it('restarts the countdown when revealed again and clears timers on unmount', () => {
    const { result, unmount } = renderHook(() => useReveal(1000));
    act(() => result.current.reveal('a'));
    act(() => { vi.advanceTimersByTime(800); });
    act(() => result.current.reveal('a'));
    act(() => { vi.advanceTimersByTime(800); });
    expect(result.current.isRevealed('a')).toBe(true);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('copyText', () => {
  afterEach(() => { cancelClipboardClear(); vi.useRealTimers(); });
  it('writes to the clipboard and reports success', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await expect(copyText('secret')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('secret');
  });
  it('reports failure when the browser refuses', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    await expect(copyText('x')).resolves.toBe(false);
  });

  it('clears the clipboard after 30 seconds', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await copyText('secret');
    vi.advanceTimersByTime(CLIPBOARD_CLEAR_MS - 1);
    expect(writeText).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    expect(writeText).toHaveBeenLastCalledWith('');
  });

  it('a newer copy restarts the wipe timer and a failed copy schedules nothing', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await copyText('one');
    vi.advanceTimersByTime(20000);
    await copyText('two');
    vi.advanceTimersByTime(20000);
    expect(writeText).not.toHaveBeenCalledWith('');
    vi.advanceTimersByTime(10001);
    expect(writeText).toHaveBeenCalledWith('');
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('x')) } });
    await copyText('three');
    expect(vi.getTimerCount()).toBe(0);
  });
});
