import { useEffect, useId, useState, type ReactNode } from 'react';
import { clamp01 } from '../../utils/visuals';

export interface MiniRingProps {
  value: number;
  /** Fallback pixel size; by default the ring fills its parent (set `--ring` on a wrapper). */
  size?: number;
  /** Accent gradient stroke (default). Off: the stroke uses the surrounding `--tone`. */
  gradient?: boolean;
  /** Goal reached: stroke turns `--pp-ok` and the ring pops once. */
  reached?: boolean;
  centerLabel?: ReactNode;
}

/** Stroke ring (0..1). Decorative, a text twin exists. Fills 600ms after mount (setTimeout, never rAF). */
export default function MiniRing({ value, size, gradient = true, reached = false, centerLabel }: MiniRingProps) {
  const uid = useId().replace(/:/g, '');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(id);
  }, []);
  const r = 16;
  const c = 2 * Math.PI * r;
  const shown = ready ? clamp01(value) : 0;
  const stroke = reached ? 'var(--pp-ok)' : gradient ? `url(#mr${uid})` : 'var(--tone)';
  return (
    <span className={`pp-ring${reached ? ' is-reached' : ''}`} style={size ? { width: size, height: size } : undefined}>
      <svg className="pp-ov-ring" data-testid="mini-ring" viewBox="0 0 40 40" width={size ?? '100%'} height={size ?? '100%'} aria-hidden="true">
        {gradient && (
          <defs>
            <linearGradient id={`mr${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--pp-a)" />
              <stop offset="1" stopColor="var(--pp-a2)" />
            </linearGradient>
          </defs>
        )}
        <circle cx="20" cy="20" r={r} fill="none" stroke="var(--pp-line)" strokeWidth="4.5" />
        <circle className="pp-ov-ring__fill" cx="20" cy="20" r={r} fill="none" stroke={stroke} strokeWidth="4.5" strokeLinecap="round"
          transform="rotate(-90 20 20)" strokeDasharray={c} strokeDashoffset={c * (1 - shown)} />
      </svg>
      {centerLabel !== undefined && <span className="pp-ring__center">{centerLabel}</span>}
    </span>
  );
}
