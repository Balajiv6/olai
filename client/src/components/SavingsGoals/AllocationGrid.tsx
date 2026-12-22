import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { buildAllocationGrid, type Convert } from '../../utils/allocation';
import type { SavingsGoal } from '../../types';
import { monthLabel } from '../Goals/goalText';

export interface AllocationGridProps {
  goals: SavingsGoal[];
  months: string[];
  currentYm: string;
  locale: string;
  toBase: Convert;
  /** Compact number (planned over saved). */
  compact: (n: number) => string;
  onOpenMonth: (ym: string) => void;
}

/** Month x goal grid: planned over saved in each cell, sticky month and total columns (frames 14-D, 14-D2). */
export default function AllocationGrid({ goals, months, currentYm, locale, toBase, compact, onOpenMonth }: AllocationGridProps) {
  const { t } = useTranslation();
  const grid = buildAllocationGrid(goals, months, toBase);
  if (grid.goals.length === 0) return null;
  const cols = { '--sv-cols': grid.goals.length } as CSSProperties;
  const pair = (planned: number, saved: number) => <><b>{compact(planned)}</b><small>{compact(saved)}</small></>;
  return (
    <section className="sv-grid" data-testid="allocation-grid" aria-label={t('goals.gridTitle')}>
      <h3 className="sv-grid__title">{t('goals.gridTitle')}</h3>
      <div className="sv-grid__scroll">
        <div className="sv-grid__table" role="table" style={cols}>
          <div className="sv-grid__row sv-grid__row--head" role="row">
            <span role="columnheader" className="sv-grid__cell sv-grid__sticky">{t('savings.month')}</span>
            {grid.goals.map((g) => <span role="columnheader" className="sv-grid__cell" key={g.id} title={g.title}><span className="sv-grid__goal">{g.title}</span></span>)}
            <span role="columnheader" className="sv-grid__cell sv-grid__total">{t('goals.total')}</span>
          </div>
          {grid.rows.map((r) => (
            <div key={r.ym} role="row" className={`sv-grid__row${r.ym === currentYm ? ' is-current' : ''}`} data-testid={`grid-row-${r.ym}`}>
              <span role="rowheader" className="sv-grid__cell sv-grid__sticky"><button type="button" className="sv-grid__month" onClick={() => onOpenMonth(r.ym)}>{monthLabel(r.ym, locale)}</button></span>
              {r.cells.map((c) => (
                <span role="cell" key={c.goalId} className={`sv-grid__cell${c.planned > 0 && c.saved >= c.planned ? ' is-done' : ''}`} data-testid={`grid-cell-${r.ym}-${c.goalId}`}>
                  {c.planned > 0 || c.saved > 0 ? pair(c.planned, c.saved) : <span aria-hidden="true">-</span>}
                </span>
              ))}
              <span role="cell" className="sv-grid__cell sv-grid__total">{pair(r.planned, r.saved)}</span>
            </div>
          ))}
          <div role="row" className="sv-grid__row sv-grid__row--foot">
            <span role="rowheader" className="sv-grid__cell sv-grid__sticky">{t('goals.total')}</span>
            {grid.totals.map((tt) => <span role="cell" className="sv-grid__cell" key={tt.goalId}>{pair(tt.planned, tt.saved)}</span>)}
            <span role="cell" className="sv-grid__cell sv-grid__total">{pair(grid.planned, grid.saved)}</span>
          </div>
        </div>
      </div>
      <p className="gl-hint">{t('goals.gridLegend')}</p>
    </section>
  );
}
