import { useEffect, type RefObject } from 'react';
import { canHover, prefersReducedMotion } from '../utils/motion';

/** Pull offset toward the pointer: `strength` of the distance from the centre, capped at `max` px. Pure for tests. */
export function magneticOffset(dx: number, dy: number, strength = 0.25, max = 6): { x: number; y: number } {
  const clamp = (n: number) => Math.max(-max, Math.min(max, n));
  return { x: clamp(dx * strength), y: clamp(dy * strength) };
}

/**
 * Lets a primary button lean toward the mouse (CSS `translate`, so it never clobbers `transform`).
 * No-op on touch devices and with reduced motion. Throttled by timestamp, cleared on pointer leave.
 */
export function useMagnetic(ref: RefObject<HTMLElement | null>, opts: { strength?: number; max?: number } = {}): void {
  const { strength = 0.25, max = 6 } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el || !canHover() || prefersReducedMotion()) return undefined;
    el.classList.add('pp-magnetic');
    let last = 0;
    const onMove = (e: PointerEvent) => {
      const now = Date.now();
      if (now - last < 16) return;
      last = now;
      const r = el.getBoundingClientRect();
      const { x, y } = magneticOffset(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), strength, max);
      el.style.translate = `${x}px ${y}px`;
    };
    const onLeave = () => { el.style.translate = ''; };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.style.translate = '';
      el.classList.remove('pp-magnetic');
    };
  }, [ref, strength, max]);
}
