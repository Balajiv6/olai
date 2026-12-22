import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowRightOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { loanFlowParams } from '../../utils/loans';
import { prefersReducedMotion } from '../../utils/motion';
import { BankArt, Confetti, HomeArt } from './loanArt';

export interface LoanFlowProps {
  paid: number;
  remaining: number;
  emi: number;
  endLabel?: string;
  format: (n: number) => string;
  /** Default derived: nothing left to repay means closed. */
  state?: 'active' | 'closed';
  /** Play the one-time celebration (confetti, burst) when the loan is closed. */
  celebrate?: boolean;
  onCelebrated?: () => void;
  loanKind?: 'home' | 'other';
  bankLabel?: string;
  homeLabel?: string;
}

const ROUTE = 'M150 150 C 230 40 330 40 410 150';
const READY_MS = 40;
const BURST_DELAY_MS = 700;
const BURST_MS = 2000;
const CLOSED_EPSILON = 0.5;

const cleanId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');

/**
 * Home (left) -> route with flowing coins -> bank (right): you pay the bank from home. The home fills with the repaid
 * share (ownership), the bank's hatched debt stack shrinks by the same share. All art is inline SVG without text;
 * labels are HTML so they scale and translate. The route is the same path as before, read the other way.
 * Motion: setTimeout only, SMIL paused while the tab is hidden, nothing animated under reduced motion.
 */
export default function LoanFlow({ paid, remaining, emi, format, state, celebrate = false, onCelebrated, loanKind = 'home', bankLabel, homeLabel }: LoanFlowProps) {
  const { t } = useTranslation();
  const uid = cleanId(useId());
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const resolved: 'active' | 'closed' = state ?? (remaining <= CLOSED_EPSILON ? 'closed' : 'active');
  const closed = resolved === 'closed';
  const { pct, coins, dur } = loanFlowParams(paid, remaining, resolved);
  const [ready, setReady] = useState(reduced);
  const [burst, setBurst] = useState(false);
  const [announce, setAnnounce] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const celebratedRef = useRef(onCelebrated);
  celebratedRef.current = onCelebrated;

  useEffect(() => {
    if (reduced) return undefined;
    const id = setTimeout(() => setReady(true), READY_MS);
    return () => clearTimeout(id);
  }, [reduced]);

  useEffect(() => {
    if (!closed || !celebrate) return undefined;
    if (reduced) {
      const id = setTimeout(() => { setAnnounce(true); celebratedRef.current?.(); }, 0);
      return () => clearTimeout(id);
    }
    let stop: ReturnType<typeof setTimeout> | undefined;
    const start = setTimeout(() => {
      setBurst(true);
      setAnnounce(true);
      stop = setTimeout(() => { setBurst(false); celebratedRef.current?.(); }, BURST_MS);
    }, BURST_DELAY_MS);
    return () => { clearTimeout(start); if (stop) clearTimeout(stop); };
  }, [closed, celebrate, reduced]);

  useEffect(() => {
    if (reduced) return undefined;
    const onVisibility = () => {
      const svg = svgRef.current;
      if (!svg) return;
      if (document.hidden) svg.pauseAnimations?.(); else svg.unpauseAnimations?.();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [reduced]);

  const shown = ready ? pct : 0;
  const pctLabel = Math.round(pct * 100);
  const total = paid + remaining;
  const ariaLabel = closed
    ? t('loansV11.flowAriaClosed', { total: format(total) })
    : t('loansV11.flowAriaActive', { pct: pctLabel, remaining: format(remaining) });
  const showCoins = !closed && !reduced;
  const gradId = `lnRoute${uid}`;
  const arrowId = `lnArrow${uid}`;
  const arrowOnId = `lnArrowOn${uid}`;

  return (
    <div className={`ln-scene${closed ? ' is-closed' : ''}${reduced ? ' is-reduced' : ''}`} data-testid="loan-flow" data-state={resolved}>
      <svg ref={svgRef} viewBox="0 0 560 220" preserveAspectRatio="xMidYMid meet" role="img" aria-label={ariaLabel} className="ln-scene__svg">
        <defs>
          <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="150" y1="0" x2="410" y2="0">
            <stop offset="0" stopColor="var(--pp-a)" />
            <stop offset="1" stopColor="var(--pp-a2)" />
          </linearGradient>
          <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0 L10 5 L0 10 Z" fill="var(--pp-line)" />
          </marker>
          <marker id={arrowOnId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0 L10 5 L0 10 Z" fill="var(--pp-a2)" />
          </marker>
        </defs>
        <g aria-hidden="true">
          <g transform="translate(390 0)" data-testid="loan-bank-art">
            <g className="ln-bankwrap" style={showCoins ? { animationDuration: `${dur / coins}s` } : undefined}>
              <BankArt share={ready ? 1 - pct : 1} clipId={`lnBank${uid}`} open={closed} />
            </g>
          </g>
          {!closed && <path className={`ln-track${reduced ? '' : ' ln-march'}`} d={ROUTE} fill="none" stroke="var(--pp-line)" strokeWidth="3" strokeDasharray="6 8" markerEnd={`url(#${arrowId})`} />}
          <path
            className="ln-paidroute"
            d={ROUTE}
            fill="none"
            pathLength={1}
            stroke={`url(#${gradId})`}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${shown} 1`}
            markerEnd={closed || shown >= 1 ? `url(#${arrowOnId})` : undefined}
            style={{ transition: 'stroke-dasharray 1.1s var(--pp-ease)' }}
          />
          <g transform="translate(-390 0)" data-testid="loan-home-art">
            <HomeArt share={ready ? pct : 0} lit={closed} kind={loanKind} eqId={`lnEq${uid}`} clipId={`lnHome${uid}`} />
          </g>
          {showCoins && Array.from({ length: coins }, (_, i) => (
            <circle key={i} className="ln-coin" r="7" fill="var(--pp-warn)" stroke="color-mix(in srgb, var(--pp-ink) 25%, transparent)" strokeWidth="1.5" opacity="0">
              <animateMotion dur={`${dur}s`} begin={`${((i * dur) / coins).toFixed(2)}s`} repeatCount="indefinite" path={ROUTE} />
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.9;1" dur={`${dur}s`} begin={`${((i * dur) / coins).toFixed(2)}s`} repeatCount="indefinite" />
            </circle>
          ))}
          {closed && (
            <g className={`ln-badge${burst ? ' is-pop' : ''}`}>
              <circle cx="85" cy="96" r="17" fill="var(--pp-ok)" />
              <path d="M77 96 L83 102 L94 90" fill="none" stroke="var(--pp-on-accent)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )}
        </g>
      </svg>
      {burst && (
        <svg className="ln-scene__svg ln-scene__burst" viewBox="0 0 560 220" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <circle key={i} r="7" fill="var(--pp-warn)" stroke="color-mix(in srgb, var(--pp-ink) 25%, transparent)" strokeWidth="1.5" opacity="0">
              <animateMotion dur="1.6s" begin={`${(i * 0.18).toFixed(2)}s`} repeatCount="1" fill="freeze" path={ROUTE} />
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.9;1" dur="1.6s" begin={`${(i * 0.18).toFixed(2)}s`} repeatCount="1" />
            </circle>
          ))}
        </svg>
      )}
      {burst && <Confetti />}
      <span className="ln-chip ln-chip--mid" data-testid="loan-flow-chip">
        {closed
          ? <><CheckCircleOutlined aria-hidden="true" /> {t('loansV11.fullyPaid')}</>
          : <><ArrowRightOutlined aria-hidden="true" /> {t('loansV11.payPerMonth', { amount: format(emi) })}</>}
      </span>
      <div className="ln-scene__labels" aria-hidden="true">
        <span className="ln-scene__block" data-testid="loan-flow-home-label">
          <b>{loanKind === 'other' ? t('loansV11.you') : homeLabel}</b>
          <small>{t('loansV11.flowOwn', { pct: pctLabel })}</small>
        </span>
        <span className="ln-scene__block ln-scene__block--end" data-testid="loan-flow-bank-label">
          <b>{bankLabel || t('loansV11.bank')}</b>
          <small>{closed ? t('loansV11.flowOwedNone') : t('loansV11.flowOwed', { amount: format(remaining) })}</small>
        </span>
      </div>
      <p role="status" className="ln-sr">{announce ? t('loansV11.paidOffTitle') : ''}</p>
    </div>
  );
}
