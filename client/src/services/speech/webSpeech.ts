import type { SpeechErrorCode, SpeechService, SpeechStartOptions } from './types';

interface WebRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type Ctor = new () => WebRecognition;

const ctor = (): Ctor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Maps a Web Speech `error` value; `aborted` is ignored (returns null). */
export function mapWebSpeechError(error: string): SpeechErrorCode | null {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed': return 'denied';
    case 'no-speech': return 'no-speech';
    case 'network': return 'network';
    case 'language-not-supported': return 'lang';
    case 'aborted': return null;
    default: return 'unknown';
  }
}

let active: WebRecognition | null = null;

/**
 * Browser SpeechRecognition (Chrome, Edge, Safari). Chrome and Edge send audio to the browser vendor's cloud recognizer,
 * Safari uses Apple's service. Firefox has no support: `getSpeechService()` returns null there.
 */
export const webSpeech: SpeechService = {
  async available() {
    return ctor() !== null;
  },

  async start(o: SpeechStartOptions) {
    const C = ctor();
    if (!C) { o.onError('unsupported'); o.onEnd(); return; }
    if (active) { o.onError('busy'); return; }
    const rec = new C();
    active = rec;
    rec.lang = o.lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = '';
    let errored = false;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const r = e.results[i];
        const text = r[0]?.transcript ?? '';
        if (r.isFinal) finalText += `${finalText ? ' ' : ''}${text.trim()}`;
        else interim += text;
      }
      const shown = `${finalText}${finalText && interim ? ' ' : ''}${interim}`.trim();
      if (shown) o.onPartial(shown);
    };
    rec.onerror = (e) => {
      const code = mapWebSpeechError(e.error);
      if (code) { errored = true; o.onError(code); }
    };
    rec.onend = () => {
      if (active === rec) active = null;
      if (!errored) {
        if (finalText) o.onFinal(finalText);
        else o.onError('no-speech');
      }
      o.onEnd();
    };
    try {
      rec.start();
    } catch {
      active = null;
      o.onError('busy');
    }
  },

  async stop() {
    active?.stop();
  },

  async abort() {
    const rec = active;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    active = null;
    rec.abort();
  },
};
