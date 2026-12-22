import brandConfig from '../../../brand.config.json';

/** Single source of truth for the product name, read from `brand.config.json` at the repo root. */
export interface BrandConfig { appName: string; shortName: string; tagline: string; bundleId: string }

export const BRAND: BrandConfig = brandConfig;
export const APP_NAME: string = BRAND.appName;
export const APP_SHORT_NAME: string = BRAND.shortName;
export const APP_TAGLINE: string = BRAND.tagline;

/** Lowercase file-name-safe form of the app name (export file names). */
export function brandSlug(name: string = APP_NAME): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'app';
}
