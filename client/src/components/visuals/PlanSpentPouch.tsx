import { useId } from 'react';
import { clamp01 } from '../../utils/visuals';

export interface PlanSpentPouchProps {
  planned: number;
  spent: number;
  /** Accessible description of the pouch. */
  label: string;
  /** Pixel height. */
  size?: number;
}

const SACK = 'M46 46 C30 66 8 78 10 122 C12 152 34 162 60 162 C86 162 108 152 110 122 C112 78 90 66 74 46 Z';
const TOP = 46;
const BASE = 162;

/**
 * The Expenses / Savings grandma's pouch, static and two-tone: the water tone is the planned amount, the warm tone is
 * what was spent. Both levels are relative to the larger of the two, so an overspend fills the pouch and a dashed line marks the plan.
 */
export default function PlanSpentPouch({ planned, spent, label, size = 72 }: PlanSpentPouchProps) {
  const uid = useId().replace(/:/g, '');
  const scale = Math.max(planned, spent, 0);
  const plannedShare = scale > 0 ? clamp01(planned / scale) : 0;
  const spentShare = scale > 0 ? clamp01(spent / scale) : 0;
  const over = spent > planned;
  const H = BASE - TOP;
  const level = (share: number) => BASE - share * H;
  const spentVar = over ? 'var(--pp-bad)' : 'var(--pp-warn)';
  return (
    <svg className="pp-planpouch" data-testid="month-pouch" role="img" aria-label={label} viewBox="0 0 120 170" height={size} width={Math.round((size * 120) / 170)}>
      <defs>
        <linearGradient id={`pw${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--pp-water-1)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--pp-water-2)" stopOpacity="0.9" /></linearGradient>
        <clipPath id={`pc${uid}`}><path d={SACK} /></clipPath>
        <pattern id={`pt${uid}`} width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="var(--pp-a)" /><path d="M0 12 L12 0 M-3 3 L3 -3 M9 15 L15 9" stroke="rgba(255,255,255,.22)" strokeWidth="2" /></pattern>
      </defs>
      <g clipPath={`url(#pc${uid})`}>
        {plannedShare > 0 && <rect data-testid="pouch-planned" x="0" width="120" y={level(plannedShare)} height={BASE - level(plannedShare) + 4} fill={`url(#pw${uid})`} />}
        {spentShare > 0 && <rect data-testid="pouch-spent" x="0" width="120" y={level(spentShare)} height={BASE - level(spentShare) + 4} fill={spentVar} fillOpacity="0.88" />}
        {over && plannedShare > 0 && <line x1="0" x2="120" y1={level(plannedShare)} y2={level(plannedShare)} stroke="var(--pp-water-1)" strokeWidth="3" strokeDasharray="6 4" />}
      </g>
      <path d={SACK} fill={`url(#pt${uid})`} fillOpacity="0.22" stroke="var(--pp-a)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M44 46 L34 24 Q60 14 86 24 L76 46 Z" fill={`url(#pt${uid})`} stroke="var(--pp-a)" strokeWidth="3" strokeLinejoin="round" />
      <path d="M46 47 Q60 53 74 47" fill="none" stroke="var(--pp-warn)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="54" r="4.5" fill="var(--pp-warn)" stroke="var(--pp-line)" strokeWidth="1.5" />
      <path d="M58 58 q-6 12 -2 20 M62 58 q6 12 2 20" fill="none" stroke="var(--pp-warn)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
