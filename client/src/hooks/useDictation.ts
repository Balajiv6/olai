import { useCallback, useEffect, useRef, useState } from 'react';
import { getSpeechService } from '../services/speech';
import type { SpeechErrorCode, SpeechService } from '../services/speech';

export type DictationState = 'idle' | 'asking' | 'listening' | 'processing' | 'error';

export interface UseDictationOptions {
  lang: string;
  /** Stop after this long without any text. Default 8000. */
  silenceMs?: number;
  /** Hard limit of one dictation. Default 45000. */
  maxMs?: number;
  onFinal(text: string): void;
  /** Test seam; defaults to the platform service. */
  service?: SpeechService | null;
}

export interface UseDictation {
  state: DictationState;
  transcript: string;
  error: SpeechErrorCode | null;
  start(): Promise<void>;
  stop(): void;
  cancel(): void;
  supported: boolean;
}

/** After `stop()`, how long to wait for the engine's final result before using the last partial text. */
const FINAL_GRACE_MS = 600;

/**
 * Speech to text as a small state machine (design spec 18.8). Timers are setTimeout only and cleared on unmount, which
 * also aborts the engine without reporting anything.
 */
export function useDictation(opts: UseDictationOptions): UseDictation {
  const { lang, silenceMs = 8000, maxMs = 45000 } = opts;
  const service = opts.service !== undefined ? opts.service : getSpeechService();
  const [state, setState] = useState<DictationState>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<SpeechErrorCode | null>(null);

  const session = useRef(0);
  const done = useRef(true);
  const text = useRef('');
  const silenceT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const maxT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const graceT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);
  const onFinalRef = useRef(opts.onFinal);
  onFinalRef.current = opts.onFinal;
  const serviceRef = useRef(service);
  serviceRef.current = service;

  const clearTimers = useCallback(() => {
    [silenceT, maxT, graceT].forEach((t) => { if (t.current) clearTimeout(t.current); t.current = undefined; });
  }, []);

  const fail = useCallback((code: SpeechErrorCode) => {
    if (done.current) return;
    done.current = true;
    clearTimers();
    if (!mounted.current) return;
    setError(code);
    setState('error');
  }, [clearTimers]);

  const finish = useCallback((final: string) => {
    if (done.current) return;
    const value = final.trim();
    if (!value) { fail('no-speech'); return; }
    done.current = true;
    clearTimers();
    if (!mounted.current) return;
    setTranscript(value);
    setState('processing');
    onFinalRef.current(value);
  }, [clearTimers, fail]);

  const stop = useCallback(() => {
    if (done.current) return;
    const my = session.current;
    if (graceT.current) clearTimeout(graceT.current);
    void serviceRef.current?.stop();
    graceT.current = setTimeout(() => {
      if (session.current === my) finish(text.current);
    }, FINAL_GRACE_MS);
  }, [finish]);

  const armSilence = useCallback(() => {
    if (silenceT.current) clearTimeout(silenceT.current);
    silenceT.current = setTimeout(stop, silenceMs);
  }, [silenceMs, stop]);

  const start = useCallback(async () => {
    const svc = serviceRef.current;
    clearTimers();
    session.current += 1;
    const my = session.current;
    text.current = '';
    done.current = false;
    setTranscript('');
    setError(null);
    if (!svc) { fail('unsupported'); return; }
    setState('asking');
    const live = () => session.current === my && mounted.current;
    const toListening = () => {
      if (!live() || done.current) return;
      setState((s) => (s === 'asking' ? 'listening' : s));
      if (!maxT.current) maxT.current = setTimeout(stop, maxMs);
      armSilence();
    };
    await svc.start({
      lang,
      onPartial: (t) => {
        if (!live() || done.current) return;
        text.current = t;
        setTranscript(t);
        toListening();
        armSilence();
      },
      onFinal: (t) => { if (live()) finish(t || text.current); },
      onError: (code) => { if (live()) fail(code); },
      onEnd: () => { if (live() && !done.current) finish(text.current); },
    });
    if (live() && !done.current) toListening();
  }, [armSilence, clearTimers, fail, finish, lang, maxMs, stop]);

  const cancel = useCallback(() => {
    session.current += 1;
    done.current = true;
    clearTimers();
    void serviceRef.current?.abort();
    text.current = '';
    setTranscript('');
    setError(null);
    setState('idle');
  }, [clearTimers]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current += 1;
      done.current = true;
      clearTimers();
      void serviceRef.current?.abort();
    };
  }, [clearTimers]);

  return { state, transcript, error, start, stop, cancel, supported: service !== null };
}
