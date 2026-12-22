import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clamp01 } from '../../utils/visuals';
import { prefersReducedMotion } from '../../utils/motion';

export interface SplitRingProps {
  /** Share of the property cost covered by the loan (0..1). */
  loanShare: number;
  loanLabel: string;
  ownLabel: string;
  loanAmount: string;
  ownAmount: string;
}

/** Two-arc ring: loan share (solid) and own money (hatched, so it is not colour alone). Arcs draw in over 700ms. */
export default function SplitRing({ loanShare, loanLabel, ownLabel, loanAmount, ownAmount }: SplitRingProps) {
  const { t } = useTranslation();
  const pid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [ready, setReady] = useState(() => prefersReducedMotion());
  useEffect(() => {
    if (ready) return undefined;
    const id = setTimeout(() => setReady(true), 40);
    return () => clearTimeout(id);
  }, [ready]);
  const loan = clamp01(loanShare) * 100;
  const own = 100 - loan;
  const shownLoan = ready ? loan : 0;
  const shownOwn = ready ? own : 0;
  const transition = 'stroke-dasharray 700ms var(--pp-ease), stroke-dashoffset 700ms var(--pp-ease)';
  return (
    <div className="ln-ring" data-testid="loan-ring">
      <div className="ln-ring__dial" role="img" aria-label={`${Math.round(loan)}% ${t('loansV11.fromLoan')}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <pattern id={`lnHatch${pid}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2" height="4" fill="var(--pp-warn)" />
            </pattern>
          </defs>
          <g transform="rotate(-90 50 50)" fill="none" strokeWidth="12">
            <circle cx="50" cy="50" r="40" pathLength={100} stroke="var(--pp-line)" />
            <circle cx="50" cy="50" r="40" pathLength={100} stroke="var(--pp-a)" strokeDasharray={`${shownLoan} 100`} style={{ transition }} />
            <circle cx="50" cy="50" r="40" pathLength={100} stroke={`url(#lnHatch${pid})`} strokeDasharray={`${shownOwn} 100`} strokeDashoffset={-shownLoan} style={{ transition }} />
          </g>
        </svg>
        <span className="ln-ring__centre"><b>{Math.round(loan)}%</b><small>{t('loansV11.fromLoan')}</small></span>
      </div>
      <ul className="ln-ring__legend">
        <li><span className="ln-ring__dot ln-ring__dot--loan" aria-hidden="true" />{loanLabel} <b>{loanAmount}</b></li>
        <li><span className="ln-ring__dot ln-ring__dot--own" aria-hidden="true" />{ownLabel} <b>{ownAmount}</b></li>
      </ul>
    </div>
  );
}
