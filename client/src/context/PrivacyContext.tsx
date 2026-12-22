import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Input } from 'antd';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';
import { useAuth } from './AuthContext';
import { BiometricService } from '../services/BiometricService';
import ResponsiveModal from '../components/ui/ResponsiveModal';
import { DEFAULT_PRIVACY, isMasked, loadPrivacy, maskText, savePrivacy, type PrivacyPrefs } from '../utils/privacy';

interface PrivacyCtx {
  prefs: PrivacyPrefs;
  /** True while amounts must be masked. */
  masked: boolean;
  /** Eye button: hides when revealed, otherwise asks for Face ID / PIN on the phone (direct on web) and reveals. */
  toggleReveal: () => Promise<void>;
  hide: () => void;
  /** Merges a change; switching "hide amounts" off needs the same re-check as revealing. */
  setPrefs: (patch: Partial<PrivacyPrefs>) => Promise<void>;
  /** Asks for the device re-check (Face ID, or PIN on the phone; always true on web). */
  authorize: () => Promise<boolean>;
}

const Ctx = createContext<PrivacyCtx | null>(null);

/** Outside a provider (tests, storybook) nothing is masked and nothing needs a re-check. */
const FALLBACK: PrivacyCtx = {
  prefs: { ...DEFAULT_PRIVACY, hideAmounts: false },
  masked: false,
  toggleReveal: async () => undefined,
  hide: () => undefined,
  setPrefs: async () => undefined,
  authorize: async () => true,
};

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { verifyPin, biometricEnabled } = useAuth();
  const [prefs, setPrefsState] = useState<PrivacyPrefs>(loadPrivacy);
  const [revealed, setRevealed] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const pending = useRef<((ok: boolean) => void) | null>(null);

  const hide = useCallback(() => setRevealed(false), []);

  // Auto re-hide after the chosen duration, and as soon as the app goes to the background.
  useEffect(() => {
    if (!revealed) return undefined;
    const timer = setTimeout(hide, prefs.revealSeconds * 1000);
    const onVisibility = () => { if (document.visibilityState === 'hidden') hide(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [revealed, prefs.revealSeconds, hide]);

  const settle = (ok: boolean) => {
    pending.current?.(ok);
    pending.current = null;
    setPinOpen(false);
    setPin('');
    setPinError(false);
  };

  const authorize = useCallback(async (): Promise<boolean> => {
    if (!Capacitor.isNativePlatform()) return true;
    if (biometricEnabled) {
      try {
        if (await BiometricService.authenticateDeviceOwner(t('privacy.reason'))) return true;
      } catch { /* fall through to the PIN */ }
    }
    return new Promise<boolean>((resolve) => { pending.current = resolve; setPinOpen(true); });
  }, [biometricEnabled, t]);

  const submitPin = async () => {
    let ok = false;
    try { ok = await verifyPin(pin); } catch { ok = false; }
    if (ok) settle(true); else setPinError(true);
  };

  const toggleReveal = useCallback(async () => {
    if (revealed) { setRevealed(false); return; }
    if (await authorize()) setRevealed(true);
  }, [revealed, authorize]);

  const setPrefs = useCallback(async (patch: Partial<PrivacyPrefs>) => {
    if (patch.hideAmounts === false && prefs.hideAmounts && !(await authorize())) return;
    // Leaving demo mode shows the real data again, so it needs the same re-check as revealing amounts.
    if (patch.demo === false && prefs.demo && !(await authorize())) return;
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      savePrivacy(next);
      return next;
    });
    if (patch.hideAmounts === true) setRevealed(false);
  }, [prefs.hideAmounts, prefs.demo, authorize]);

  const value = useMemo<PrivacyCtx>(
    () => ({ prefs, masked: isMasked(prefs, revealed), toggleReveal, hide, setPrefs, authorize }),
    [prefs, revealed, toggleReveal, hide, setPrefs, authorize],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <ResponsiveModal open={pinOpen} onClose={() => settle(false)} title={t('privacy.pinTitle')} size="sm" testId="privacy-pin-modal"
        footer={(
          <div className="pp-modal-actions">
            <span className="pp-modal-actions__spacer" />
            <Button onClick={() => settle(false)}>{t('common.cancel')}</Button>
            <Button type="primary" onClick={() => { void submitPin(); }} data-testid="privacy-pin-submit">{t('settingsUi.verifyAction')}</Button>
          </div>
        )}>
        <Input.Password value={pin} inputMode="numeric" maxLength={6} autoFocus status={pinError ? 'error' : undefined}
          aria-label={t('settingsUi.fieldPin')} placeholder={t('settingsUi.pinPlaceholder')} data-testid="privacy-pin-input"
          onChange={(e) => { setPin(e.target.value); setPinError(false); }} onPressEnter={() => { void submitPin(); }} />
        {pinError && <p className="pp-muted" role="alert">{t('profileMsg.pinInvalid')}</p>}
      </ResponsiveModal>
    </Ctx.Provider>
  );
}

export function usePrivacy(): PrivacyCtx {
  return useContext(Ctx) ?? FALLBACK;
}

/** The one masking mechanism: `mask(formatted)` returns the mask text while amounts are hidden. */
export function useMask() {
  const { masked } = usePrivacy();
  const mask = useCallback((text: string) => maskText(text, masked), [masked]);
  return { masked, mask };
}
