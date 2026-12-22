import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { canHover } from '../../utils/motion';

const HOVER_OPEN_MS = 80;
const HOVER_CLOSE_MS = 160;

export interface NavMenuBinding {
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  onPointerEnter: (e: PointerEvent<HTMLElement>) => void;
  onPointerLeave: (e: PointerEvent<HTMLElement>) => void;
  onBlur: (e: FocusEvent<HTMLElement>) => void;
}

export interface NavMenuState {
  openKey: string | null;
  open: (key: string) => void;
  close: (returnFocus?: boolean) => void;
  toggle: (key: string) => void;
  bind: (key: string) => NavMenuBinding;
}

const rowsOf = (li: HTMLElement) => Array.from(li.querySelectorAll<HTMLElement>('[role="menuitem"]'));
const triggerOf = (li: HTMLElement) => li.querySelector<HTMLElement>('.pp-navitem');

/**
 * Disclosure-menu state for the desktop top bar: one open group at a time, click/keyboard/hover-intent.
 * Every timer is a setTimeout that is cleared on the next event, so interaction is never blocked.
 */
export function useNavMenuState(groupKeys: string[]): NavMenuState {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openRef = useRef<string | null>(null);
  const hoverOpened = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTrigger = useRef<HTMLElement | null>(null);

  const clearTimers = () => { if (timer.current) clearTimeout(timer.current); timer.current = undefined; };

  const set = useCallback((key: string | null) => { openRef.current = key; setOpenKey(key); }, []);

  const open = useCallback((key: string) => { clearTimers(); set(key); }, [set]);

  const close = useCallback((returnFocus = false) => {
    clearTimers();
    hoverOpened.current = null;
    set(null);
    if (returnFocus) lastTrigger.current?.focus();
  }, [set]);

  const toggle = useCallback((key: string) => {
    clearTimers();
    if (hoverOpened.current === key && openRef.current === key) { hoverOpened.current = null; return; }
    hoverOpened.current = null;
    set(openRef.current === key ? null : key);
  }, [set]);

  useEffect(() => {
    const onDown = (e: Event) => {
      if (openRef.current === null) return;
      if (!(e.target as Element | null)?.closest?.('.pp-navgroup')) close(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      clearTimers();
      if (focusTimer.current) clearTimeout(focusTimer.current);
    };
  }, [close]);

  const focusRow = (li: HTMLElement, which: 'first' | 'last') => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(() => {
      const rows = rowsOf(li);
      (which === 'first' ? rows[0] : rows[rows.length - 1])?.focus();
    }, 0);
  };

  const bind = (key: string): NavMenuBinding => ({
    onKeyDown: (e) => {
      const li = e.currentTarget;
      const trigger = triggerOf(li);
      lastTrigger.current = trigger;
      const target = e.target as HTMLElement;
      const rows = rowsOf(li);
      const onRow = rows.includes(target);

      if (e.key === 'Escape') {
        if (openRef.current === null) return;
        e.preventDefault();
        close(true);
        return;
      }
      if (onRow) {
        const i = rows.indexOf(target);
        const go = (n: number) => { e.preventDefault(); rows[(n + rows.length) % rows.length]?.focus(); };
        if (e.key === 'ArrowDown') go(i + 1);
        else if (e.key === 'ArrowUp') go(i - 1);
        else if (e.key === 'Home') go(0);
        else if (e.key === 'End') go(rows.length - 1);
        return;
      }
      if (target !== trigger) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); open(key); focusRow(li, 'first'); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); open(key); focusRow(li, 'last'); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const rtl = getComputedStyle(li).direction === 'rtl';
        const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1;
        const items = Array.from(li.closest('ul')?.querySelectorAll<HTMLElement>('.pp-navitem') ?? []);
        const next = items[(items.indexOf(trigger as HTMLElement) + step + items.length) % items.length];
        if (!next) return;
        e.preventDefault();
        const wasOpen = openRef.current !== null;
        next.focus(); // blur of the old group closes it first, then we reopen the new one
        const nextKey = next.dataset.navKey ?? '';
        if (wasOpen && groupKeys.includes(nextKey)) set(nextKey);
      }
    },
    onPointerEnter: (e) => {
      if (e.pointerType === 'touch' || !canHover()) return;
      clearTimers();
      if (openRef.current === key) return;
      const run = () => { hoverOpened.current = key; set(key); };
      if (openRef.current !== null) run();
      else timer.current = setTimeout(run, HOVER_OPEN_MS);
    },
    onPointerLeave: (e) => {
      if (e.pointerType === 'touch' || !canHover()) return;
      clearTimers();
      if (openRef.current === key) timer.current = setTimeout(() => close(false), HOVER_CLOSE_MS);
    },
    onBlur: (e) => {
      const next = e.relatedTarget as Node | null;
      if (next && e.currentTarget.contains(next)) return;
      if (openRef.current === key) close(false);
    },
  });

  return { openKey, open, close, toggle, bind };
}
