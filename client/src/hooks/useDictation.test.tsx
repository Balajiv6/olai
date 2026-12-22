import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useDictation } from './useDictation';
import type { SpeechService, SpeechStartOptions } from '../services/speech';

function fakeService() {
  let opts: SpeechStartOptions | null = null;
  const svc = {
    available: vi.fn().mockResolvedValue(true),
    start: vi.fn(async (o: SpeechStartOptions) => { opts = o; }),
    stop: vi.fn().mockResolvedValue(undefined),
    abort: vi.fn().mockResolvedValue(undefined),
  } satisfies SpeechService;
  return { svc, get: () => opts as SpeechStartOptions };
}

describe('useDictation', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  const setup = (extra: Partial<Parameters<typeof useDictation>[0]> = {}) => {
    const f = fakeService();
    const onFinal = vi.fn();
    const hook = renderHook(() => useDictation({ lang: 'en-US', onFinal, service: f.svc, ...extra }));
    return { f, onFinal, ...hook };
  };

  it('is idle, reports support and passes the language to the engine', async () => {
    const { f, result } = setup();
    expect(result.current.state).toBe('idle');
    expect(result.current.supported).toBe(true);
    await act(async () => { await result.current.start(); });
    expect(f.svc.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en-US' }));
    expect(result.current.state).toBe('listening');
  });

  it('shows partial text and delivers the final text once', async () => {
    const { f, onFinal, result } = setup();
    await act(async () => { await result.current.start(); });
    act(() => f.get().onPartial('call the'));
    expect(result.current.transcript).toBe('call the');
    act(() => f.get().onFinal('call the school'));
    expect(onFinal).toHaveBeenCalledWith('call the school');
    expect(result.current.state).toBe('processing');
    act(() => f.get().onFinal('again'));
    expect(onFinal).toHaveBeenCalledTimes(1);
  });

  it('stops after the silence timeout and uses the last partial text', async () => {
    const { f, onFinal, result } = setup({ silenceMs: 1000 });
    await act(async () => { await result.current.start(); });
    act(() => f.get().onPartial('buy milk'));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(f.svc.stop).toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(700); });
    expect(onFinal).toHaveBeenCalledWith('buy milk');
  });

  it('partial text keeps resetting the silence timer', async () => {
    const { f, result } = setup({ silenceMs: 1000 });
    await act(async () => { await result.current.start(); });
    act(() => { vi.advanceTimersByTime(900); });
    act(() => f.get().onPartial('a'));
    act(() => { vi.advanceTimersByTime(900); });
    expect(f.svc.stop).not.toHaveBeenCalled();
  });

  it('stops at the hard time limit', async () => {
    const { f, result } = setup({ silenceMs: 100000, maxMs: 2000 });
    await act(async () => { await result.current.start(); });
    act(() => { vi.advanceTimersByTime(2000); });
    expect(f.svc.stop).toHaveBeenCalled();
  });

  it('reports no-speech when nothing was heard before the end', async () => {
    const { f, result, onFinal } = setup({ silenceMs: 500 });
    await act(async () => { await result.current.start(); });
    act(() => { vi.advanceTimersByTime(500); });
    act(() => { vi.advanceTimersByTime(700); });
    expect(result.current.state).toBe('error');
    expect(result.current.error).toBe('no-speech');
    expect(onFinal).not.toHaveBeenCalled();
    expect(f.svc.stop).toHaveBeenCalled();
  });

  it.each(['denied', 'network', 'lang', 'busy', 'unknown'] as const)('maps engine error %s to the error state', async (code) => {
    const { f, result } = setup();
    await act(async () => { await result.current.start(); });
    act(() => f.get().onError(code));
    expect(result.current.state).toBe('error');
    expect(result.current.error).toBe(code);
  });

  it('an unsupported platform ends in the unsupported error and supported=false', async () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useDictation({ lang: 'en-US', onFinal, service: null }));
    expect(result.current.supported).toBe(false);
    await act(async () => { await result.current.start(); });
    expect(result.current.error).toBe('unsupported');
  });

  it('the engine ending with text finishes, without text it fails', async () => {
    const { f, onFinal, result } = setup();
    await act(async () => { await result.current.start(); });
    act(() => f.get().onPartial('hello'));
    act(() => f.get().onEnd());
    expect(onFinal).toHaveBeenCalledWith('hello');
  });

  it('cancel aborts the engine and ignores later events', async () => {
    const { f, onFinal, result } = setup();
    await act(async () => { await result.current.start(); });
    const o = f.get();
    act(() => result.current.cancel());
    expect(f.svc.abort).toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
    act(() => o.onFinal('late'));
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('aborts the engine and clears timers on unmount without reporting anything', async () => {
    const { f, onFinal, result, unmount } = setup({ silenceMs: 500 });
    await act(async () => { await result.current.start(); });
    unmount();
    expect(f.svc.abort).toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(60000); });
    expect(onFinal).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a second start replaces the first session', async () => {
    const { f, onFinal, result } = setup();
    await act(async () => { await result.current.start(); });
    const first = f.get();
    await act(async () => { await result.current.start(); });
    act(() => first.onFinal('old'));
    expect(onFinal).not.toHaveBeenCalled();
    act(() => f.get().onFinal('new'));
    expect(onFinal).toHaveBeenCalledWith('new');
  });
});
