import { useLayoutEffect, useRef, type RefObject } from 'react';
import { prefersReducedMotion } from '../utils/motion';

const px = (token: string | undefined): number => {
  const n = parseFloat(token ?? '');
  return Number.isFinite(n) ? n : 0;
};

/** In-flight `translate` of an element as [x, y] px (0,0 when none). Pure parse, exported for tests. */
export function parseTranslate(value: string | null | undefined): [number, number] {
  if (!value || value === 'none') return [0, 0];
  const [x, y] = value.trim().split(/\s+/);
  return [px(x), px(y)];
}

/**
 * FLIP reorder animation. Children of `containerRef` carry `data-flip-id`. When `orderKey` changes, each child that
 * moved starts at its previous visual position (including any animation still in flight) and glides to the new one.
 * `axis: 'xy'` also tracks descendants (cards in separate lanes). No-op without layout (jsdom) and with reduced motion. Timers are setTimeout, cleared in cleanup.
 */
export function useFlipList(containerRef: RefObject<HTMLElement | null>, orderKey: string, opts: { duration?: number; axis?: 'y' | 'xy' } = {}): void {
  const { duration = 240, axis = 'y' } = opts;
  const prev = useRef<Map<string, { left: number; top: number }>>(new Map());

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    // 'y' (default): direct children only. 'xy': every descendant, so cards can glide between separate lanes.
    const candidates = axis === 'xy' ? Array.from(el.querySelectorAll('[data-flip-id]')) : Array.from(el.children);
    const items = candidates.filter((c): c is HTMLElement => c instanceof HTMLElement && !!c.dataset.flipId);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const next = new Map<string, { left: number; top: number }>();
    const reduce = prefersReducedMotion();

    items.forEach((item) => {
      const id = item.dataset.flipId as string;
      const [ix, iy] = parseTranslate(getComputedStyle(item).translate);
      item.style.transition = 'none';
      item.style.translate = '';
      const r = item.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return; // hidden lane (display:none): no position to remember or animate
      next.set(id, { left: r.left, top: r.top });
      const before = prev.current.get(id);
      if (reduce || !before) return;
      const dx = before.left + ix - r.left;
      const dy = before.top + iy - r.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      item.style.translate = `${dx}px ${dy}px`;
      timers.push(setTimeout(() => {
        item.style.transition = `translate ${duration}ms var(--pp-ease)`;
        item.style.translate = '0 0';
        timers.push(setTimeout(() => { item.style.transition = ''; item.style.translate = ''; }, duration + 50));
      }, 0));
    });

    prev.current = next;
    return () => timers.forEach(clearTimeout);
  }, [containerRef, orderKey, duration, axis]);
}
