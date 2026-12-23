import { useId } from 'react';

export interface MoneyBagProps {
  state: 'under' | 'over' | 'none';
  /** Pixels, or any CSS size (the dashboard hero passes '100%'). */
  size?: number | string;
  label: string;
}

/** Currency-neutral money sack. Under = calm, over = bulging sack with the pouch hero's slow water wave inside (same `pp-wave` motion as the Expenses pouch), none = dashed outline. Motion is CSS-only. */
export default function MoneyBag({ state, size = 64, label }: MoneyBagProps) {
  const over = state === 'over';
  const none = state === 'none';
  const outline = over ? 'var(--pp-bad)' : none ? 'var(--pp-muted)' : 'var(--pp-a2)';
  const sack = over
    ? 'M24 20 C10 28 4 42 10 54 C14 60 50 60 54 54 C60 42 54 28 40 20 Z'
    : 'M24 20 C12 28 8 42 13 53 C16 59 48 59 51 53 C56 42 52 28 40 20 Z';
  const id = `ppbag-${useId().replace(/:/g, '')}`;
  return (
    <svg className={`pp-bag pp-bag--${state}`} data-state={state} data-testid="money-bag" role="img" aria-label={label}
      viewBox="0 0 64 64" width={size} height={size}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--pp-a)" />
          <stop offset="1" stopColor="var(--pp-a2)" />
        </linearGradient>
        <clipPath id={`${id}-clip`}><path d={sack} /></clipPath>
      </defs>
      {over && (
        <g className="pp-bag__coins">
          {[0, 1, 2].map((i) => (
            <g key={i} className={`pp-bag__coin pp-bag__coin--${i}`}>
              <circle cx={24 + i * 8} cy="16" r="5" fill="var(--pp-warn)" stroke="var(--pp-bad)" strokeWidth="1" />
              <circle cx={22.5 + i * 8} cy="14.5" r="1.6" fill="var(--pp-surface-2)" opacity=".7" />
            </g>
          ))}
        </g>
      )}
      <ellipse className="pp-bag__shadow" cx="32" cy="60.5" rx="18" ry="2.5" fill="var(--pp-ink)" opacity=".12" />
      <g className="pp-bag__body">
        <path d={sack} fill={none ? 'none' : `url(#${id})`} fillOpacity={none ? 0 : over ? 0.85 : 1}
          stroke={outline} strokeWidth={over ? 2.5 : 2} strokeDasharray={none ? '4 3' : undefined} strokeLinejoin="round" />
        <path d={over ? 'M23 20 L27 12 L32 16 L37 12 L41 20' : 'M26 20 L28 11 L36 11 L38 20'} fill="none" stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {over && (
          <g clipPath={`url(#${id}-clip)`} data-testid="bag-wave">
            <g className="pp-wave">
              <path d="M0 38 q15 -3 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V70 H0z" fill="var(--pp-bad)" fillOpacity=".5" />
            </g>
          </g>
        )}
        {!none && <path className="pp-bag__gloss" d="M18 38 C17 31 20 27 25 24" stroke="var(--pp-on-accent)" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".4" />}
        {!none && (
          <g stroke="var(--pp-on-accent)" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".9">
            <circle cx="32" cy="40" r="8" />
            <path d="M32 34 V46" />
          </g>
        )}
      </g>
      {over && (
        <g>
          <circle cx="52" cy="14" r="8" fill="var(--pp-bad)" />
          <path d="M52 9.5 V15" stroke="var(--pp-on-accent)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="52" cy="18.2" r="1.2" fill="var(--pp-on-accent)" />
        </g>
      )}
    </svg>
  );
}
