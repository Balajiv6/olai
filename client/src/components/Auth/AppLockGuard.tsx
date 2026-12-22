/**
 * AppLockGuard
 *
 * - Privacy shield: covers the screen while the app is in the background so the app-switcher
 *   snapshot never shows personal data (web and Capacitor).
 * - Auto-lock: when the app comes back after being away for the configured time (default 1 min,
 *   Profile > Security), the session is closed and the PIN is asked again.
 */
import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '../../context/AuthContext';
import { getAutoLockMinutes, shouldAutoLock } from '../../utils/autoLock';
import { APP_NAME } from '../../utils/appBrand';
import './auth.css';

export default function AppLockGuard() {
  const { isAuthenticated, logout } = useAuth();
  const [shielded, setShielded] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  const authed = useRef(isAuthenticated);
  authed.current = isAuthenticated;

  useEffect(() => {
    const hide = () => {
      setShielded(true);
      if (hiddenAt.current === null) hiddenAt.current = Date.now();
      if (authed.current && getAutoLockMinutes() === 0) void logout();
    };
    const show = () => {
      const at = hiddenAt.current;
      hiddenAt.current = null;
      setShielded(false);
      if (authed.current && shouldAutoLock(at, Date.now(), getAutoLockMinutes())) void logout();
    };
    const onVisibility = () => (document.visibilityState === 'hidden' ? hide() : show());
    // On the phone the app becomes inactive (app switcher, control centre) before it is hidden: cover the screen
    // right away, but only the hidden state starts the auto-lock clock (system prompts such as Face ID blur too).
    const cover = () => setShielded(true);
    const uncover = () => { if (document.visibilityState !== 'hidden') setShielded(false); };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    const native = Capacitor.isNativePlatform();
    if (native) {
      window.addEventListener('blur', cover);
      window.addEventListener('focus', uncover);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      if (native) {
        window.removeEventListener('blur', cover);
        window.removeEventListener('focus', uncover);
      }
    };
  }, [logout]);

  if (!shielded) return null;
  return (
    <div className="pp-shield" data-testid="privacy-shield" aria-hidden="true">
      <div className="pp-auth__logo">
        <img src="/logo.png" alt={APP_NAME} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
      </div>
    </div>
  );
}
