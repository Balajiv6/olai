/** Speech-to-text seam (design spec 18.8). One wrapper per platform; the app talks only to this interface. */
export type SpeechErrorCode = 'denied' | 'no-speech' | 'network' | 'unsupported' | 'lang' | 'busy' | 'unknown';

export interface SpeechStartOptions {
  /** BCP 47 tag, e.g. `en-US`. */
  lang: string;
  onPartial(text: string): void;
  onFinal(text: string): void;
  onError(code: SpeechErrorCode): void;
  onEnd(): void;
}

export interface SpeechService {
  available(): Promise<boolean>;
  start(options: SpeechStartOptions): Promise<void>;
  stop(): Promise<void>;
  abort(): Promise<void>;
}
