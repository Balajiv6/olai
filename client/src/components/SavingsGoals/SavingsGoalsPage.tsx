import { useState, type CSSProperties } from 'react';
import { App } from 'antd';
import { AuditOutlined, CalendarOutlined, FilePdfOutlined, PlusOutlined, CheckOutlined, TrophyOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import { convertAmount, formatCurrency, toBaseAmount } from '../../utils/currency';
import { useMask } from '../../context/PrivacyContext';
import { downloadMultiTablePdf } from '../../utils/pdfExport';
import { buildGanttRows } from '../../utils/visuals';
import {
  applyQuickSave, compactAmount, goalMonthRows, monthSavings, monthStatus, monthlySavingsCapacity, planStatus, relationOf, savingsHeroModel,
} from '../../utils/savingsPlan';
import type { SavingsGoal } from '../../types';
import Vessel from '../visuals/Vessel';
import { useAddFromQuery } from '../../hooks/useAddFromQuery';
import { useResponsive } from '../../hooks/useResponsive';
import { useScrolledPast } from '../../hooks/useScrolledPast';
import { useMagnetic } from '../../hooks/useMagnetic';
import { useRef } from 'react';
import { Chip, EmptyState, ErrorState, FlipList, GlassHeader, ItemCard, SegmentedTabs } from '../ui';
import { activeGoals, applyReviews, groupByHorizon, horizonOf, isReviewSeason, measuredValueFor, reviewCandidates, type AnyGoal } from '../../utils/goals';
import { applyAllocations, canSaveFor, monthAllocation, gridMonths } from '../../utils/allocation';
import { addMonthsYm } from '../../utils/savingsPlan';
import GoalTimeline from '../Goals/GoalTimeline';
import YearReviewSheet from '../Goals/YearReviewSheet';
import MonthAllocationCard from './MonthAllocationCard';
import AllocateSheet from './AllocateSheet';
import AllocationGrid from './AllocationGrid';
import type { GoalOutcome } from '../../types';
import '../Goals/goals.css';
import GoalSheet, { MonthEditModal, OutlookChip, type GoalFormValues } from './GoalSheet';
import SavingsHero from './SavingsHero';
import MonthPlanGrid from './MonthPlanGrid';
import MonthSheet from './MonthSheet';
import QuickSaveSheet from './QuickSaveSheet';
import TimelineDisclosure from './TimelineDisclosure';
import { STATUS_TONE, statusIcon, statusWords } from './MonthTile';
import './savings.css';
import { APP_NAME, displayAppName } from '../../utils/appBrand';

const ymOf = (iso: string) => dayjs(iso).format('YYYY-MM');

function SavingsSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="sv-page" aria-busy="true" data-testid="savings-loading">
      <div role="status" aria-label={t('ui.loading')} className="sv-skel">
        <div className="sv-skel__head"><div className="pp-skeleton__card" style={{ height: 32, width: 200 }} /><div className="pp-skeleton__card" style={{ height: 36, width: 150 }} /></div>
        <div className="pp-skeleton__card" style={{ height: 200 }} />
        <div className="sv-skel__tiles">{Array.from({ length: 16 }, (_, i) => <div key={i} className="pp-skeleton__card" style={{ height: 92 }} />)}</div>
        <div className="sv-skel__cards">{Array.from({ length: 2 }, (_, i) => <div key={i} className="pp-skeleton__card" style={{ height: 220 }} />)}</div>
      </div>
    </div>
  );
}

export default function SavingsGoalsPage() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { message } = App.useApp();
  const { data, updateData, loading, error, fetchData } = useAppData();
  const { isDesktop } = useResponsive();
  const scrolled = useScrolledPast(24);
  const addRef = useRef<HTMLButtonElement>(null);
  useMagnetic(addRef);
  const [sheet, setSheet] = useState<{ id: string | null; tab?: 'plan' } | null>(null);
  const [monthYm, setMonthYm] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [monthEdit, setMonthEdit] = useState<{ goalId: string; ym: string } | null>(null);
  const [view, setView] = useState<'list' | 'timeline'>('list');
  const [allocOpen, setAllocOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  useAddFromQuery(() => setSheet({ id: null }));
  const { mask } = useMask();

  if (!data) {
    if (loading) return <SavingsSkeleton />;
    if (error) return <div className="sv-page"><ErrorState message={t('savingsV10.loadError')} onRetry={() => { void fetchData(); }} /></div>;
    return <div className="sv-page"><EmptyState icon={<TrophyOutlined />} title={t('savings.noData')} /></div>;
  }

  const today = new Date();
  const locale = data.settings?.locale || i18n.language;
  const allGoals = data.savingsGoals || [];
  /** Dropped goals only live on in the year-end history; every list, grid and total here ignores them. */
  const savingsGoals = activeGoals(allGoals);
  const droppedGoals = allGoals.filter((g) => g.droppedAt);
  /** Writes the live goals back together with the dropped ones, so dropping never loses data. */
  const writeGoals = (live: SavingsGoal[]) => updateData({ savingsGoals: [...live, ...droppedGoals] });
  const settings = data.settings || { displayCurrency: '', baseCurrencyCode: '', secondaryCurrencyCode: '', eurToInrRate: 1, appName: APP_NAME };
  const baseCurrencyCode = settings.baseCurrencyCode || '';
  const secondaryCurrencyCode = settings.secondaryCurrencyCode || '';
  const curr = settings.displayCurrency || baseCurrencyCode;
  const rate = settings.eurToInrRate;
  const fc = (amount: number, src: string = baseCurrencyCode) =>
    mask(formatCurrency(amount, curr, rate, src, curr, baseCurrencyCode, secondaryCurrencyCode));
  /** PDF exports carry the real values, never the privacy mask. */
  const fcRaw = (amount: number, src: string = baseCurrencyCode) => formatCurrency(amount, curr, rate, src, curr, baseCurrencyCode, secondaryCurrencyCode);
  /** Amount in the display currency from a goal's own currency (guards a bad rate). */
  const toDisp = (amount: number, from: string) => {
    const base = toBaseAmount(amount, from, rate, baseCurrencyCode, secondaryCurrencyCode);
    return curr === baseCurrencyCode || !(rate > 0) ? base : convertAmount(base, baseCurrencyCode, curr, rate, baseCurrencyCode, secondaryCurrencyCode);
  };
  /** Display-currency amount, already converted, so no further conversion is applied. */
  const fd = (amount: number) => fc(amount, curr);

  const sorted = [...savingsGoals].sort((a, b) => a.priority - b.priority);
  const capacity = monthlySavingsCapacity(data, rate);
  const ganttRows = buildGanttRows(savingsGoals);
  const sheetGoal = sheet?.id ? savingsGoals.find((g) => g.id === sheet.id) ?? null : null;
  const hero = savingsHeroModel(savingsGoals, today, toDisp);
  const leftForSavings = toDisp(monthSavings(data, rate, dayjs(today)).leftForSavings, baseCurrencyCode);
  const allDone = savingsGoals.length > 0 && savingsGoals.every((g) => g.isAchieved);
  const hasOpen = savingsGoals.some((g) => !g.isAchieved);
  const curYm = dayjs(today).format('YYYY-MM');
  const { fromBase, toBase: toBaseCur } = { fromBase: (n: number, c: string) => (!c || c === baseCurrencyCode || !(rate > 0) ? n : convertAmount(n, baseCurrencyCode, c, rate, baseCurrencyCode, secondaryCurrencyCode)), toBase: (n: number, c: string) => toBaseAmount(n, c || baseCurrencyCode, rate, baseCurrencyCode, secondaryCurrencyCode) };
  const suggestedSave = capacity;
  const allocation = monthAllocation(savingsGoals, curYm, canSaveFor(data.canSave, curYm, suggestedSave), toBaseCur);
  const fb = (n: number) => fc(n, baseCurrencyCode);
  const ctxFor = (g: AnyGoal) => ({ todos: data.todos || [], measured: measuredValueFor(g, data.fitnessEntries) });
  const horizonGroups = groupByHorizon(sorted, today);
  const pendingReview = reviewCandidates(allGoals, today).length;
  const saveAllocation = (amounts: Record<string, number>, typed: Record<string, number>) => {
    void updateData({ savingsGoals: [...applyAllocations(savingsGoals, curYm, amounts), ...droppedGoals], canSave: typed });
    setAllocOpen(false);
    message.success(t('savingsV10.savedToast'));
  };
  const applyYearReview = (decisions: Record<string, GoalOutcome>) => {
    void updateData({ savingsGoals: applyReviews(allGoals, decisions, today) });
    setReviewOpen(false);
  };
  const stuck = !isDesktop && scrolled;
  const expanded = isDesktop && !scrolled ? ' is-expanded' : '';

  // --- Goal CRUD (unchanged rules) ---
  const handleSave = async (values: GoalFormValues, editingGoal: SavingsGoal | null) => {
    let updatedGoals: SavingsGoal[];
    if (editingGoal) {
      updatedGoals = savingsGoals.map((g) =>
        g.id === editingGoal.id
          ? { ...g, ...values, remainingAmount: values.targetAmount - (values.amountSavedSoFar || g.amountSavedSoFar) } as SavingsGoal
          : g,
      );
    } else {
      const newGoal: SavingsGoal = {
        id: Math.random().toString(36).substring(2, 10),
        title: values.title,
        targetAmount: values.targetAmount,
        priority: values.priority || 0,
        isAchieved: false,
        remainingAmount: values.targetAmount,
        amountSavedSoFar: 0,
        currency: values.currency || baseCurrencyCode,
        monthlyPlan: [],
        actualPlan: [],
        area: 'finance',
        createdAt: today.toISOString(),
        ...(values.horizon ? { horizon: values.horizon } : {}),
        ...(values.targetDate ? { targetDate: values.targetDate } : {}),
      };
      updatedGoals = [...savingsGoals, newGoal];
    }
    await writeGoals(updatedGoals);
  };
  const handleDelete = (goalId: string) => { void writeGoals(savingsGoals.filter((g) => g.id !== goalId)); };
  const handleGoalChange = (next: SavingsGoal) => { void writeGoals(savingsGoals.map((g) => (g.id === next.id ? next : g))); };

  const handleDownloadPdf = async () => {
    try {
      const appName = displayAppName(settings.appName);
      const monthRows = [...savingsGoals]
        .sort((a, b) => a.priority - b.priority)
        .flatMap((g) => goalMonthRows(g).map((r) => ({ ...r, goalTitle: g.title })));
      await downloadMultiTablePdf({
        title: `${appName} - ${t('savings.title')}`,
        filename: `${appName.replace(/[^a-zA-Z0-9_ ]/g, '').replace(/\s+/g, '_')}_SavingsGoals`,
        tables: [
          {
            title: 'Goals Summary',
            columns: [
              { title: 'Goal', dataIndex: 'title' },
              { title: 'Target', dataIndex: 'target', render: (_v, r) => fcRaw(r.targetAmount, r.currency) },
              { title: 'Saved', dataIndex: 'saved', render: (_v, r) => fcRaw(r.amountSavedSoFar, r.currency) },
              { title: 'Remaining', dataIndex: 'remaining', render: (_v, r) => fcRaw(r.remainingAmount, r.currency) },
              { title: 'Progress', dataIndex: 'progress', render: (_v, r) => `${Math.round((r.amountSavedSoFar / r.targetAmount) * 100)}%` },
              { title: 'Status', dataIndex: 'status', render: (_v, r) => (r.isAchieved ? 'Achieved' : 'In Progress') },
            ],
            data: savingsGoals,
          },
          {
            title: 'Monthly Plan',
            columns: [
              { title: 'Goal', dataIndex: 'goalTitle' },
              { title: 'Month', dataIndex: 'month', render: (v) => dayjs(v).format('MMM YYYY') },
              { title: 'Planned', dataIndex: 'planned', render: (v) => fcRaw(v) },
              { title: 'Actual', dataIndex: 'actual', render: (v) => (v > 0 ? fcRaw(v) : '-') },
              { title: 'Status', dataIndex: 'status', render: (_v, r) => ({ done: 'Done', partial: 'Partial', pending: 'Pending' } as const)[monthStatus(r)] },
            ],
            data: monthRows,
          },
        ],
        additionalInfo: [`Monthly Savings Capacity: ${fcRaw(capacity)}`, `Generated on ${dayjs().format('DD MMM YYYY')}`],
      });
      message.success(t('common.done'));
    } catch (err) {
      console.error(err);
      message.error(t('common.somethingWentWrong'));
    }
  };

  const monthEditGoal = monthEdit ? savingsGoals.find((g) => g.id === monthEdit.goalId) ?? null : null;
  const monthLong = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(today);
  const monthShort = new Intl.DateTimeFormat(locale, { month: 'short' }).format(today);

  const commitGoals = (next: SavingsGoal[]) => { void writeGoals(next); };
  const quickSave = (entries: { goalId: string; amount: number }[]) => {
    commitGoals(applyQuickSave(savingsGoals, curYm, entries));
    setQuickOpen(false);
    message.success(t('savingsV10.savedToast'));
  };

  const goalLine = (g: SavingsGoal) => {
    const rows = goalMonthRows(g);
    const cur = rows.find((r) => ymOf(r.month) === curYm);
    if (g.isAchieved) {
      return <Chip size="sm" tone="ok" icon={statusIcon('completed')}>{t('savingsV10.stCompleted')}</Chip>;
    }
    if (cur) {
      const st = planStatus(cur.planned, cur.actual, 'current');
      return (
        <>
          <span className="sv-goal-line__txt">{t('savingsV10.thisMonthLine', { saved: fc(cur.actual, g.currency), planned: fc(cur.planned, g.currency) })}</span>
          <Chip size="sm" tone={STATUS_TONE[st.kind]} icon={statusIcon(st.kind)}>{statusWords(t, st, (n) => fc(n, g.currency))}</Chip>
        </>
      );
    }
    if (rows.some((r) => relationOf(ymOf(r.month), today) === 'future')) {
      return <Chip size="sm" tone="neutral" icon={statusIcon('planned')}>{t('savingsV10.stPlanned')}</Chip>;
    }
    return null;
  };

  const goalList = (list: SavingsGoal[], testId: string) => (
    <FlipList className="sv-goals sv-in" style={{ '--i': 3 } as CSSProperties} data-testid={testId} orderKey={list.map((g) => g.id).join('|')}>
      {list.map((g) => {
        const line = goalLine(g);
        return (
          <ItemCard
            key={g.id}
            flipId={g.id}
            testId={`goal-card-${g.id}`}
            title={(
              <span className="sv-goal-chips">
                <Chip size="sm">P{g.priority}</Chip>
                <OutlookChip goal={g} fc={fc} />
                {horizonOf(g, today) === 'long-term' && <Chip size="sm" tone="info">{t('goals.longTerm')}</Chip>}
              </span>
            )}
            onClick={() => setSheet({ id: g.id })}
            visual={(
              <div className="sv-goal-vessel">
                <Vessel name={g.title} saved={g.amountSavedSoFar} target={g.targetAmount} skin={theme.config.skin} format={(n) => fc(n, g.currency)} />
                {line && <div className="sv-goal-line" data-testid={`goal-month-line-${g.id}`}>{line}</div>}
              </div>
            )}
          />
        );
      })}
    </FlipList>
  );

  const headerActions = (
    <>
      {sorted.length > 0 && (
        <button type="button" className="sv-hdrbtn pp-expbtn" aria-label={t('savings.exportPdf')} title={t('savings.exportPdf')} data-testid="savings-pdf" onClick={handleDownloadPdf}>
          <FilePdfOutlined />
          <span className="pp-expbtn__label">{t('savingsV10.pdfShort')}</span>
        </button>
      )}
      <button type="button" className={`sv-hdrbtn pp-expbtn${expanded}`} aria-label={t('savings.addGoal')} title={t('savings.addGoal')} data-testid="add-goal" onClick={() => setSheet({ id: null })}>
        <PlusOutlined />
        <span className="pp-expbtn__label">{t('savings.addGoal')}</span>
      </button>
      {sorted.length > 0 && hasOpen && (
        <button ref={addRef} type="button" className={`sv-addbtn pp-expbtn${expanded}`} aria-label={t('savingsV10.logSaving')} title={t('savingsV10.logSaving')} aria-haspopup="dialog" aria-expanded={quickOpen} data-testid="log-saving" onClick={() => setQuickOpen(true)}>
          <CheckOutlined />
          <span className="pp-expbtn__label">{t('savingsV10.logSaving')}</span>
        </button>
      )}
    </>
  );

  return (
    <div className="sv-page" data-testid="savings-page">
      <GlassHeader
        testId="savings-header"
        className="sv-in"
        style={{ '--i': 0 } as CSSProperties}
        stuck={stuck}
        title={t('savings.title')}
        pill={(
          <span className="sv-pill" data-testid="savings-pill">
            {!stuck && <CalendarOutlined aria-hidden="true" />}
            <span>{stuck ? monthShort : monthLong}</span>
          </span>
        )}
        actions={headerActions}
      />

      {sorted.length === 0 ? (
        <EmptyState icon={<TrophyOutlined />} title={t('savings.emptyTitle')} description={t('savings.emptyDesc')} actionLabel={t('savings.addGoal')} onAction={() => setSheet({ id: null })} />
      ) : (
        <div className="sv-body">
          <div className="sv-rail sv-in" style={{ '--i': 1 } as CSSProperties}>
            <SavingsHero
              model={hero}
              locale={locale}
              format={fd}
              leftForSavings={leftForSavings}
              allDone={allDone}
              onOpenMonth={setMonthYm}
              onPlanFirst={() => setSheet({ id: sorted[0].id, tab: 'plan' })}
            />
            <MonthAllocationCard allocation={allocation} locale={locale} format={fb} onAllocate={() => setAllocOpen(true)} />
          </div>
          <div className="sv-main">
            <div className="sv-in" style={{ '--i': 2 } as CSSProperties}>
              <MonthPlanGrid goals={savingsGoals} today={today} toBase={toDisp} locale={locale} currencyCode={curr} format={fd} onOpen={setMonthYm} />
            </div>

            <div className="gl-view__bar sv-in" style={{ '--i': 3 } as CSSProperties}>
              <SegmentedTabs
                ariaLabel={t('goals.viewSwitch')}
                size="sm"
                block={false}
                value={view}
                onChange={(v) => setView(v as 'list' | 'timeline')}
                options={[{ value: 'list', label: t('goals.list'), testId: 'goals-view-list' }, { value: 'timeline', label: t('goals.timeline'), testId: 'goals-view-timeline' }]}
              />
              <button type="button" className="gl-linkbtn" data-testid="goals-review-finance" onClick={() => setReviewOpen(true)}>
                <AuditOutlined aria-hidden="true" /> {t('goals.reviewButton')}{pendingReview > 0 && isReviewSeason(today) ? ` (${pendingReview})` : ''}
              </button>
            </div>

            {view === 'timeline' ? (
              <GoalTimeline goals={sorted} today={today} ctxFor={ctxFor} locale={locale} onOpen={(id) => setSheet({ id })} />
            ) : (
              <>
                {horizonGroups.longTerm.length > 0 && horizonGroups.thisYear.length > 0 && <h3 className="gl-group__title">{t('goals.thisYear')}</h3>}
                {goalList(horizonGroups.longTerm.length > 0 ? horizonGroups.thisYear : sorted, 'goal-vessels')}
                {horizonGroups.longTerm.length > 0 && (
                  <>
                    <h3 className="gl-group__title">{t('goals.longTerm')}</h3>
                    {goalList(horizonGroups.longTerm, 'goal-vessels-long')}
                  </>
                )}
              </>
            )}

            <AllocationGrid goals={savingsGoals} months={gridMonths(addMonthsYm(curYm, -2), 14)} currentYm={curYm} locale={locale} toBase={toBaseCur} compact={(n) => compactAmount(n, locale)} onOpenMonth={setMonthYm} />

            {view === 'list' && <TimelineDisclosure rows={ganttRows} defaultOpen={isDesktop} />}
          </div>
        </div>
      )}

      {sheet && (sheet.id === null || sheetGoal) && (
        <GoalSheet
          key={sheet.id ?? 'new'}
          goal={sheetGoal}
          fc={fc}
          baseCurrencyCode={baseCurrencyCode}
          secondaryCurrencyCode={secondaryCurrencyCode}
          onClose={() => setSheet(null)}
          onSave={handleSave}
          onDelete={handleDelete}
          onGoalChange={handleGoalChange}
        />
      )}

      {allocOpen && (
        <AllocateSheet
          ym={curYm}
          goals={savingsGoals}
          typed={data.canSave}
          suggested={suggestedSave}
          locale={locale}
          toBase={toBaseCur}
          fromBase={fromBase}
          format={fb}
          formatGoal={(n, c) => fc(n, c)}
          onSave={saveAllocation}
          onClose={() => setAllocOpen(false)}
        />
      )}

      {reviewOpen && <YearReviewSheet goals={allGoals} today={today} onApply={applyYearReview} onClose={() => setReviewOpen(false)} />}

      {monthYm && (
        <MonthSheet
          key={monthYm}
          ym={monthYm}
          goals={savingsGoals}
          today={today}
          locale={locale}
          fc={fc}
          fmtBase={fd}
          toBase={toDisp}
          onClose={() => setMonthYm(null)}
          onCommit={commitGoals}
          onOpenGoal={(id) => setSheet({ id, tab: 'plan' })}
          onEditPlanned={(goalId) => setMonthEdit({ goalId, ym: monthYm })}
        />
      )}

      {quickOpen && (
        <QuickSaveSheet
          goals={savingsGoals}
          ym={curYm}
          today={today}
          fc={fc}
          fmtBase={fd}
          toBase={toDisp}
          onClose={() => setQuickOpen(false)}
          onSave={quickSave}
          onPlanMonth={() => { setQuickOpen(false); setMonthYm(curYm); }}
        />
      )}

      {monthEdit && monthEditGoal && (
        <MonthEditModal
          key={`${monthEdit.goalId}-${monthEdit.ym}`}
          goal={monthEditGoal}
          row={goalMonthRows(monthEditGoal).find((r) => ymOf(r.month) === monthEdit.ym) ?? null}
          defaultMonth={dayjs(`${monthEdit.ym}-01`).startOf('month').toISOString()}
          fc={fc}
          onClose={() => setMonthEdit(null)}
          onChange={handleGoalChange}
        />
      )}
    </div>
  );
}
