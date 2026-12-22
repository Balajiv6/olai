import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mapWebSpeechError, webSpeech } from './webSpeech';
import { getSpeechService, speechLang } from './index';
import type { SpeechStartOptions } from './types';

class FakeRec {
  static last: FakeRec | null = null;
  lang = ''; continuous = true; interimResults = false; maxAlternatives = 0;
  onresult: any = null; onerror: any = null; onend: any = null;
  start = vi.fn(); stop = vi.fn(); abort = vi.fn();
  constructor() { FakeRec.last = this; }
}
const opts = (): SpeechStartOptions & { calls: Record<string, any[]> } => {
  const calls: Record<string, any[]> = { partial: [], final: [], error: [], end: [] };
  return { lang: 'nl-BE', onPartial: (t) => calls.partial.push(t), onFinal: (t) => calls.final.push(t), onError: (c) => calls.error.push(c), onEnd: () => calls.end.push(1), calls };
};
const result = (items: Array<[string, boolean]>) => ({ resultIndex: 0, results: items.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })) });

describe('webSpeech', () => {
  beforeEach(() => { FakeRec.last = null; (window as any).webkitSpeechRecognition = FakeRec; });
  afterEach(async () => { await webSpeech.abort(); delete (window as any).webkitSpeechRecognition; delete (window as any).SpeechRecognition; });

  it('maps engine error codes and ignores aborted', () => {
    expect(mapWebSpeechError('not-allowed')).toBe('denied');
    expect(mapWebSpeechError('service-not-allowed')).toBe('denied');
    expect(mapWebSpeechError('no-speech')).toBe('no-speech');
    expect(mapWebSpeechError('network')).toBe('network');
    expect(mapWebSpeechError('language-not-supported')).toBe('lang');
    expect(mapWebSpeechError('audio-capture')).toBe('unknown');
    expect(mapWebSpeechError('aborted')).toBeNull();
  });

  it('is available only when the browser has the API', async () => {
    expect(await webSpeech.available()).toBe(true);
    delete (window as any).webkitSpeechRecognition;
    expect(await webSpeech.available()).toBe(false);
  });

  it('configures a single utterance with interim results in the requested language', async () => {
    const o = opts();
    await webSpeech.start(o);
    const rec = FakeRec.last!;
    expect(rec).toMatchObject({ lang: 'nl-BE', continuous: false, interimResults: true });
    expect(rec.start).toHaveBeenCalled();
  });

  it('streams partial text and delivers the final text on end', async () => {
    const o = opts();
    await webSpeech.start(o);
    const rec = FakeRec.last!;
    rec.onresult(result([['call the', false]]));
    rec.onresult(result([['call the school', true]]));
    rec.onend();
    expect(o.calls.partial).toEqual(['call the', 'call the school']);
    expect(o.calls.final).toEqual(['call the school']);
    expect(o.calls.end).toHaveLength(1);
  });

  it('reports no-speech when it ends without text, and the engine error otherwise', async () => {
    const a = opts();
    await webSpeech.start(a);
    FakeRec.last!.onend();
    expect(a.calls.error).toEqual(['no-speech']);

    const b = opts();
    await webSpeech.start(b);
    FakeRec.last!.onerror({ error: 'not-allowed' });
    FakeRec.last!.onend();
    expect(b.calls.error).toEqual(['denied']);
    expect(b.calls.final).toEqual([]);
  });

  it('refuses a second session while one is active, and abort detaches the callbacks', async () => {
    const a = opts();
    await webSpeech.start(a);
    const b = opts();
    await webSpeech.start(b);
    expect(b.calls.error).toEqual(['busy']);
    const rec = FakeRec.last!;
    await webSpeech.abort();
    expect(rec.abort).toHaveBeenCalled();
    expect(rec.onend).toBeNull();
    expect(a.calls.final).toEqual([]);
  });

  it('a start that throws reports busy', async () => {
    const o = opts();
    class Throwing extends FakeRec { start = vi.fn(() => { throw new Error('x'); }); }
    (window as any).webkitSpeechRecognition = Throwing;
    await webSpeech.start(o);
    expect(o.calls.error).toEqual(['busy']);
  });

  it('stop asks the engine to finish', async () => {
    await webSpeech.start(opts());
    await webSpeech.stop();
    expect(FakeRec.last!.stop).toHaveBeenCalled();
  });
});

describe('getSpeechService and speechLang', () => {
  afterEach(() => { delete (window as any).webkitSpeechRecognition; delete (window as any).SpeechRecognition; });
  it('returns the web service when the browser supports it and null otherwise', () => {
    expect(getSpeechService()).toBeNull();
    (window as any).SpeechRecognition = FakeRec;
    expect(getSpeechService()).toBe(webSpeech);
  });
  it('follows the app language, preferring a matching settings locale', () => {
    expect(speechLang('en')).toBe('en-US');
    expect(speechLang('fr')).toBe('fr-FR');
    expect(speechLang('nl')).toBe('nl-BE');
    expect(speechLang('hi')).toBe('hi-IN');
    expect(speechLang('nl', 'nl-NL')).toBe('nl-NL');
    expect(speechLang('nl', 'en-GB')).toBe('nl-BE');
    expect(speechLang('en', 'en_GB')).toBe('en-GB');
    expect(speechLang('xx')).toBe('en-US');
  });
});
