import { useLayoutEffect, type RefObject } from 'react';

/**
 * Measures the element `[data-nav-key=<activeKey>]` inside `listRef` and writes --ind-x / --ind-w (px) on the list.
 * CSS transitions do the sliding, so a second change mid-slide retargets from the current position.
 * `activeKey = null` marks the list `data-ind="off"` (indicator fades out).
 */
export function useSlidingIndicator(listRef: RefObject<HTMLElement | null>, activeKey: string | null): void {
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    let readyTimer: ReturnType<typeof setTimeout> | undefined;

    const measure = () => {
      const el = activeKey ? (Array.from(list.querySelectorAll<HTMLElement>('[data-nav-key]')).find((n) => n.dataset.navKey === activeKey) ?? null) : null;
      if (!el) { list.dataset.ind = 'off'; return; }
      const lr = list.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      const rtl = getComputedStyle(list).direction === 'rtl';
      const x = rtl ? er.right - lr.right : er.left - lr.left;
      list.style.setProperty('--ind-x', `${Math.round(x)}px`);
      list.style.setProperty('--ind-w', `${el.offsetWidth}px`);
      list.dataset.ind = 'on';
      if (!list.classList.contains('is-ready') && readyTimer === undefined) {
        readyTimer = setTimeout(() => list.classList.add('is-ready'), 0);
      }
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(list);
    let cancelled = false;
    const fonts = (typeof document !== 'undefined' ? (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts : undefined);
    fonts?.ready?.then(() => { if (!cancelled) measure(); }).catch(() => undefined);
    return () => { cancelled = true; ro?.disconnect(); if (readyTimer !== undefined) clearTimeout(readyTimer); };
  }, [listRef, activeKey]);
}
