import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { SavingsGoal } from '../../types';
import { addMonthsYm, buildMonthPlanGrid, type GridOpts } from '../../utils/savingsPlan';
import MonthTile, { monthYear } from './MonthTile';

export interface MonthPlanGridProps {
  goals: SavingsGoal[];
  today: Date;
  toBase: GridOpts['toBase'];
  locale?: string;
  /** Currency CODE shown in the caption (never a symbol). */
  currencyCode: string;
  format: (n: number) => string;
  onOpen: (ym: string) => void;
}

const STEP = 12;

/** The month plan calendar: 3 past + current + 12 future months as water-filled tiles, pageable by 12 months. */
export default function MonthPlanGrid({ goals, today, toBase, locale, currencyCode, format, onOpen }: MonthPlanGridProps) {
  const { t } = useTranslation();
  const [shift, setShift] = useState(0);
  const [ready, setReady] = useState(false);
  const [focusIdx, setFocusIdx] = useState(3);
  const listRef = useRef<HTMLUListElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 40);
    return () => window.clearTimeout(id);
  }, []);

  const cells = useMemo(() => buildMonthPlanGrid(goals, today, { shift, toBase }), [goals, today, shift, toBase]);
  const first = cells[0].ym;
  const last = cells[cells.length - 1].ym;
  const hasAny = goals.some((g) => (g.monthlyPlan || []).length > 0 || (g.actualPlan || []).length > 0);

  const ymOf = (iso: string) => dayjs(iso).format('YYYY-MM');
  const allYm = goals.flatMap((g) => [...(g.monthlyPlan || []), ...(g.actualPlan || [])].map((r) => ymOf(r.month))).sort();
  const cur = addMonthsYm(first, 3 - shift); // current month key
  const earliest = addMonthsYm(allYm[0] ?? cur, -STEP);
  const latestPlanned = goals.flatMap((g) => (g.monthlyPlan || []).map((r) => ymOf(r.month))).sort().pop() ?? cur;
  const prevDisabled = first <= earliest;
  const nextDisabled = last >= addMonthsYm(latestPlanned, STEP);
  const todayInWindow = shift === 0;

  const past = cells.filter((c) => c.relation === 'past');
  const done = past.filter((c) => c.planned > 0 && c.diff >= 0).length;

  const move = (to: number) => {
    const clamped = Math.max(0, Math.min(cells.length - 1, to));
    setFocusIdx(clamped);
    refs.current[clamped]?.focus();
  };
  const onKey = (idx: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const cols = Math.max(1, (listRef.current ? getComputedStyle(listRef.current).gridTemplateColumns.split(' ').filter(Boolean).length : 0) || 4);
    const map: Record<string, number> = {
      ArrowRight: idx + 1, ArrowLeft: idx - 1, ArrowDown: idx + cols, ArrowUp: idx - cols, Home: 0, End: cells.length - 1,
    };
    if (e.key in map) { e.preventDefault(); move(map[e.key]); }
  };

  return (
    <section className="sv-plan pp-spot" aria-labelledby="sv-plan-h" data-testid="plan-grid">
      <div className="sv-plan__head">
        <div className="sv-plan__titles">
          <h2 id="sv-plan-h" className="sv-plan__title">{t('savingsV10.planTitle')}</h2>
          <span className="sv-plan__range" data-testid="plan-range">{monthYear(first, locale)} - {monthYear(last, locale)}</span>
        </div>
        <div className="sv-plan__pager">
          {!todayInWindow && (
            <button type="button" className="sv-plan__today" data-testid="plan-today" onClick={() => { setShift(0); setFocusIdx(3); }}>{t('savingsV10.planToday')}</button>
          )}
          <button type="button" className="sv-plan__nav" data-testid="plan-pager-prev" aria-label={t('savingsV10.earlier')} disabled={prevDisabled} onClick={() => setShift((s) => s - STEP)}><LeftOutlined /></button>
          <button type="button" className="sv-plan__nav" data-testid="plan-pager-next" aria-label={t('savingsV10.later')} disabled={nextDisabled} onClick={() => setShift((s) => s + STEP)}><RightOutlined /></button>
        </div>
      </div>
      <p className="sv-plan__unit">{hasAny ? t('savingsV10.planUnit', { currency: currencyCode }) : t('savingsV10.planEmptyHint')}</p>
      <p className="pp-sr">{t('savingsV10.pastSummary', { done, past: past.length })}</p>
      <div key={first} className={`sv-plan__fade${ready ? ' is-ready' : ''}`}>
        <ul ref={listRef} role="list" className={`sv-tiles sv-tiles--all${ready ? ' is-ready' : ''}`} style={{ '--cols': 4 } as CSSProperties}>
          {cells.map((c, i) => (
            <MonthTile
              key={c.ym}
              cell={c}
              scope="all"
              locale={locale}
              format={format}
              onOpen={onOpen}
              index={i}
              tabIndex={i === focusIdx ? 0 : -1}
              buttonRef={(el) => { refs.current[i] = el; }}
              onKeyDown={onKey(i)}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
