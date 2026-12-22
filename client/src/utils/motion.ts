/** Shared helpers for the micro-interaction layer (design spec v5, section 13.5). Pure browser feature checks, no dependencies. */

function mq(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

export function prefersReducedMotion(): boolean {
  return mq('(prefers-reduced-motion: reduce)');
}

/** True for a mouse-like pointer (hover and fine). Touch devices never get hover, spotlight or magnetic effects. */
export function canHover(): boolean {
  return mq('(hover: hover) and (pointer: fine)');
}

const THROTTLE_MS = 16;

/**
 * Delegated spotlight: one document listener that writes --mx/--my on the closest `.pp-spot`.
 * Returns the cleanup. No-op without a hover-capable pointer or with reduced motion.
 */
export function installSpotlight(): () => void {
  if (typeof document === 'undefined' || !canHover() || prefersReducedMotion()) return () => undefined;
  let last = 0;
  const onMove = (e: PointerEvent) => {
    const now = Date.now();
    if (now - last < THROTTLE_MS) return;
    last = now;
    const el = (e.target as Element | null)?.closest?.('.pp-spot') as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
    el.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
  };
  document.addEventListener('pointermove', onMove, { passive: true });
  return () => document.removeEventListener('pointermove', onMove);
}

/** Remembers where the last card was pressed so a modal can grow from it (--pp-ox/--pp-oy on :root). */
export function installOriginTracker(): () => void {
  if (typeof document === 'undefined') return () => undefined;
  const onDown = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.('.pp-itemcard,.pp-ov-tile,.pp-quickcard') as HTMLElement | null;
    const root = document.documentElement;
    if (!el) { root.style.removeProperty('--pp-ox'); root.style.removeProperty('--pp-oy'); return; }
    const r = el.getBoundingClientRect();
    root.style.setProperty('--pp-ox', `${Math.round(r.left + r.width / 2)}px`);
    root.style.setProperty('--pp-oy', `${Math.round(r.top + r.height / 2)}px`);
  };
  document.addEventListener('pointerdown', onDown, { passive: true, capture: true });
  return () => document.removeEventListener('pointerdown', onDown, { capture: true } as EventListenerOptions);
}
