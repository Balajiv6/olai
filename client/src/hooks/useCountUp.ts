import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../utils/motion';

export interface CountUpOptions {
  /** Milliseconds, default 500. */
  duration?: number;
  /** Start value for the first animation. Default: 0 once per session, then the target (no replay). */
  from?: number;
  decimals?: number;
  enabled?: boolean;
}

const TICK_MS = 16;
let countedOnce = false;

/** Test helper: forget that the session already played its first count-up. */
export function resetCountUpSession(): void {
  countedOnce = false;
}

const easeOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);

/**
 * Animates a number toward `target` (ease-out cubic, setTimeout ticks, Date.now() deltas).
 * A new target retargets from the value currently shown (interruptible). Reduced motion or `enabled=false`
 * returns the target immediately.
 */
export function useCountUp(target: number, opts: CountUpOptions = {}): number {
  const { duration = 500, from, decimals = 0, enabled = true } = opts;
  const instant = !enabled || prefersReducedMotion();
  const [value, setValue] = useState<number>(() => (instant ? target : from ?? (countedOnce ? target : 0)));
  const shown = useRef(value);

  useEffect(() => {
    countedOnce = true;
    if (instant) { shown.current = target; setValue(target); return undefined; }
    const startVal = shown.current;
    if (startVal === target) return undefined;
    const factor = 10 ** decimals;
    const startedAt = Date.now();
    let id: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const p = Math.min(1, (Date.now() - startedAt) / Math.max(1, duration));
      const next = p >= 1 ? target : Math.round((startVal + (target - startVal) * easeOutCubic(p)) * factor) / factor;
      shown.current = next;
      setValue(next);
      if (p < 1) id = setTimeout(tick, TICK_MS);
    };
    id = setTimeout(tick, TICK_MS);
    return () => { if (id !== undefined) clearTimeout(id); };
  }, [target, duration, decimals, instant]);

  return value;
}
