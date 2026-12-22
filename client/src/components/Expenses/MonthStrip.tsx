import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { prefersReducedMotion } from '../../utils/motion';
import { barFractions, monthPlannedLabel, stripScale, type MonthPoint } from '../../utils/expensesView';

export interface MonthStripProps {
  points: MonthPoint[];
  /** `"YYYY-MM"` of the selected month. */
  selectedIso: string;
  income: number;
  locale: string;
  format: (n: number) => string;
  onSelect: (point: MonthPoint) => void;
}

/** 12-month overview: one bar per month on a shared scale, hatched when only planned, tick at the plan. */
export default function MonthStrip({ points, selectedIso, income, locale, format, onSelect }: MonthStripProps) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  const selectedIdx = Math.max(0, points.findIndex((p) => p.iso === selectedIso));
  const [focusIdx, setFocusIdx] = useState(selectedIdx);
  const scale = useMemo(() => stripScale(points, income), [points, income]);
  const shortFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short' }), [locale]);
  const longFmt = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), [locale]);
  const yearFmt = useMemo(() => new Intl.DateTimeFormat(locale, { year: 'numeric' }), [locale]);

  useSlidingIndicator(listRef, selectedIso);

  useEffect(() => {
    const id = setTimeout(() => setReady(true), 40);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => { setFocusIdx(selectedIdx); }, [selectedIdx]);

  // Keep the selected month centred (matters on mobile, where the strip scrolls).
  useEffect(() => {
    const id = setTimeout(() => {
      const el = itemRefs.current[selectedIdx];
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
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

  return (
    <section className="pp-exp-strip pp-spot" aria-label={t('expensesPage.monthStrip')} data-testid="expenses-strip">
      <ul className="pp-exp-strip__list" ref={listRef} onKeyDown={onKey}>
        <li className="pp-navind pp-exp-strip__ind" aria-hidden="true" role="presentation" />
        {points.map((p, i) => {
          const f = barFractions(p, scale);
          const kind = monthPlannedLabel(p);
          const over = p.hasActuals && p.spent > p.planned;
          const showYear = i === 0 || p.date.getMonth() === 0;
          const selected = p.iso === selectedIso;
          const suffix = over ? t('expensesPage.stripOver') : kind !== 'actual' ? t('expensesPage.stripPlannedOnly') : '';
          const label = `${t('expensesPage.stripItemLabel', { month: longFmt.format(p.date), spent: format(p.spent), income: format(income) })}${suffix ? `, ${suffix}` : ''}`;
          return (
            <li key={p.iso}>
              <button
                ref={(el) => { itemRefs.current[i] = el; }}
                type="button"
                className={`pp-exp-strip__item${selected ? ' is-selected' : ''}${kind !== 'actual' ? ' is-planned' : ''}${over ? ' is-over' : ''}${p.isFuture ? ' is-future' : ''}`}
                data-testid={`strip-month-${p.iso}`}
                data-nav-key={p.iso}
                data-kind={kind}
                aria-current={selected ? 'true' : undefined}
                aria-label={label}
                title={label}
                tabIndex={i === focusIdx ? 0 : -1}
                style={{ '--i': i, '--spent': f.spent, '--plan': f.planned } as CSSProperties}
                onClick={() => onSelect(p)}
                onFocus={() => setFocusIdx(i)}
              >
                <span className="pp-exp-strip__mon">
                  {shortFmt.format(p.date)}
                  {showYear && <small>{yearFmt.format(p.date)}</small>}
                </span>
                <span className={`pp-exp-strip__bar${ready ? ' is-ready' : ''}`} aria-hidden="true">
                  <span className="pp-exp-strip__fill" />
                  <span className="pp-exp-strip__tick" />
                </span>
                {p.isFuture && <i className="pp-exp-strip__dot" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
