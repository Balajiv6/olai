import { useCallback, useEffect, useRef, useState } from 'react';

/** Revealed secrets hide again after this long. */
export const REVEAL_MS = 10000;

/** Tracks which record ids are revealed; each one auto-hides after `ms`. */
export function useReveal(ms: number = REVEAL_MS) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const hide = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const reveal = useCallback((id: string) => {
    const old = timers.current.get(id);
    if (old) clearTimeout(old);
    timers.current.set(id, setTimeout(() => hide(id), ms));
    setIds((prev) => new Set(prev).add(id));
  }, [hide, ms]);

  const toggle = useCallback((id: string) => {
    if (timers.current.has(id)) hide(id); else reveal(id);
  }, [hide, reveal]);

  useEffect(() => {
    const current = timers.current;
    return () => { current.forEach((t) => clearTimeout(t)); current.clear(); };
  }, []);

  return { isRevealed: (id: string) => ids.has(id), toggle, reveal, hide };
}

/** The clipboard is wiped this long after a secret was copied (best effort). */
export const CLIPBOARD_CLEAR_MS = 30000;

let clearTimer: ReturnType<typeof setTimeout> | undefined;

/** Cancels a pending clipboard wipe (a newer copy replaces the old one). */
export function cancelClipboardClear() {
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = undefined;
}

/**
 * Copies text to the clipboard; resolves false when the browser refuses.
 * After CLIPBOARD_CLEAR_MS the clipboard is emptied, unless something else was copied through here meanwhile.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return false;
  }
  cancelClipboardClear();
  clearTimer = setTimeout(() => {
    clearTimer = undefined;
    try { void Promise.resolve(navigator.clipboard.writeText('')).catch(() => undefined); } catch { /* best effort */ }
  }, CLIPBOARD_CLEAR_MS);
  return true;
}
