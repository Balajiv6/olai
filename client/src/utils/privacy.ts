/** Privacy mode: hide amounts (on by default), auto re-hide delay, demo mode. Pure helpers, no React. */

export const MASK_TEXT = '••••';
export const PRIVACY_STORAGE_KEY = 'app.privacy';
/** Seconds an amount stays revealed before it hides again. */
export const REVEAL_SECONDS_OPTIONS = [30, 60, 120, 300] as const;
export const DEFAULT_REVEAL_SECONDS = 60;

export interface PrivacyPrefs {
  /** Mask every money amount until the user reveals them. */
  hideAmounts: boolean;
  /** Auto re-hide delay in seconds. */
  revealSeconds: number;
  /** Show generic sample data instead of the real data. */
  demo: boolean;
}

export const DEFAULT_PRIVACY: PrivacyPrefs = { hideAmounts: true, revealSeconds: DEFAULT_REVEAL_SECONDS, demo: false };

/** Repairs a stored value: unknown fields fall back to the defaults, the delay snaps to a supported option. */
export function sanitizePrivacy(raw: unknown): PrivacyPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const secs = Number(r.revealSeconds);
  return {
    hideAmounts: typeof r.hideAmounts === 'boolean' ? r.hideAmounts : DEFAULT_PRIVACY.hideAmounts,
    revealSeconds: (REVEAL_SECONDS_OPTIONS as readonly number[]).includes(secs) ? secs : DEFAULT_PRIVACY.revealSeconds,
    demo: typeof r.demo === 'boolean' ? r.demo : DEFAULT_PRIVACY.demo,
  };
}

export function loadPrivacy(): PrivacyPrefs {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(PRIVACY_STORAGE_KEY);
    return sanitizePrivacy(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_PRIVACY };
  }
}

export function savePrivacy(prefs: PrivacyPrefs): void {
  try { localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(prefs)); } catch { /* storage unavailable */ }
}

/** Amounts are masked while hiding is on and they have not been revealed. */
export function isMasked(prefs: PrivacyPrefs, revealed: boolean): boolean {
  return prefs.hideAmounts && !revealed;
}

/** Replaces a formatted amount by the mask when `masked`. */
export function maskText(text: string, masked: boolean): string {
  return masked ? MASK_TEXT : text;
}
