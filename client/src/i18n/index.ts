import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from './locales/en';
import fr from './locales/fr';
import nl from './locales/nl';
import hi from './locales/hi';
import { readMigrated } from '../utils/legacyStorage';
import { APP_NAME } from '../brand/brand';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
] as const;

// One-time migration of the language choice stored under the previous brand's key.
readMigrated('olai_locale', 'pocketpilot_locale');

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      fr: { translation: fr },
      nl: { translation: nl },
      hi: { translation: hi },
    },
    fallbackLng: 'en',
    // LanguageDetector order: localStorage → browser navigator
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'olai_locale',
      caches: ['localStorage'],
    },
    interpolation: {
      // React already escapes values
      escapeValue: false,
      // `{{appName}}` in any string resolves to the brand name from brand.config.json.
      defaultVariables: { appName: APP_NAME },
    },
    // Only use lang prefix (en, fr, nl, hi) — ignore region variants
    load: 'languageOnly',
  });

export default i18n;
