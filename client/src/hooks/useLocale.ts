import { useAppData } from '../context/AppContext';
import i18n from '../i18n';

/**
 * Returns the active locale string for the current user.
 * Reads from settings.locale (which mirrors i18n language selection),
 * falls back to the current i18next language, then 'en'.
 *
 * Use this hook when you need to pass locale explicitly to
 * formatDate / formatNumber / formatMonthYear from utils/format.ts.
 * Note: those functions already auto-resolve from i18n.language,
 * so this hook is mainly useful when you need the locale value itself.
 */
export function useLocale(): string {
  const { data } = useAppData();
  return data?.settings?.locale || i18n.language || 'en';
}
