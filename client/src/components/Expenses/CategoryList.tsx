import { useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { CheckCircleOutlined, ClockCircleOutlined, DownOutlined, ExclamationCircleOutlined, InfoCircleOutlined, RightOutlined, UpOutlined, UnorderedListOutlined, WalletOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { brandSlug } from '../../brand/brand';
import { useFlipList } from '../../hooks/useFlipList';
import type { ExpenseGroup } from '../../types';
import { coveredState } from '../../utils/expensesView';
import { groupDisplayName, groupExpenses, type ItemStatus, type StatusCtx } from '../../utils/expenseGroups';
import type { MonthRow, MonthSummary, RegionFilter } from '../../utils/expensesView';
import { Chip, EmptyState, SegmentedTabs, SlimBar, type SegmentedOption, type Tone } from '../ui';
import GroupRow from './GroupRow';
import CoveredTick from './CoveredTick';

export interface CategoryListProps {
  /** Rows to show: already filtered by region (any order; groups and rows are sorted here, worst first). */
  rows: MonthRow[];
  /** Number of rows of the month before the region filter. */
  totalRows: number;
  region: RegionFilter;
  regionOptions: SegmentedOption[];
  showRegionTabs: boolean;
  onRegionChange: (r: RegionFilter) => void;
  /** Name and totals of the selected region (only used when `region !== 'all'`). */
  regionName: string;
  regionSummary: MonthSummary;
  /** Any actual entered in the month (all regions). */
  monthHasActuals: boolean;
  monthIsFuture: boolean;
  monthLabel: string;
  format: (n: number) => string;
  onEdit: (name: string) => void;
  onAdd: () => void;
  /** Tick or untick "Paid as planned" for one expense of the month. */
  onToggleCovered?: (name: string, covered: boolean) => void;
  /** Same for every expense of a group (rows are the group's rows of the month). */
  onToggleGroupCovered?: (rows: MonthRow[], covered: boolean) => void;
  groups: ExpenseGroup[];
  /** Expense name -> group id (names without an entry are ungrouped and listed under Other). */
  nameToGroup: Record<string, string>;
  statusCtx: StatusCtx;
  /** Expenses without a group; the Organise banner shows when > 0. */
  organiseCount?: number;
  onOrganise?: () => void;
  /** Group opened on first render (deep link from the dashboard). */
  initialOpenId?: string;
}

const OPEN_KEY = `${brandSlug()}.expenses.groupsOpen`;
/** Open/closed state of the groups, kept for the browser session only. */
function readOpenState(): Record<string, boolean> {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(OPEN_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, boolean>) : {};
  } catch { return {}; }
}
function writeOpenState(v: Record<string, boolean>): void {
  try { sessionStorage.setItem(OPEN_KEY, JSON.stringify(v)); } catch { /* storage unavailable: state lasts until reload */ }
}

const TAG: Record<ItemStatus, { tone: Tone; icon: ReactElement }> = {
  overdue: { tone: 'bad', icon: <ExclamationCircleOutlined /> },
  over: { tone: 'bad', icon: <WarningOutlined /> },
  onTrack: { tone: 'ok', icon: <CheckCircleOutlined /> },
  notEntered: { tone: 'neutral', icon: <ClockCircleOutlined /> },
};

/** One panel: collapsible group headers (worst first) with thin category rows beneath. The bars are the planned-vs-actual view. */
export default function CategoryList({
  rows, totalRows, region, regionOptions, showRegionTabs, onRegionChange, regionName, regionSummary,
  monthHasActuals, monthIsFuture, monthLabel, format, onEdit, onAdd, onToggleCovered, onToggleGroupCovered,
  groups, nameToGroup, statusCtx, organiseCount = 0, onOrganise, initialOpenId,
}: CategoryListProps) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  const [toggled, setToggled] = useState<Record<string, boolean>>(readOpenState);
  const setToggledSaved = (next: Record<string, boolean>) => { setToggled(next); writeOpenState(next); };
  const [attentionOn, setAttentionOn] = useState(false);

  const grouped = useMemo(() => groupExpenses(rows, nameToGroup, groups, statusCtx), [rows, nameToGroup, groups, statusCtx]);
  const attentionCount = grouped.reduce((n, g) => n + g.status.attention, 0);
  const filterOn = attentionOn && attentionCount > 0;
  const shown = filterOn ? grouped.filter((g) => g.status.attention > 0) : grouped;
  useFlipList(listRef, shown.map((g) => g.group.id).join('|'));

  const isOpen = (id: string, attention: number): boolean =>
    toggled[id] ?? (attention > 0 || grouped.length === 1 || id === initialOpenId);

  const allOpen = grouped.length > 0 && grouped.every((g) => isOpen(g.group.id, g.status.attention));
  const toggleAll = () => setToggledSaved(Object.fromEntries(grouped.map((g) => [g.group.id, !allOpen])));

  const statusText = (r: MonthRow, status: ItemStatus): string => {
    const actual = r.actual ?? 0;
    if (status === 'overdue') return t('expensesPage.statusOverdue');
    if (status === 'over') return t('expensesPage.overBy', { amount: format(actual - r.planned) });
    if (status === 'onTrack') return actual < r.planned ? t('expensesPage.underBy', { amount: format(r.planned - actual) }) : t('expensesPage.onTrack');
    return monthIsFuture ? t('expensesPage.statusPlanned') : t('expensesPage.notEntered');
  };

  return (
    <section className="pp-exp-list pp-exp-surface pp-spot" data-testid="expenses-list" aria-labelledby="pp-exp-list-title">
      <div className="pp-exp-list__head">
        <h2 id="pp-exp-list-title" className="pp-exp-list__title">
          {t('expensesPage.categories')} <small>{rows.length}</small>
        </h2>
        <div className="pp-exp-list__tools">
          {attentionCount > 0 && (
            <button
              type="button"
              className={`pp-chip pp-tone-bad pp-chip--click pp-exp-list__attention${filterOn ? ' pp-chip--selected' : ''}`}
              data-testid="attention-filter"
              aria-pressed={filterOn}
              onClick={() => setAttentionOn((v) => !v)}
            >
              <span aria-hidden="true" style={{ display: 'inline-flex' }}><WarningOutlined /></span>
              {t('expensesPage.attentionFilter', { count: attentionCount })}
            </button>
          )}
          {grouped.length > 1 && (
            <button
              type="button"
              className="pp-exp-list__toggleall"
              data-testid="groups-toggle-all"
              aria-pressed={allOpen}
              onClick={toggleAll}
            >
              {allOpen ? <UpOutlined aria-hidden="true" /> : <DownOutlined aria-hidden="true" />}
              {allOpen ? t('expensesPage.collapseAll') : t('expensesPage.expandAll')}
            </button>
          )}
          {showRegionTabs && (
            <div className="pp-exp-list__regions" data-testid="expenses-region-tabs">
              <SegmentedTabs size="sm" block={false} options={regionOptions} value={region} onChange={(v) => onRegionChange(v as RegionFilter)} ariaLabel={t('expensesPage.categories')} />
            </div>
          )}
        </div>
      </div>

      {region !== 'all' && totalRows > 0 && (
        <p className="pp-exp-list__regiontotal" data-testid="expenses-region-total">
          {t('expensesPage.regionTotal', {
            region: regionName,
            planned: format(regionSummary.planned),
            actual: regionSummary.hasActuals ? format(regionSummary.actual) : '–',
          })}
        </p>
      )}

      {totalRows === 0 ? (
        <EmptyState icon={<WalletOutlined />} title={t('expensesPage.emptyTitle')} description={t('expensesPage.emptyDesc')} actionLabel={t('expensesPage.addExpense')} onAction={onAdd} />
      ) : (
        <>
          {organiseCount > 0 && onOrganise && (
            <div className="pp-exp-list__organise" data-testid="organise-banner">
              <UnorderedListOutlined aria-hidden="true" />
              <span>{t('expensesPage.organiseBanner', { count: organiseCount })}</span>
              <button type="button" className="pp-exp-list__organisebtn" data-testid="organise-open" onClick={onOrganise}>{t('expensesPage.organise')}</button>
            </div>
          )}
          {!monthHasActuals && (
            <p className="pp-exp-list__hint" data-testid="expenses-list-hint">
              <InfoCircleOutlined aria-hidden="true" />
              {monthIsFuture ? t('expensesPage.plannedOnlyHint') : t('expensesPage.noActualsHint', { month: monthLabel })}
            </p>
          )}
          {rows.length === 0 ? (
            <p className="pp-exp-list__empty">{t('expensesPage.regionEmpty')}</p>
          ) : (
            <>
              <div className="pp-exp-list__cols" aria-hidden="true">
                <span>{t('expensesPage.colCategory')}</span><span /><span>{t('expensesPage.colPlan')}</span><span>{t('expensesPage.colActual')}</span><span>{t('expensesPage.colStatus')}</span>
              </div>
              <ul className="pp-exp-groups" ref={listRef} role="list">
                {shown.map((g, gi) => {
                  const visible = filterOn ? g.rows.filter((r) => g.statuses[r.name] === 'overdue' || g.statuses[r.name] === 'over') : g.rows;
                  return (
                    <GroupRow key={g.group.id} data={g} open={isOpen(g.group.id, g.status.attention)} index={gi} monthIsFuture={monthIsFuture} format={format}
                      onToggle={() => setToggledSaved({ ...toggled, [g.group.id]: !isOpen(g.group.id, g.status.attention) })}
                      tick={onToggleGroupCovered && (
                        <CoveredTick state={coveredState(g.rows)} testId={`group-covered-${g.group.id}`} label={t('expensesPage.coveredGroupAria', { name: groupDisplayName(g.group, t) })}
                          onChange={(c) => onToggleGroupCovered(g.rows, c)} />
                      )}>
                      <ul className="pp-exp-list__rows" role="list">
                        {visible.map((r, i) => {
                          const status = g.statuses[r.name];
                          const tag = TAG[status];
                          const text = statusText(r, status);
                          const barLabel = `${r.name}: ${r.actual === null ? t('expensesPage.notEntered') : format(r.actual)} / ${format(r.planned)}`;
                          return (
                            <li key={r.name} className="pp-exp-list__item" style={{ '--i': Math.min(i, 8) } as CSSProperties}>
                              <button
                                type="button"
                                className={`pp-exp-row pp-tone-${tag.tone}`}
                                data-testid={`expense-card-${r.name}`}
                                data-status={status}
                                aria-label={t('expensesPage.rowAria', { name: r.name, actual: r.actual === null ? t('expensesPage.notEntered') : format(r.actual), planned: format(r.planned), status: text })}
                                onClick={() => onEdit(r.name)}
                              >
                                <span className="pp-exp-row__tile" aria-hidden="true">{Array.from(r.name)[0] ?? ''}</span>
                                <span className="pp-exp-row__name">{r.name}</span>
                                <span className="pp-exp-row__bar"><SlimBar planned={r.planned} actual={r.actual} label={barLabel} height={6} /></span>
                                <span className="pp-exp-row__amt">
                                  <b className="pp-exp-row__actual">{r.actual === null ? '–' : format(r.actual)}</b>
                                  <span className="pp-exp-row__plan">{t('expensesPage.ofPlanned', { amount: format(r.planned) })}</span>
                                </span>
                                <span className="pp-exp-row__tag"><Chip size="sm" tone={tag.tone} icon={tag.icon}>{text}</Chip></span>
                                <RightOutlined className="pp-exp-row__chev" aria-hidden="true" />
                              </button>
                              {onToggleCovered && (
                                <CoveredTick state={r.covered ? 'all' : 'none'} testId={`expense-covered-${r.name}`} label={t('expensesPage.coveredRowAria', { name: r.name })}
                                  onChange={(c) => onToggleCovered(r.name, c)} />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </GroupRow>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
