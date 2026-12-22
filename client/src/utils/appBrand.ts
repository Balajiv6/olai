import { APP_NAME } from '../brand/brand';

/** Brand name shown across the app (from `brand.config.json`). Keep untranslated in every locale. */
export { APP_NAME };

/** Earlier default brand names; a stored `settings.appName` equal to one of these shows the current brand. */
const LEGACY_APP_NAMES = ['pocketpilot', 'pocket pilot', 'balaji family finance', 'myday hub', 'mydayhub'];

/** The name to display: the user's custom name, or the current brand when empty or an old default. */
export function displayAppName(stored?: string | null): string {
  const name = (stored ?? '').trim();
  if (!name || LEGACY_APP_NAMES.includes(name.toLowerCase())) return APP_NAME;
  return name;
}
