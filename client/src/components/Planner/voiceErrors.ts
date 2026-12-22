import type { SpeechErrorCode } from '../../services/speech';

/** i18n key of the message for each speech error (design spec 18.10 failure table). */
export const VOICE_ERROR_KEY: Record<SpeechErrorCode, string> = {
  denied: 'planner.voiceDenied',
  'no-speech': 'planner.voiceNoSpeech',
  network: 'planner.voiceNetwork',
  lang: 'planner.voiceLang',
  unsupported: 'planner.voiceUnsupported',
  busy: 'planner.voiceUnknown',
  unknown: 'planner.voiceUnknown',
};
