import { describe, it, expect, vi, beforeEach } from 'vitest';

const plugin = vi.hoisted(() => {
  const listeners: Record<string, (d: any) => void> = {};
  return {
    listeners,
    available: vi.fn(),
    requestPermissions: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    removeAllListeners: vi.fn(),
    addListener: vi.fn(async (name: string, cb: (d: any) => void) => { listeners[name] = cb; return { remove: vi.fn() }; }),
  };
});
vi.mock('@capacitor-community/speech-recognition', () => ({ SpeechRecognition: plugin }));

import { capacitorSpeech } from './capacitorSpeech';
import type { SpeechStartOptions } from './types';

const opts = () => {
  const calls: Record<string, any[]> = { partial: [], final: [], error: [], end: [] };
  const o: SpeechStartOptions = { lang: 'fr-FR', onPartial: (t) => calls.partial.push(t), onFinal: (t) => calls.final.push(t), onError: (c) => calls.error.push(c), onEnd: () => calls.end.push(1) };
  return { o, calls };
};

describe('capacitorSpeech', () => {
  beforeEach(() => {
    Object.keys(plugin.listeners).forEach((k) => delete plugin.listeners[k]);
    plugin.available.mockReset().mockResolvedValue({ available: true });
    plugin.requestPermissions.mockReset().mockResolvedValue({ speechRecognition: 'granted' });
    plugin.start.mockReset().mockResolvedValue({});
    plugin.stop.mockReset().mockResolvedValue(undefined);
    plugin.removeAllListeners.mockReset().mockResolvedValue(undefined);
  });

  it('reports availability and survives a plugin failure', async () => {
    expect(await capacitorSpeech.available()).toBe(true);
    plugin.available.mockRejectedValue(new Error('x'));
    expect(await capacitorSpeech.available()).toBe(false);
  });

  it('starts the plugin with the caller language and without the Android popup', async () => {
    const { o } = opts();
    await capacitorSpeech.start(o);
    expect(plugin.start).toHaveBeenCalledWith({ language: 'fr-FR', maxResults: 1, partialResults: true, popup: false });
  });

  it('streams partial text and delivers the last text when listening stops', async () => {
    const { o, calls } = opts();
    await capacitorSpeech.start(o);
    plugin.listeners.partialResults({ matches: ['bonjour'] });
    plugin.listeners.partialResults({ matches: ['bonjour tout le monde'] });
    plugin.listeners.listeningState({ status: 'stopped' });
    expect(calls.partial).toEqual(['bonjour', 'bonjour tout le monde']);
    expect(calls.final).toEqual(['bonjour tout le monde']);
    expect(calls.end).toHaveLength(1);
    expect(plugin.removeAllListeners).toHaveBeenCalled();
  });

  it('reports no-speech when it stops without any text', async () => {
    const { o, calls } = opts();
    await capacitorSpeech.start(o);
    plugin.listeners.listeningState({ status: 'stopped' });
    expect(calls.error).toEqual(['no-speech']);
  });

  it('reports denied without starting when permission is refused', async () => {
    plugin.requestPermissions.mockResolvedValue({ speechRecognition: 'denied' });
    const { o, calls } = opts();
    await capacitorSpeech.start(o);
    expect(plugin.start).not.toHaveBeenCalled();
    expect(calls.error).toEqual(['denied']);
    expect(calls.end).toHaveLength(1);
  });

  it.each([
    ['Permission was denied', 'denied'],
    ['Language not supported', 'lang'],
    ['Network error', 'network'],
    ['Recognizer already busy', 'busy'],
    ['No match', 'no-speech'],
    ['boom', 'unknown'],
  ])('maps the plugin error "%s" to %s', async (message, code) => {
    plugin.start.mockRejectedValue(new Error(message));
    const { o, calls } = opts();
    await capacitorSpeech.start(o);
    expect(calls.error).toEqual([code]);
  });

  it('abort stops the plugin, removes listeners and silences later events', async () => {
    const { o, calls } = opts();
    await capacitorSpeech.start(o);
    plugin.listeners.partialResults({ matches: ['x'] });
    await capacitorSpeech.abort();
    expect(plugin.stop).toHaveBeenCalled();
    expect(plugin.removeAllListeners).toHaveBeenCalled();
    plugin.listeners.listeningState({ status: 'stopped' });
    expect(calls.final).toEqual([]);
  });

  it('stop asks the plugin to stop and tolerates a failure', async () => {
    plugin.stop.mockRejectedValue(new Error('x'));
    await expect(capacitorSpeech.stop()).resolves.toBeUndefined();
  });
});
