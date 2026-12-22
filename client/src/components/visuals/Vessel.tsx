import { useEffect, useId, useState } from 'react';
import { fillFraction } from '../../utils/visuals';
import type { VesselSkinId } from '../../context/ThemeContext';

export interface VesselProps {
  name: string;
  saved: number;
  target: number;
  skin?: VesselSkinId;
  format: (n: number) => string;
  /** Extra line under the amounts, e.g. "3.2 of 6 months". */
  note?: string;
  /** Compact mode (dashboard tile): drawn at this pixel height with no caption or scale. */
  size?: number;
}

const JAR_BODY = 'M16 58 q0 -20 16 -22 h46 q16 2 16 22 v80 q0 22 -22 22 h-34 q-22 0 -22 -22z';
const SACK = 'M46 46 C30 66 8 78 10 122 C12 152 34 162 60 162 C86 162 108 152 110 122 C112 78 90 66 74 46 Z';

/** A savings goal drawn as a grandma's pouch or a glass jar; the water level is the share saved. */
export default function Vessel({ name, saved, target, skin = 'pouch', format, note, size }: VesselProps) {
  const uid = useId().replace(/:/g, '');
  const p = fillFraction(saved, target);
  const jar = skin === 'jar';
  const base = jar ? 158 : 162;
  const height = jar ? 122 : 116;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 40);
    return () => window.clearTimeout(id);
  }, []);
  const lift = ready ? -p * height : 140;
  const pct = Math.round(p * 100);

  return (
    <div className="pp-vessel" data-testid="vessel" data-skin={skin} role="img" aria-label={`${name}: ${pct}% of goal saved`}>
      <svg viewBox="0 0 140 170" height={size ?? 170} width={size ? Math.round((size * 140) / 170) : undefined}>
        <defs>
          <linearGradient id={`w${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--pp-water-1)" stopOpacity="0.95" />
            <stop offset="1" stopColor="var(--pp-water-2)" stopOpacity="0.9" />
          </linearGradient>
          <clipPath id={`c${uid}`}>{jar ? <path d={JAR_BODY} /> : <path d={SACK} />}</clipPath>
          <pattern id={`cl${uid}`} width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill="var(--pp-a)" />
            <path d="M0 12 L12 0 M-3 3 L3 -3 M9 15 L15 9" stroke="rgba(255,255,255,.22)" strokeWidth="2" />
            <circle cx="6" cy="6" r="1.4" fill="rgba(255,255,255,.35)" />
          </pattern>
        </defs>
        <g clipPath={`url(#c${uid})`}>
          <g style={{ transform: `translateY(${lift}px)`, transition: 'transform 1.6s cubic-bezier(.34,1.2,.64,1)' }}>
            <g className="pp-wave"><path d={`M0 ${base} q30 -14 60 0 t60 0 t60 0 t60 0 t60 0 v150 h-300z`} fill={`url(#w${uid})`} /></g>
            <g className="pp-wave2"><path d={`M-40 ${base + 3} q30 -14 60 0 t60 0 t60 0 t60 0 t60 0 v150 h-300z`} fill="var(--pp-water-1)" opacity="0.45" /></g>
          </g>
        </g>
        {jar ? (
          <>
            <path d={JAR_BODY} fill="rgba(255,255,255,.05)" stroke="rgba(226,232,240,.75)" strokeWidth="3" />
            <path d="M26 56 v76" stroke="rgba(255,255,255,.4)" strokeWidth="5" strokeLinecap="round" />
            <rect x="32" y="14" width="46" height="16" rx="5" fill="var(--pp-a)" />
            <rect x="36" y="30" width="38" height="8" rx="3" fill="rgba(226,232,240,.6)" />
          </>
        ) : (
          <>
            <path d={SACK} fill={`url(#cl${uid})`} fillOpacity="0.24" stroke="var(--pp-a)" strokeWidth="3" strokeLinejoin="round" />
            <path d="M44 46 L34 24 Q60 14 86 24 L76 46 Z" fill={`url(#cl${uid})`} stroke="var(--pp-a)" strokeWidth="3" strokeLinejoin="round" />
            <path d="M46 47 Q60 53 74 47" fill="none" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
            <circle cx="60" cy="54" r="4.5" fill="#fbbf24" stroke="#b7791f" strokeWidth="1.5" />
            <path d="M58 58 q-6 12 -2 20 M62 58 q6 12 2 20" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
        {!size && [0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1="104" x2="116" y1={base - t * height} y2={base - t * height} stroke="var(--pp-muted)" strokeWidth="1.5" />
            <text x="118" y={base - t * height + 3} fontSize="8" fill="var(--pp-muted)">{Math.round(t * 100)}</text>
          </g>
        ))}
      </svg>
      {!size && <div className="pp-vessel__name">{name}</div>}
      {!size && <div className="pp-vessel__amt">{format(saved)} / {format(target)} · {pct}%</div>}
      {!size && note ? <div className="pp-vessel__amt">{note}</div> : null}
    </div>
  );
}
