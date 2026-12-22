import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from 'antd';
import { FlagFilled, FlagOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { smoothPath, splitShares, type PathPoint, type PrepayMarker, type SplitPoint } from '../../utils/loans';
import { prefersReducedMotion } from '../../utils/motion';

export interface EmiSplitChartProps {
  series: SplitPoint[];
  granularity: 'year' | 'month';
  format: (n: number) => string;
  /** Insight line; shown when the prepayment saved something. */
  saved?: { interest: string; months: number };
  /** Prepayment pins (see `prepaymentMarkers`). */
  prepayments?: PrepayMarker[];
  onViewPrepayments?: () => void;
}

const MAX_CHIPS = 4;

const MAX_LABELS = { year: 6, month: 4 };

/** Indices of the x labels: first, then evenly spaced, plus the last one when it does not crowd its neighbour. */
export function labelIndices(n: number, max: number): number[] {
  if (n <= 0) return [];
  const step = Math.max(1, Math.ceil(n / max));
  const out: number[] = [];
  for (let i = 0; i < n; i += step) out.push(i);
  const last = n - 1;
  if (out[out.length - 1] !== last) {
    if (last - out[out.length - 1] >= step * 0.6) out.push(last);
    else out[out.length - 1] = last;
  }
  return out;
}

const areaPath = (upper: PathPoint[], lower: PathPoint[]) => `${smoothPath(upper)} ${smoothPath([...lower].reverse(), 'L')} Z`;

/** "How each payment changed": 100% stacked area (principal, interest, prepayment) per year, keyboard and touch readable. */
export default function EmiSplitChart({ series, granularity, format, saved, prepayments = [], onViewPrepayments }: EmiSplitChartProps) {
  const { t } = useTranslation();
  const pid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const n = series.length;
  const [idx, setIdx] = useState(Math.max(0, n - 1));
  const plotRef = useRef<HTMLDivElement>(null);
  const [tipIdx, setTipIdx] = useState<number | null>(null);
  const [ready, setReady] = useState(() => prefersReducedMotion());
  useEffect(() => {
    if (ready) return undefined;
    const id = setTimeout(() => setReady(true), 40);
    return () => clearTimeout(id);
  }, [ready]);
  useEffect(() => { setIdx((i) => Math.min(i, Math.max(0, n - 1))); }, [n]);

  const geo = useMemo(() => {
    const xs = series.length > 1 ? series.map((_, i) => (i * 100) / (series.length - 1)) : [0, 100];
    const rows = series.length > 1 ? series : [series[0], series[0]].filter(Boolean);
    const pts = (pick: (p: SplitPoint) => number) => rows.map((p, i) => ({ x: xs[i], y: 100 - pick(p) * 100 }));
    const share = (p: SplitPoint, v: number) => (p.total > 0 ? v / p.total : 0);
    const b1 = pts((p) => share(p, p.principal));
    const b2 = pts((p) => share(p, p.principal + p.interest));
    const b3 = pts(() => 1);
    const base = pts(() => 0);
    return { xs, b1, b2, b3, base };
  }, [series]);

  if (n === 0) return null;
  const point = series[Math.min(idx, n - 1)];
  const { interestPct, principalPct } = splitShares(series);
  const hasPrepay = series.some((p) => p.prepay > 0);
  const xPct = (i: number) => (n > 1 ? (i * 100) / (n - 1) : 0);
  const statusWord = (status: PrepayMarker['status']) => t(status === 'made' ? 'loansV11.prepayMade' : 'loansV11.prepayPlanned').toLowerCase();
  const tipOf = (m: PrepayMarker) => `${t('loansV11.pinTip', { month: m.month, amount: format(m.amount) })}, ${t(m.status === 'made' ? 'loansV11.pinMade' : 'loansV11.pinPlanned')}`;
  const here = prepayments.filter((m) => m.seriesIndex === Math.min(idx, n - 1));
  const readout = t('loansV11.splitReadout', { year: point.label, p: format(point.principal), i: format(point.interest) })
    + (point.prepay > 0 ? t('loansV11.splitReadoutPrepay', { x: format(point.prepay) }) : '')
    + here.map((m) => t('loansV11.pinReadout', { status: statusWord(m.status), month: m.month, amount: format(m.amount) })).join('');
  const buckets = Array.from(new Set(prepayments.map((m) => m.seriesIndex))).sort((a, b) => a - b);
  const pins = buckets.map((b) => ({ bucket: b, items: prepayments.filter((m) => m.seriesIndex === b) }));
  const hasMade = prepayments.some((m) => m.status === 'made');
  const hasPlanned = prepayments.some((m) => m.status === 'planned');
  const shareAt = (v: number) => (point.total > 0 ? v / point.total : 0);
  const dots = [shareAt(point.principal), shareAt(point.principal + point.interest), point.prepay > 0 ? 1 : shareAt(point.principal + point.interest)];

  const move = (to: number) => setIdx(Math.max(0, Math.min(n - 1, to)));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); move(idx + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); move(idx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); move(0); }
    else if (e.key === 'End') { e.preventDefault(); move(n - 1); }
    else if (e.key === 'n' || e.key === 'N' || e.key === ']') {
      const next = buckets.find((b) => b > idx);
      if (next !== undefined) { e.preventDefault(); move(next); }
    } else if (e.key === 'p' || e.key === 'P' || e.key === '[') {
      const prev = [...buckets].reverse().find((b) => b < idx);
      if (prev !== undefined) { e.preventDefault(); move(prev); }
    }
  };
  const jumpTo = (bucket: number) => { move(bucket); plotRef.current?.focus(); };
  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width <= 0 || n < 2) return;
    move(Math.round(((e.clientX - r.left) / r.width) * (n - 1)));
  };

  return (
    <section className="ln-glass ln-split pp-spot" data-testid="loan-emi-chart" aria-labelledby="ln-split-h">
      <h2 id="ln-split-h" className="ln-card__title">{t('loansV11.splitTitle')}</h2>
      <p className="ln-split__headline">{t('loansV11.splitHeadline', { pct: principalPct, interestPct })}</p>
      <ul className="ln-split__legend">
        <li><span className="ln-sw ln-sw--principal" aria-hidden="true" />{t('loansV11.principal')}</li>
        <li><span className="ln-sw ln-sw--interest" aria-hidden="true" />{t('loansV11.interest')}</li>
        {hasPrepay && <li><span className="ln-sw ln-sw--prepay" aria-hidden="true" />{t('loansV11.prepayment')}</li>}
        {hasMade && <li data-testid="loan-legend-made"><span className="ln-flag ln-flag--made" aria-hidden="true"><FlagFilled /></span>{t('loansV11.pinMade')}</li>}
        {hasPlanned && <li data-testid="loan-legend-planned"><span className="ln-flag ln-flag--planned" aria-hidden="true"><FlagOutlined /></span>{t('loansV11.pinPlanned')}</li>}
      </ul>
      <div className={`ln-split__frame${pins.length > 0 ? ' has-pins' : ''}`}>
        <div className="ln-split__yaxis" aria-hidden="true"><span style={{ top: '0%' }}>100%</span><span style={{ top: '50%' }}>50%</span><span style={{ top: '100%' }}>0%</span></div>
        <div
          ref={plotRef}
          className="ln-split__plot"
          tabIndex={0}
          role="slider"
          aria-label={t('loansV11.splitTitle')}
          aria-description={t('loansV11.splitPlot')}
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={Math.min(idx, n - 1)}
          aria-valuetext={readout}
          onKeyDown={onKey}
          onPointerDown={onPointer}
          onPointerMove={(e) => { if (e.pointerType === 'mouse' || e.buttons) onPointer(e); }}
        >
          <svg className="ln-split__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ clipPath: ready ? 'inset(0)' : 'inset(0 100% 0 0)', transition: 'clip-path 900ms var(--pp-ease)' }}>
            <defs>
              <pattern id={`lnPrep${pid}`} width="3" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="1.4" height="6" fill="var(--pp-ok)" />
              </pattern>
            </defs>
            {[0, 50, 100].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--pp-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            <path d={areaPath(geo.b1, geo.base)} fill="color-mix(in srgb, var(--pp-a) 70%, transparent)" />
            <path d={areaPath(geo.b2, geo.b1)} fill="color-mix(in srgb, var(--pp-warn) 70%, transparent)" />
            {hasPrepay && <path d={areaPath(geo.b3, geo.b2)} fill={`url(#lnPrep${pid})`} />}
          </svg>
          <span className="ln-split__hair" aria-hidden="true" style={{ left: `${xPct(Math.min(idx, n - 1))}%` }} />
          {pins.length > 0 && (
            <div className="ln-split__pins" data-testid="loan-pins">
              {pins.map((pin) => {
                const tip = pin.items.map(tipOf).join('; ');
                const open = tipIdx === pin.bucket;
                return (
                  <span key={pin.bucket} className="ln-pin" style={{ left: `${xPct(pin.bucket)}%` }} data-testid={`loan-pin-${pin.bucket}`} data-open={open ? 'true' : undefined}>
                    <span className={`ln-pin__line ln-pin__line--${pin.items.some((m) => m.status === 'made') ? 'made' : 'planned'}`} aria-hidden="true" />
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      aria-label={tip}
                      className={`ln-pin__flag ln-flag ln-flag--${pin.items.some((m) => m.status === 'made') ? 'made' : 'planned'}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => { move(pin.bucket); setTipIdx(open ? null : pin.bucket); }}
                    >
                      {pin.items.some((m) => m.status === 'made') ? <FlagFilled /> : <FlagOutlined />}
                      {pin.items.length > 1 && <b className="ln-pin__count">{pin.items.length}</b>}
                    </button>
                    <span role="tooltip" className="ln-pin__tip">{tip}</span>
                  </span>
                );
              })}
            </div>
          )}
          {dots.map((d, k) => <span key={k} className="ln-split__dot" aria-hidden="true" style={{ left: `${xPct(Math.min(idx, n - 1))}%`, top: `${100 - d * 100}%` }} />)}
        </div>
        <div className="ln-split__xaxis" aria-hidden="true">
          {labelIndices(n, MAX_LABELS[granularity]).map((i) => <span key={i} style={{ left: `${xPct(i)}%` }}>{series[i].label}</span>)}
        </div>
      </div>
      <p className="ln-split__readout" data-testid="loan-split-readout" aria-live="polite">{readout}</p>
      {prepayments.length > 0 && (
        <>
          <ul className="ln-split__marks" data-testid="loan-prepay-marks">
            {prepayments.slice(0, MAX_CHIPS).map((m, k) => (
              <li key={`${m.month}-${k}`}>
                <button type="button" className="ln-markchip" data-testid={`loan-prepay-mark-${k}`} onClick={() => jumpTo(m.seriesIndex)}>
                  {m.status === 'made' ? <FlagFilled aria-hidden="true" /> : <FlagOutlined aria-hidden="true" />}
                  {m.month} {format(m.amount)} <span>{statusWord(m.status)}</span>
                </button>
              </li>
            ))}
            {prepayments.length > MAX_CHIPS && (
              <li>
                <button type="button" className="ln-markchip" data-testid="loan-prepay-mark-more" aria-label={t('loansV11.viewPrepay')} onClick={onViewPrepayments}>{`+${prepayments.length - MAX_CHIPS}`}</button>
              </li>
            )}
          </ul>
          {onViewPrepayments && <Button type="link" className="ln-split__link" data-testid="loan-prepay-link-chart" onClick={onViewPrepayments}>{t('loansV11.viewPrepay')}</Button>}
        </>
      )}
      {saved && <p className="ln-hint">{t('loansV11.splitSaved', { interest: saved.interest, months: saved.months })}</p>}
    </section>
  );
}
