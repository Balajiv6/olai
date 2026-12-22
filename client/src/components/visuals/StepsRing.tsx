import { useEffect, useState } from 'react';
import { fillFraction } from '../../utils/visuals';

export interface StepsRingProps { steps: number; goal: number }

/** Daily steps as a progress ring with a small walking figure. */
export default function StepsRing({ steps, goal }: StepsRingProps) {
  const C = 2 * Math.PI * 66;
  const p = fillFraction(steps, goal);
  const left = Math.max(0, goal - steps);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 40);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="pp-steps" data-testid="steps-ring" role="img" aria-label={`${steps.toLocaleString('en-GB')} of ${goal.toLocaleString('en-GB')} steps`}>
      <svg viewBox="0 0 160 170" height={190}>
        <defs><linearGradient id="ppSteps" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--pp-a2)" /><stop offset="1" stopColor="#34d399" /></linearGradient></defs>
        <circle cx="80" cy="85" r="66" fill="none" stroke="var(--pp-line)" strokeWidth="12" />
        <circle cx="80" cy="85" r="66" fill="none" stroke="url(#ppSteps)" strokeWidth="12" strokeLinecap="round" transform="rotate(-90 80 85)" strokeDasharray={C} strokeDashoffset={ready ? C * (1 - p) : C} style={{ transition: 'stroke-dashoffset 1.6s cubic-bezier(.34,1.3,.64,1)' }} />
        <g className="pp-walker" transform="translate(0,5)">
          <circle cx="80" cy="52" r="7" fill="var(--pp-ink)" />
          <line x1="80" y1="60" x2="80" y2="96" stroke="var(--pp-ink)" strokeWidth="5" strokeLinecap="round" />
          <line className="a1" x1="80" y1="68" x2="80" y2="88" stroke="var(--pp-muted)" strokeWidth="4.5" strokeLinecap="round" />
          <line className="a2" x1="80" y1="68" x2="80" y2="88" stroke="var(--pp-ink)" strokeWidth="4.5" strokeLinecap="round" />
          <line className="l1" x1="80" y1="96" x2="80" y2="120" stroke="var(--pp-muted)" strokeWidth="5" strokeLinecap="round" />
          <line className="l2" x1="80" y1="96" x2="80" y2="120" stroke="var(--pp-ink)" strokeWidth="5" strokeLinecap="round" />
        </g>
        <text x="80" y="156" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--pp-ink)">{steps.toLocaleString('en-GB')} steps</text>
        <text x="80" y="168" textAnchor="middle" fontSize="10" fill="var(--pp-muted)">{left > 0 ? `${left.toLocaleString('en-GB')} to go` : 'Goal reached 🎉'}</text>
      </svg>
    </div>
  );
}
