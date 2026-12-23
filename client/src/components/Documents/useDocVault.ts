import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocVault } from '../../utils/docVault/docVault';
import type { DocIndex } from '../../utils/docVault/docIndex';

export type VaultViewStatus = 'loading' | 'absent' | 'locked' | 'unlocked' | 'error';

/** How often the idle rule is checked; the vault itself decides with its own clock. */
export const IDLE_CHECK_MS = 5_000;
/** A file or camera picker hides the web view on some phones; that must not lock mid-add, but not for long either. */
export const PICKER_GRACE_MS = 2 * 60_000;

/**
 * Binds a DocVault to React: status, current index, auto-lock (idle timer, app to background, leaving the screen).
 * `autoLock` is off in demo mode (the demo vault has no password anyone could type).
 */
export function useDocVault(vault: DocVault | null, autoLock = true) {
  const [status, setStatus] = useState<VaultViewStatus>('loading');
  const [index, setIndex] = useState<DocIndex | null>(null);
  const pickerUntil = useRef(0);

  useEffect(() => {
    if (!vault) return undefined;
    const refresh = () => vault.status().then(
      (s) => { setStatus(s); setIndex(s === 'unlocked' ? vault.getIndex() : null); },
      () => { setStatus('error'); setIndex(null); },
    );
    void refresh();
    return vault.onChange(() => { void refresh(); });
  }, [vault]);

  useEffect(() => {
    if (!vault || !autoLock) return undefined;
    const timer = setInterval(() => { vault.lockIfIdle(); }, IDLE_CHECK_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && Date.now() > pickerUntil.current) vault.lock();
    };
    const onActivity = () => vault.touch();
    const onFocus = () => { pickerUntil.current = 0; };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('focus', onFocus);
      vault.lock(); // leaving the screen forgets the key
    };
  }, [vault, autoLock]);

  /** Call right before opening a file or camera picker. */
  const pickerOpening = useCallback(() => { pickerUntil.current = Date.now() + PICKER_GRACE_MS; }, []);
  const pickerClosed = useCallback(() => { pickerUntil.current = 0; }, []);

  return { status, index, pickerOpening, pickerClosed };
}
