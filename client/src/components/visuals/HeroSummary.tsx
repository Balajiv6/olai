import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import HeroStats from '../shared/HeroStats';
import { useTheme, type HeroStyleId } from '../../context/ThemeContext';
import { clamp01 } from '../../utils/visuals';

export interface HeroSummaryProps {
  income: number;
  spent: number;
  spentBasis: 'Actual' | 'Planned';
  format: (n: number) => string;
  /** Overrides the style chosen in Settings (used by tests and previews). */
  styleOverride?: HeroStyleId;
  /** Presentation only: a 112px stage (pouch or rings) with no number rows; the `tiles` style renders nothing. */
  compact?: boolean;
}

type StageProps = Omit<HeroSummaryProps, 'styleOverride' | 'compact'> & { compact?: boolean };
const COMPACT_HEIGHT = 112;

const SACK = 'M46 46 C30 66 8 78 10 122 C12 152 34 162 60 162 C86 162 108 152 110 122 C112 78 90 66 74 46 Z';

function useReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 40);
    return () => window.clearTimeout(id);
  }, []);
  return ready;
}

function Rows({ rows }: { rows: { color: string; label: string; value: string; testId: string }[] }) {
  return (
    <div className="pp-hero__rows">
      {rows.map((r) => (
        <div className="pp-hero__row" key={r.testId} data-testid={r.testId}>
          <i style={{ background: r.color }} />
          <div><small>{r.label}</small><span className="n">{r.value}</span></div>
        </div>
      ))}
    </div>
  );
}

function PouchHero({ income, spent, spentBasis, format, compact }: StageProps) {
  const { t } = useTranslation();
  const uid = useId().replace(/:/g, '');
  const ready = useReady();
  const left = income - spent;
  const spentShare = income > 0 ? clamp01(spent / income) : 0;
  const leftShare = income > 0 ? clamp01(left / income) : 0;
  const H = 116;
  return (
    <div className="pp-hero__flex" data-testid="hero-pouch">
      <svg viewBox="0 0 170 240" height={compact ? COMPACT_HEIGHT : 250} role="img"
        aria-label={compact ? t('expensesPage.heroAria', { income: format(income), spent: format(spent), left: format(left) }) : `Income ${format(income)}, spent ${format(spent)}, left ${format(left)}`}>
        <defs>
          <linearGradient id={`sp${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fb923c" stopOpacity="0.9" /><stop offset="1" stopColor="#ef4444" stopOpacity="0.85" /></linearGradient>
          <linearGradient id={`sv${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--pp-water-1)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--pp-water-2)" stopOpacity="0.92" /></linearGradient>
          <clipPath id={`cl${uid}`}><path d={SACK} /></clipPath>
          <pattern id={`ct${uid}`} width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="var(--pp-a)" /><path d="M0 12 L12 0 M-3 3 L3 -3 M9 15 L15 9" stroke="rgba(255,255,255,.22)" strokeWidth="2" /></pattern>
        </defs>
        <g transform="translate(-4,-4) scale(1.42)">
          <g clipPath={`url(#cl${uid})`}>
            <g style={{ transform: `translateY(${ready ? -(spentShare + leftShare > 1 ? 1 : spentShare + leftShare) * H : 140}px)`, transition: 'transform 1.6s cubic-bezier(.34,1.2,.64,1) .2s' }}>
              <g className="pp-wave"><path d="M0 162 q30 -10 60 0 t60 0 t60 0 t60 0 t60 0 v150 h-300z" fill={`url(#sp${uid})`} /></g>
            </g>
            <g style={{ transform: `translateY(${ready ? -leftShare * H : 140}px)`, transition: 'transform 1.6s cubic-bezier(.34,1.2,.64,1) .5s' }}>
              <g className="pp-wave2"><path d="M-30 162 q30 -10 60 0 t60 0 t60 0 t60 0 t60 0 v150 h-300z" fill={`url(#sv${uid})`} /></g>
            </g>
          </g>
          <path d={SACK} fill={`url(#ct${uid})`} fillOpacity="0.22" stroke="var(--pp-a)" strokeWidth="3" strokeLinejoin="round" />
          <path d="M44 46 L34 24 Q60 14 86 24 L76 46 Z" fill={`url(#ct${uid})`} stroke="var(--pp-a)" strokeWidth="3" strokeLinejoin="round" />
          <path d="M46 47 Q60 53 74 47" fill="none" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" />
          <circle cx="60" cy="54" r="4.5" fill="#fbbf24" stroke="#b7791f" strokeWidth="1.5" />
          <path d="M58 58 q-6 12 -2 20 M62 58 q6 12 2 20" fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      </svg>
      {!compact && <Rows rows={[
        { color: '#34d399', label: 'INCOME · the whole pouch', value: format(income), testId: 'hero-income' },
        { color: '#f97316', label: `SPENT · warm water · ${spentBasis.toLowerCase()}`, value: format(spent), testId: 'hero-spent' },
        { color: 'var(--pp-water-1)', label: 'LEFT TO SAVE · blue water', value: format(left), testId: 'hero-saved' },
      ]} />}
    </div>
  );
}

function RingsHero({ income, spent, format, compact }: StageProps) {
  const { t } = useTranslation();
  const ready = useReady();
  const left = income - spent;
  const rings = [
    { r: 84, p: 1, c: '#34d399', n: 'INCOME', v: income, id: 'hero-income' },
    { r: 62, p: income > 0 ? clamp01(spent / income) : 0, c: '#f97316', n: 'SPENT', v: spent, id: 'hero-spent' },
    { r: 40, p: income > 0 ? clamp01(left / income) : 0, c: 'var(--pp-a)', n: 'LEFT TO SAVE', v: left, id: 'hero-saved' },
  ];
  return (
    <div className="pp-hero__flex" data-testid="hero-rings">
      <svg viewBox="0 0 200 200" height={compact ? COMPACT_HEIGHT : 230} role="img"
        aria-label={compact ? t('expensesPage.heroAria', { income: format(income), spent: format(spent), left: format(left) }) : 'Income, spent and left to save rings'}>
        {rings.map((g, i) => {
          const C = 2 * Math.PI * g.r;
          return (
            <g key={g.id}>
              <circle cx="100" cy="100" r={g.r} fill="none" stroke="var(--pp-line)" strokeWidth="15" />
              <circle cx="100" cy="100" r={g.r} fill="none" stroke={g.c} strokeWidth="15" strokeLinecap="round" transform="rotate(-90 100 100)" strokeDasharray={C} strokeDashoffset={ready ? C * (1 - g.p) : C} style={{ transition: `stroke-dashoffset 1.5s cubic-bezier(.34,1.3,.64,1) ${i * 250 + 200}ms` }} />
            </g>
          );
        })}
      </svg>
      {!compact && <Rows rows={rings.map((g) => ({ color: g.c, label: g.n, value: format(g.v), testId: g.id }))} />}
    </div>
  );
}

/** Top-of-dashboard summary. The look (pouch, rings or tiles) comes from Settings. */
export default function HeroSummary(props: HeroSummaryProps) {
  const { config } = useTheme();
  const style = props.styleOverride ?? config.hero;
  const { styleOverride: _ignored, ...rest } = props;
  void _ignored;
  if (rest.compact) {
    if (style === 'tiles') return null;
    return (
      <div className="pp-hero pp-hero--compact" data-testid="hero-summary" data-style={style}>
        {style === 'rings' ? <RingsHero {...rest} /> : <PouchHero {...rest} />}
      </div>
    );
  }
  if (style === 'tiles') return <HeroStats income={rest.income} spent={rest.spent} spentBasis={rest.spentBasis} format={rest.format} />;
  return (
    <div className="pp-hero card-like" data-testid="hero-summary" data-style={style}>
      {style === 'rings' ? <RingsHero {...rest} /> : <PouchHero {...rest} />}
    </div>
  );
}
