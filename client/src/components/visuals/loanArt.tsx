import type { CSSProperties } from 'react';

/** Decorative inline-SVG art for the loan scene (design spec 17.4). Tokens only, no text, always aria-hidden by the parent. */

const BODY = 'color-mix(in srgb, var(--pp-ink) 8%, var(--pp-sheet))';
const STROKE = 'color-mix(in srgb, var(--pp-ink) 70%, transparent)';

export const BANK_STACK_TOP = 111;
export const BANK_STACK_BOTTOM = 168;
const COINS = 6;
const COIN_H = (BANK_STACK_BOTTOM - BANK_STACK_TOP) / COINS;

/** Number of debt bars still visible for the unpaid `share` (0..1): ceil(share * 6). */
export const debtBars = (share: number): number => Math.ceil(Math.min(1, Math.max(0, share)) * COINS - 1e-9);

/**
 * Columned bank facade with a vault window. `share` (0..1) is how much of the DEBT stack is still visible: hatched bars
 * (not solid coins), so what the bank is owed never looks like the coins travelling to it. `open` swings the vault door
 * open (loan closed, nothing owed).
 */
export function BankArt({ share, clipId, open = false }: { share: number; clipId: string; open?: boolean }) {
  const s = Math.min(1, Math.max(0, share));
  const h = (BANK_STACK_BOTTOM - BANK_STACK_TOP) * s;
  const bars = debtBars(s);
  const hatchId = `${clipId}Hatch`;
  return (
    <g className="ln-bank">
      <defs>
        <clipPath id={clipId}>
          <rect x="60" width="52" style={{ y: `${BANK_STACK_BOTTOM - h}px`, height: `${h}px`, transition: 'y 1.4s var(--pp-spring), height 1.4s var(--pp-spring)' }} />
        </clipPath>
        <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="var(--pp-sheen)" />
          <rect width="3" height="6" fill="var(--pp-warn)" />
        </pattern>
      </defs>
      <rect x="20" y="182" width="130" height="8" rx="2" fill={BODY} stroke={STROKE} strokeWidth="2" />
      <rect x="28" y="174" width="114" height="8" rx="2" fill={BODY} stroke={STROKE} strokeWidth="2" />
      <rect x="32" y="96" width="106" height="78" fill={BODY} stroke={STROKE} strokeWidth="2.5" />
      <path d="M24 96 L85 56 L146 96 Z" fill="var(--pp-a2)" stroke={STROKE} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="85" cy="82" r="6" fill="var(--pp-sheet)" stroke={STROKE} strokeWidth="2" />
      {[38, 52, 118, 132].map((x) => <rect key={x} x={x - 4} y="100" width="8" height="70" rx="2" fill="var(--pp-sheet)" stroke={STROKE} strokeWidth="1.5" />)}
      <rect x="60" y="106" width="50" height="62" rx="6" fill="color-mix(in srgb, var(--pp-ink) 16%, var(--pp-sheet))" stroke={STROKE} strokeWidth="2" />
      <g clipPath={`url(#${clipId})`} className="ln-debt">
        {Array.from({ length: bars }, (_, i) => (
          <rect key={i} className="ln-debt__bar" x="64" y={BANK_STACK_BOTTOM - (i + 1) * COIN_H + 1} width="42" height={COIN_H - 2} rx="3.5" fill={`url(#${hatchId})`} stroke="var(--pp-warn)" strokeWidth="1.2" />
        ))}
      </g>
      <g className={`ln-vault${open ? ' ln-vault-open' : ''}`} data-testid="loan-vault" data-open={open ? 'true' : 'false'}>
        <rect x="60" y="106" width="50" height="62" rx="6" fill="color-mix(in srgb, var(--pp-ink) 22%, var(--pp-sheet))" fillOpacity="0.18" stroke={STROKE} strokeWidth="2.5" />
        <circle className="ln-vault__wheel" cx="85" cy="137" r="8" fill="var(--pp-sheet)" stroke={STROKE} strokeWidth="2" />
      </g>
    </g>
  );
}

/** House (or a flat-roofed building) whose walls fill with equity as the loan is repaid. */
export function HomeArt({ share, lit, kind, eqId, clipId }: { share: number; lit: boolean; kind: 'home' | 'other'; eqId: string; clipId: string }) {
  const s = Math.min(1, Math.max(0, share));
  const h = 78 * s;
  const pane = lit ? 'color-mix(in srgb, var(--pp-warn) 70%, transparent)' : 'var(--pp-sheet)';
  return (
    <g className="ln-home">
      <defs>
        <linearGradient id={eqId} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="var(--pp-a)" />
          <stop offset="1" stopColor="var(--pp-a2)" />
        </linearGradient>
        <clipPath id={clipId}><rect x="420" y="112" width="110" height="78" rx="4" /></clipPath>
      </defs>
      <rect x="420" y="112" width="110" height="78" rx="4" fill={BODY} />
      <g clipPath={`url(#${clipId})`}>
        <rect x="420" width="110" fill={`url(#${eqId})`} opacity="0.85" style={{ y: `${190 - h}px`, height: `${h}px`, transition: 'y 1.4s var(--pp-spring), height 1.4s var(--pp-spring)' }} />
      </g>
      <rect x="420" y="112" width="110" height="78" rx="4" fill="none" stroke={STROKE} strokeWidth="2.5" />
      {kind === 'home'
        ? <path d="M410 116 L475 62 L540 116 Z" fill="var(--pp-a)" stroke={STROKE} strokeWidth="2.5" strokeLinejoin="round" />
        : <rect x="412" y="100" width="126" height="14" rx="3" fill="var(--pp-a)" stroke={STROKE} strokeWidth="2.5" />}
      <rect x="465" y="152" width="20" height="38" rx="3" fill="var(--pp-warn)" stroke={STROKE} strokeWidth="1.5" />
      <rect className="ln-window" x="432" y="128" width="22" height="20" rx="3" fill={pane} stroke={STROKE} strokeWidth="1.5" />
      <rect className="ln-window" x="496" y="128" width="22" height="20" rx="3" fill={pane} stroke={STROKE} strokeWidth="1.5" />
    </g>
  );
}

const CONFETTI_COLORS = ['var(--pp-a)', 'var(--pp-a2)', 'var(--pp-ok)', 'var(--pp-warn)'];
const CONFETTI_COUNT = 16;

/** 16 pieces radiating from the roof peak. Pure CSS (see `.ln-confetti*`); positions come from index math, not randomness. */
export function Confetti() {
  return (
    <div className="ln-confetti" data-testid="loan-celebration" aria-hidden="true">
      {Array.from({ length: CONFETTI_COUNT }, (_, i) => {
        const angle = (i / CONFETTI_COUNT) * Math.PI * 2;
        const dist = 70 + (i % 4) * 18;
        const style = {
          '--dx': `${Math.round(Math.cos(angle) * dist)}px`,
          '--dy': `${Math.round(Math.sin(angle) * dist - 20)}px`,
          '--rot': `${(i * 47) % 360}deg`,
          background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        } as CSSProperties;
        return <span key={i} className="ln-confetti__piece" style={style} />;
      })}
    </div>
  );
}
