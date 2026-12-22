import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import type { SpeechErrorCode, SpeechService, SpeechStartOptions } from './types';

const codeFromError = (err: unknown): SpeechErrorCode => {
  const msg = String((err as { message?: string } | null)?.message ?? err ?? '').toLowerCase();
  if (msg.includes('permission') || msg.includes('denied') || msg.includes('not allowed')) return 'denied';
  if (msg.includes('language')) return 'lang';
  if (msg.includes('network')) return 'network';
  if (msg.includes('busy') || msg.includes('already')) return 'busy';
  if (msg.includes('no match') || msg.includes('no speech')) return 'no-speech';
  return 'unknown';
};

let lastText = '';
let finished = true;

async function cleanup(): Promise<void> {
  await SpeechRecognition.removeAllListeners().catch(() => undefined);
}

/** Native iOS/Android recognizer through the community plugin. Speech is converted by the OS; the app gets text only. */
export const capacitorSpeech: SpeechService = {
  async available() {
    try {
      const { available } = await SpeechRecognition.available();
      return !!available;
    } catch {
      return false;
    }
  },

  async start(o: SpeechStartOptions) {
    lastText = '';
    finished = false;
    const finish = (emitFinal: boolean) => {
      if (finished) return;
      finished = true;
      if (emitFinal && lastText) o.onFinal(lastText);
      else if (emitFinal) o.onError('no-speech');
      o.onEnd();
    };
    try {
      const { speechRecognition } = await SpeechRecognition.requestPermissions();
      if (speechRecognition !== 'granted') {
        finished = true;
        o.onError('denied');
        o.onEnd();
        return;
      }
      await cleanup();
      await SpeechRecognition.addListener('partialResults', (res) => {
        const text = res.matches?.[0]?.trim();
        if (!text) return;
        lastText = text;
        o.onPartial(text);
      });
      await SpeechRecognition.addListener('listeningState', (s) => {
        if (s.status === 'stopped') { void cleanup(); finish(true); }
      });
      await SpeechRecognition.start({ language: o.lang, maxResults: 1, partialResults: true, popup: false });
    } catch (err) {
      finished = true;
      void cleanup();
      o.onError(codeFromError(err));
      o.onEnd();
    }
  },

  async stop() {
    await SpeechRecognition.stop().catch(() => undefined);
  },

  async abort() {
    finished = true;
    await SpeechRecognition.stop().catch(() => undefined);
    await cleanup();
  },
};
