import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { CheckOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import CountUp from '../ui/CountUp';

export type RingKey = 'steps' | 'water' | 'calories' | 'workout';
export interface RingSpec {
  key: RingKey;
  /** 0..n; the arc is clamped to 1. `null` = no target (dashed empty track). */
  fraction: number | null;
  over?: boolean;
  icon: ReactNode;
}
export interface TodayRingsProps {
  rings: RingSpec[];
  score: number | null;
  size: number;
  /** Local day key; with the ring key it makes the "reached" pop run once per ring per day. */
  dayKey?: string;
  ariaLabel: string;
}

const RADII: Record<RingKey, number> = { steps: 88, water: 70, calories: 52, workout: 34 };
const STROKE = 14;
const DELAY: Record<RingKey, number> = { steps: 0, water: 80, calories: 160, workout: 240 };
const popped = new Set<string>();

/** Four concentric rings (outer to inner: steps, water, calories, workout). Icons and the legend carry the meaning, colour is decoration. */
export default function TodayRings({ rings, score, size, dayKey = '', ariaLabel }: TodayRingsProps) {
  const { t } = useTranslation();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 30);
    return () => window.clearTimeout(id);
  }, []);

  const ringState = rings.map((r) => {
    const reached = r.fraction !== null && r.fraction >= 1 && !r.over;
    const popKey = `${dayKey}:${r.key}`;
    const pop = reached && !popped.has(popKey);
    return { r, reached, pop, popKey };
  });
  useEffect(() => {
    ringState.forEach((s) => { if (s.reached) popped.add(s.popKey); });
  });

  return (
    <div className="ft-rings" style={{ '--ft-size': `${size}px` } as CSSProperties} role="img" aria-label={ariaLabel} data-testid="today-rings">
      <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`${uid}-steps`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: 'var(--pp-a)' }} /><stop offset="1" style={{ stopColor: 'var(--pp-a2)' }} /></linearGradient>
          <linearGradient id={`${uid}-water`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: 'var(--pp-water-1, var(--pp-info))' }} /><stop offset="1" style={{ stopColor: 'var(--pp-water-2, var(--pp-info))' }} /></linearGradient>
          <pattern id={`${uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" style={{ fill: 'var(--pp-warn)' }} />
            <line x1="0" y1="0" x2="0" y2="6" strokeWidth="2.5" style={{ stroke: 'var(--pp-on-accent)', opacity: 0.55 }} />
          </pattern>
        </defs>
        {ringState.map(({ r, reached, pop }) => {
          const radius = RADII[r.key];
          const C = 2 * Math.PI * radius;
          const arc = r.fraction === null ? 0 : Math.min(1, Math.max(0, r.fraction));
          const stroke = r.over ? `url(#${uid}-hatch)` : reached ? 'var(--pp-ok)'
            : r.key === 'steps' ? `url(#${uid}-steps)` : r.key === 'water' ? `url(#${uid}-water)` : r.key === 'calories' ? 'var(--pp-ok)' : 'var(--pp-info)';
          return (
            <g key={r.key} transform="rotate(-90 100 100)" className={pop ? 'ft-ring ft-ring--pop' : 'ft-ring'} data-ring={r.key}>
              <circle cx="100" cy="100" r={radius} fill="none" strokeWidth={STROKE} style={{ stroke: 'var(--pp-line)' }} strokeDasharray={r.fraction === null ? '3 7' : undefined} />
              {r.fraction !== null && (
                <circle
                  className="ft-ring__arc" cx="100" cy="100" r={radius} fill="none" strokeWidth={STROKE} strokeLinecap="round"
                  stroke={stroke}
                  strokeDasharray={C} strokeDashoffset={ready ? C * (1 - arc) : C}
                  style={{ transitionDelay: `${DELAY[r.key]}ms` }}
                />
              )}
            </g>
          );
        })}
      </svg>
      {ringState.map(({ r, reached }) => (
        <span key={r.key} className={`ft-rings__cap ft-rings__cap--${r.key}${reached ? ' is-done' : ''}`} style={{ top: `${(100 - RADII[r.key]) / 2}%` }} aria-hidden="true">
          {reached ? <CheckOutlined /> : r.icon}
        </span>
      ))}
      <div className="ft-rings__centre">
        {score === null ? (
          <>
            <span className="ft-rings__score">{'\u2014'}</span>
            <span className="ft-rings__label">{t('fitnessHub.ctaTargets')}</span>
          </>
        ) : (
          <>
            <span className="ft-rings__score"><CountUp value={score} format={(n) => `${Math.round(n)}%`} /></span>
            <span className="ft-rings__label">{t('fitnessHub.today')}</span>
          </>
        )}
      </div>
    </div>
  );
}
