import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { CheckOutlined, MinusOutlined, ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { prefersReducedMotion } from '../../utils/motion';
import {
  barFractions, historyDifference, historyStatus, stripScale, summarizeHistory, type HistoryStatus, type MonthPoint,
} from '../../utils/expensesView';
import { Amount } from '../ui';
import { useMask } from '../../context/PrivacyContext';

export interface HistoryStripProps {
  /** Oldest first; the last point is the latest month. */
  points: MonthPoint[];
  /** `"YYYY-MM"` of the month the page shows. */
  selectedIso: string;
  locale: string;
  /** Formats an amount (unmasked); the strip wraps it in `<Amount>` so privacy mode masks it. */
  format: (n: number) => string;
  onSelect: (point: MonthPoint) => void;
}

const BADGE_ICON: Record<Exclude<HistoryStatus, 'nodata'>, ReactNode> = {
  over: <ArrowUpOutlined aria-hidden="true" />,
  under: <ArrowDownOutlined aria-hidden="true" />,
  on: <CheckOutlined aria-hidden="true" />,
};

/**
 * Month-by-month spending history: a horizontally scrollable strip (snap, starts at the latest month). Each column shows
 * the spent bar against a marker at the monthly plan and an Over / Under / On plan badge with the difference.
 * Months without entered actuals are dim and not counted. Tapping a column selects that month.
 */
export default function HistoryStrip({ points, selectedIso, locale, format, onSelect }: HistoryStripProps) {
  const { t } = useTranslation();
  const { mask } = useMask();
  const spoken = (n: number) => mask(format(n));
  const scrollRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const first = useRef(true);
  const [ready, setReady] = useState(false);
  const selectedIdx = points.findIndex((p) => p.iso === selectedIso);
  const [focusIdx, setFocusIdx] = useState(Math.max(0, selectedIdx >= 0 ? selectedIdx : points.length - 1));
  const scale = useMemo(() => stripScale(points, 0), [points]);
  const summary = useMemo(() => summarizeHistory(points), [points]);
  const shortFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short' }), [locale]);
  const longFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), [locale]);
  const yearFmt = useMemo(() => new Intl.DateTimeFormat(locale, { year: 'numeric' }), [locale]);

  // Start at the latest month (the right end).
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setReady(true), 40);
    return () => clearTimeout(id);
  }, []);

  // A month picked elsewhere (the month pill) scrolls into view; the first render keeps the latest month.
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    const id = setTimeout(() => {
      const el = itemRefs.current[selectedIdx];
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }, 0);
    return () => clearTimeout(id);
  }, [selectedIdx, selectedIso]);

  const moveFocus = (to: number) => {
    const next = Math.max(0, Math.min(points.length - 1, to));
    setFocusIdx(next);
    itemRefs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); moveFocus(focusIdx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); moveFocus(focusIdx - 1); }
    else if (e.key === 'Home') { e.preventDefault(); moveFocus(0); }
    else if (e.key === 'End') { e.preventDefault(); moveFocus(points.length - 1); }
  };

  const headline = summary.counted === 0
    ? t('expensesPage.historyNone')
    : t('expensesPage.historySummary', { over: summary.over, counted: summary.counted });
  const statusText = (s: HistoryStatus) => t(`expensesPage.history_${s}`);

  return (
    <section className="pp-hist pp-spot" aria-label={t('expensesPage.history')} data-testid="expenses-strip">
      <header className="pp-hist__head">
        <h2 className="pp-hist__title">{t('expensesPage.historyTitle', { count: summary.months })}</h2>
        <p className="pp-hist__sum" data-testid="history-summary">{headline}</p>
        {summary.averageSpent !== null && (
          <p className="pp-hist__avg" data-testid="history-average">
            {t('expensesPage.historyAverage')} <Amount>{format(summary.averageSpent)}</Amount>
          </p>
        )}
      </header>
      <div className="pp-hist__scroll" ref={scrollRef} tabIndex={-1}>
        <ul className="pp-hist__list" style={{ '--n': points.length } as CSSProperties} onKeyDown={onKey}>
          {points.map((p, i) => {
            const status = historyStatus(p);
            const f = barFractions(p, scale);
            const diff = historyDifference(p);
            const selected = p.iso === selectedIso;
            const showYear = i === 0 || p.date.getMonth() === 0;
            const month = longFmt.format(p.date);
            const label = status === 'nodata'
              ? t('expensesPage.historyItemNoData', { month, plan: spoken(p.planned) })
              : t(`expensesPage.historyItem_${status}`, { month, spent: spoken(p.spent), plan: spoken(p.planned), diff: spoken(diff) });
            return (
              <li key={p.iso}>
                <button
                  ref={(el) => { itemRefs.current[i] = el; }}
                  type="button"
                  className={`pp-hist__col is-${status}${selected ? ' is-selected' : ''}`}
                  data-testid={`strip-month-${p.iso}`}
                  data-status={status}
                  aria-current={selected ? 'true' : undefined}
                  aria-label={label}
                  tabIndex={i === focusIdx ? 0 : -1}
                  style={{ '--i': i, '--spent': f.spent, '--plan': f.planned } as CSSProperties}
                  onClick={() => onSelect(p)}
                  onFocus={() => setFocusIdx(i)}
                >
                  <span className="pp-hist__mon">
                    {shortFmt.format(p.date)}
                    {showYear && <small>{yearFmt.format(p.date)}</small>}
                  </span>
                  <span className={`pp-hist__bar${ready ? ' is-ready' : ''}`} aria-hidden="true">
                    {status !== 'nodata' && <span className="pp-hist__fill" />}
                    {p.planned > 0 && <span className="pp-hist__plan" />}
                  </span>
                  <span className="pp-hist__badge" aria-hidden="true">
                    {status === 'nodata' ? <MinusOutlined /> : (
                      <>
                        <span className="pp-hist__tag">{BADGE_ICON[status]}{statusText(status)}</span>
                        {status !== 'on' && <span className="pp-hist__diff"><Amount>{format(diff)}</Amount></span>}
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
