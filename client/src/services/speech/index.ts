import { Capacitor } from '@capacitor/core';
import { capacitorSpeech } from './capacitorSpeech';
import { webSpeech } from './webSpeech';
import type { SpeechService } from './types';

export type { SpeechService, SpeechErrorCode, SpeechStartOptions } from './types';

const webSupported = (): boolean => {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
};

/** Native plugin on devices, the browser API on web, or null (Firefox, old browsers) so the typed fallback is used. */
export function getSpeechService(): SpeechService | null {
  if (Capacitor.isNativePlatform()) return capacitorSpeech;
  return webSupported() ? webSpeech : null;
}

/** Recognition language from the app language, or the settings locale when it starts with the app language. */
export function speechLang(appLang: string, settingsLocale?: string): string {
  const lang = (appLang || 'en').slice(0, 2).toLowerCase();
  if (settingsLocale && settingsLocale.toLowerCase().startsWith(lang) && settingsLocale.length > 2) return settingsLocale.replace('_', '-');
  const defaults: Record<string, string> = { en: 'en-US', fr: 'fr-FR', nl: 'nl-BE', hi: 'hi-IN' };
  return defaults[lang] ?? 'en-US';
}
