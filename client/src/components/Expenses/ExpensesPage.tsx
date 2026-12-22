import { useRef, useState, type CSSProperties } from 'react';
import { useAddFromQuery } from '../../hooks/useAddFromQuery';
import { App, AutoComplete, Button, Dropdown, Empty, Input, InputNumber } from 'antd';
import { DeleteOutlined, FilePdfOutlined, PlusOutlined, RiseOutlined, WalletOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { formatCurrency } from '../../utils/currency';
import { useMask } from '../../context/PrivacyContext';
import { useResponsive } from '../../hooks/useResponsive';
import { useScrolledPast } from '../../hooks/useScrolledPast';
import { useMagnetic } from '../../hooks/useMagnetic';
import { buildBudgetSummaries, calculateBudgetTotals } from '../../utils/budgets';
import { validateIncomeName, validateSalaryAmount, validateExpenseName, validateExpenseAmount } from '../../utils/validation';
import {
  buildMonthRows, buildMonthSeries, buildPlannedMap, filterRows, getExpenseAmount, isoMonthOf, monthIndexOf, monthKeyOf,
  monthWindow, removeExpenseActuals, setCovered, setGroupCovered, shiftMonth, summarize, syncCovered, upsertActual, type RegionFilter,
} from '../../utils/expensesView';
import {
  benefitTypesOf, buildSharesLookup, buildSourceLines, describeShares, impliedShares, sameShares, sharesForMode,
} from '../../utils/expenseFunding';
import { buildNameToGroup, dueDayResolver, insertGroup, resolveDueDay, resolveGroups, suggestGroup, type StatusCtx } from '../../utils/expenseGroups';
import { ErrorState, GlassHeader, ResponsiveModal, SegmentedTabs } from '../ui';
import { exportAllExpensesPdf, exportMonthlyPdf, type PdfContext } from './expensesPdf';
import MonthPill from './MonthPill';
import MonthStrip from './MonthStrip';
import ExpensesHero from './ExpensesHero';
import CategoryList from './CategoryList';
import GroupSelect from './GroupSelect';
import FundingEditor from './FundingEditor';
import OrganiseSheet from './OrganiseSheet';
import { useOrganise } from './useOrganise';
import type { AppData, Benefit, Expense, ExpenseGroup, FundingShare, Income, RegionExpense } from '../../types';
import './expenses.css';
import { displayAppName } from '../../utils/appBrand';

type Source = 'salary' | 'foodCard' | 'both';

interface ExpenseForm {
  name: string;
  r1: number | null;
  r1Source: Source;
  r2: number | null;
  r2Source: Source;
  actual: number | null;
  /** Group id; undefined = none chosen yet. */
  groupId?: string;
  /** "Paid as planned" for the viewed month. */
  covered: boolean;
  /** Benefit shares behind a non-salary source. */
  funding: FundingShare[];
  /** Use the category's default funding (only offered when the category has one). */
  fundInherit: boolean;
}

const emptyForm: ExpenseForm = { name: '', r1: null, r1Source: 'salary', r2: null, r2Source: 'salary', actual: null, covered: false, funding: [], fundInherit: true };

/** The one funding mode of an expense: the first non-salary source of its two regions. */
const effectiveMode = (f: Pick<ExpenseForm, 'r1Source' | 'r2Source'>): Source => (f.r1Source !== 'salary' ? f.r1Source : f.r2Source);

interface IncomeForm { name: string; salary: number; benefits: Benefit[] }
const emptyIncome: IncomeForm = { name: '', salary: 0, benefits: [] };

/** Income = salary + sum of benefits per source (CLAUDE.md). */
const incomeTotal = (list: Income[]) => list.reduce((s, i) => s + i.salary + (i.benefits?.reduce((sb, b) => sb + b.amount, 0) || 0), 0);

/** How many months ahead of today the month navigator may go. */
const MAX_MONTHS_AHEAD = 12;

function ExpensesSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="pp-exp" aria-busy="true" data-testid="expenses-loading">
      <div role="status" aria-label={t('ui.loading')} data-testid="skeleton" className="pp-exp-skel">
        <div className="pp-exp-skel__head"><div className="pp-skeleton__card" style={{ height: 32, width: 180 }} /><div className="pp-skeleton__card" style={{ height: 36, width: 168 }} /></div>
        <div className="pp-exp-skel__strip">{Array.from({ length: 12 }, (_, i) => <div key={i} className="pp-skeleton__card" style={{ height: 36 }} />)}</div>
        <div className="pp-skeleton__card" style={{ height: 200 }} />
        <div className="pp-exp-skel__rows">{Array.from({ length: 4 }, (_, i) => <div key={i} className="pp-skeleton__card" style={{ height: 60 }} />)}</div>
      </div>
    </div>
  );
}

export default function ExpensesPage() {
  const { t } = useTranslation();
  const { data, updateData, loading, error, fetchData } = useAppData();

  if (!data) {
    if (loading) return <ExpensesSkeleton />;
    if (error) return <div className="pp-exp"><ErrorState message={t('expensesPage.loadError')} onRetry={() => { void fetchData(); }} /></div>;
    return <Empty description={t('expensesPage.noData')} />;
  }
  return <ExpensesContent data={data} updateData={updateData} />;
}

function ExpensesContent({ data, updateData }: { data: AppData; updateData: (patch: Partial<AppData>) => void | Promise<void> }) {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const { isDesktop, isTablet } = useResponsive();
  const scrolled = useScrolledPast(24);
  const addRef = useRef<HTMLButtonElement>(null);
  useMagnetic(addRef);

  const today = new Date();
  const [region, setRegion] = useState<RegionFilter>('all');
  const [month, setMonth] = useState<Date>(() => shiftMonth(new Date(), 0));
  const [slide, setSlide] = useState<'fwd' | 'back' | null>(null);

  const [form, setForm] = useState<ExpenseForm>(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [editName, setEditName] = useState<string | null>(null);
  const [errors, setErrors] = useState({ name: '', amount: '' });
  /** True once the user picked a group by hand, so a name change no longer re-suggests one. */
  const [groupTouched, setGroupTouched] = useState(false);
  const [organiseOpen, setOrganiseOpen] = useState(false);
  const organise = useOrganise();

  const [incForm, setIncForm] = useState<IncomeForm>(emptyIncome);
  const [incOpen, setIncOpen] = useState(false);
  const [incIndex, setIncIndex] = useState<number | null>(null);
  const [incErrors, setIncErrors] = useState({ name: '', salary: '' });

  const expenses: Expense[] = data.expenses || [];
  const region2Expenses: RegionExpense[] = data.indiaExpenses || [];
  const actualExpenses = data.actualExpenses || [];
  const income = data.income || [];
  const settings = data.settings;
  const baseCode = settings?.baseCurrencyCode || '';
  const secondaryCode = settings?.secondaryCurrencyCode || '';
  const curr = settings?.displayCurrency || baseCode;
  const rate = settings?.eurToInrRate ?? 1;
  const locale = settings?.locale || i18n.language;
  const { mask } = useMask();
  const fc = (amount: number, src: string = baseCode) => mask(formatCurrency(amount, curr, rate, src, curr, baseCode, secondaryCode));
  const fcSecondary = (amount: number) => mask(formatCurrency(amount, curr, rate, secondaryCode, curr));

  const regions = settings?.regions || [];
  const region1Name = regions[0]?.name || t('expensesPage.region1Fallback');
  const region2Name = regions[1]?.name || t('expensesPage.region2Fallback');
  const benefitTypes: string[] = settings?.configDropdowns?.benefitTypes || [];
  const incomeBenefits = benefitTypesOf(income);

  // Months: actual expenses use "MMMM YYYY", plan months compare as "YYYY-MM". Never mixed.
  const monthKey = monthKeyOf(month);
  const monthIso = isoMonthOf(month);
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);
  const isFutureMonth = monthIndexOf(month) > monthIndexOf(today);
  const totalIncome = incomeTotal(income);

  // One source for hero, strip and list: buildMonthRows over ALL regions, then summarize.
  const budgetSummaries = buildBudgetSummaries(data.budgetLimits || [], actualExpenses, monthKey);
  const budgetTotals = calculateBudgetTotals(budgetSummaries);
  const allRows = buildMonthRows(expenses, region2Expenses, actualExpenses, monthKey, rate);
  const summary = summarize(allRows);
  const regionRows = filterRows(allRows, region);
  const regionSummary = summarize(regionRows);
  const groups = resolveGroups(settings);
  const nameToGroup = buildNameToGroup(expenses, region2Expenses, groups);
  const statusCtx: StatusCtx = { today, monthDate: month, dueDay: dueDayResolver(groups, resolveDueDay(settings)) };
  const groupFunding = Object.fromEntries(groups.map((g) => [g.id, g.funding]));
  const sharesFor = buildSharesLookup(expenses, region2Expenses, nameToGroup, groupFunding, incomeBenefits);
  const sourceLines = buildSourceLines(income, allRows, summary.hasActuals, sharesFor);
  const showRegionTabs = regions.length >= 2 || allRows.some((r) => r.inRegion2);
  const points = buildMonthSeries(expenses, region2Expenses, actualExpenses, monthWindow(today, month, 12, MAX_MONTHS_AHEAD), rate, today);

  const selectMonth = (next: Date) => {
    const delta = monthIndexOf(next) - monthIndexOf(month);
    if (delta === 0) return;
    setSlide(delta > 0 ? 'fwd' : 'back');
    setMonth(shiftMonth(next, 0));
  };

  // ---------------------------------------------------------------- expense form
  const openAdd = () => {
    setForm(emptyForm);
    setGroupTouched(false);
    setEditName(null);
    setErrors({ name: '', amount: '' });
    setFormOpen(true);
  };

  useAddFromQuery(openAdd);

  const openEdit = (name: string) => {
    const e1 = expenses.find((e) => e.name === name);
    const e2 = region2Expenses.find((e) => e.name === name);
    const act = actualExpenses.find((a) => a.name === name && a.month === monthKey);
    const own = [e1, e2].find((e) => e && e.funding !== undefined) ?? [e1, e2].find((e) => e && e.source !== 'salary');
    setForm({
      name,
      r1: e1 ? getExpenseAmount(e1) : null,
      r1Source: e1?.source || 'salary',
      r2: e2 ? e2.amount : null,
      r2Source: e2?.source || 'salary',
      actual: act?.actual ?? null,
      groupId: e1?.groupId ?? e2?.groupId,
      covered: act?.coveredAsPlanned === true,
      funding: own?.funding ?? impliedShares(own?.source, incomeBenefits),
      fundInherit: own === undefined,
    });
    setGroupTouched(true);
    setEditName(name);
    setErrors({ name: '', amount: '' });
    setFormOpen(true);
  };

  const saveExpense = () => {
    const nameV = validateExpenseName(form.name, [...expenses.map((e) => e.name), ...region2Expenses.map((e) => e.name)], editName);
    let amountError = '';
    if (form.r1 === null && form.r2 === null) amountError = t('expensesPage.needAmount');
    else {
      const v1 = form.r1 !== null ? validateExpenseAmount(form.r1) : { isValid: true as const, error: undefined };
      const v2 = form.r2 !== null ? validateExpenseAmount(form.r2) : { isValid: true as const, error: undefined };
      amountError = v1.error || v2.error || '';
    }
    setErrors({ name: nameV.error || '', amount: amountError });
    if (!nameV.isValid || amountError) return;

    const name = form.name.trim();
    const idx1 = editName === null ? -1 : expenses.findIndex((e) => e.name === editName);
    const idx2 = editName === null ? -1 : region2Expenses.findIndex((e) => e.name === editName);

    // Group: the chosen one, else (new expense) the keyword suggestion, else keep what the item already had.
    const gid = form.groupId ?? (editName === null ? suggestGroup(name, groups) : undefined);
    // Funding: the category default (salary + tick), else the chosen benefit shares; only stored when they say more than the source does.
    const finalGid = gid ?? (idx1 >= 0 ? expenses[idx1].groupId : idx2 >= 0 ? region2Expenses[idx2].groupId : undefined);
    const hasDefault = (groups.find((g) => g.id === finalGid)?.funding?.length ?? 0) > 0;
    const inherit = form.fundInherit && hasDefault;
    const mode = inherit ? 'salary' : effectiveMode(form);
    const r1Source: Source = inherit ? 'salary' : form.r1Source;
    const r2Source: Source = inherit ? 'salary' : form.r2Source;
    let funding: FundingShare[] | undefined;
    if (inherit) funding = undefined;
    else if (mode === 'salary') funding = hasDefault ? [] : undefined;
    else funding = form.funding.length === 0 || sameShares(form.funding, impliedShares(mode, incomeBenefits)) ? undefined : form.funding;
    const fundingProp = funding ? { funding } : {};
    let nextExpenses = [...expenses];
    if (form.r1 !== null) {
      const keep = gid ?? (idx1 >= 0 ? expenses[idx1].groupId : undefined);
      const item: Expense = { name, amounts: { ...(idx1 >= 0 ? expenses[idx1].amounts : {}), default: form.r1 }, source: r1Source, ...fundingProp, ...(keep ? { groupId: keep } : {}) };
      if (idx1 >= 0) nextExpenses[idx1] = item; else nextExpenses.push(item);
    } else if (idx1 >= 0) nextExpenses = nextExpenses.filter((_, i) => i !== idx1);

    let nextRegion2 = [...region2Expenses];
    if (form.r2 !== null) {
      const keep2 = gid ?? (idx2 >= 0 ? region2Expenses[idx2].groupId : undefined);
      const item: RegionExpense = { name, amount: form.r2, source: r2Source, ...fundingProp, ...(keep2 ? { groupId: keep2 } : {}) };
      if (idx2 >= 0) nextRegion2[idx2] = item; else nextRegion2.push(item);
    } else if (idx2 >= 0) nextRegion2 = nextRegion2.filter((_, i) => i !== idx2);

    let nextActuals = editName !== null && editName !== name
      ? actualExpenses.map((a) => (a.name === editName ? { ...a, name } : a))
      : actualExpenses;
    const hasEntry = nextActuals.some((a) => a.name === name && a.month === monthKey);
    const plannedMap = buildPlannedMap(nextExpenses, nextRegion2, rate);
    if (form.covered) nextActuals = setCovered(nextActuals, name, monthKey, true, plannedMap[name] || 0);
    else if (form.actual !== null || hasEntry) nextActuals = upsertActual(nextActuals, name, monthKey, form.actual, plannedMap[name] || 0);
    nextActuals = syncCovered(nextActuals, plannedMap);

    void updateData({ expenses: nextExpenses, indiaExpenses: nextRegion2, actualExpenses: nextActuals });
    setFormOpen(false);
  };

  /** Persists a group made in the expense modal (inserted before Other; the first edit also stores the defaults). */
  const createGroup = (group: ExpenseGroup) => {
    if (settings) void updateData({ settings: { ...settings, expenseGroups: insertGroup(groups, group) } });
  };

  const toggleCovered = (name: string, covered: boolean) => {
    const planned = allRows.find((r) => r.name === name)?.planned ?? 0;
    void updateData({ actualExpenses: setCovered(actualExpenses, name, monthKey, covered, planned) });
  };
  const toggleGroupCovered = (rows: typeof allRows, covered: boolean) => {
    void updateData({ actualExpenses: setGroupCovered(actualExpenses, rows, monthKey, covered) });
  };

  const deleteExpense = () => {
    if (editName === null) return;
    modal.confirm({
      title: t('expensesPage.deleteTitle'),
      content: t('expensesPage.deleteBody'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => {
        void updateData({
          expenses: expenses.filter((e) => e.name !== editName),
          indiaExpenses: region2Expenses.filter((e) => e.name !== editName),
          actualExpenses: removeExpenseActuals(actualExpenses, editName),
        });
        message.success(t('expensesPage.deleted'));
        setFormOpen(false);
      },
    });
  };

  // ---------------------------------------------------------------- income form
  const saveIncomeList = (list: Income[]) => { void updateData({ income: list, totalIncome: incomeTotal(list) }); };

  const openAddIncome = () => {
    setIncForm(emptyIncome);
    setIncIndex(null);
    setIncErrors({ name: '', salary: '' });
    setIncOpen(true);
  };

  const openEditIncome = (index: number) => {
    const item = income[index];
    setIncForm({ name: item.name, salary: item.salary, benefits: (item.benefits || []).map((b) => ({ ...b })) });
    setIncIndex(index);
    setIncErrors({ name: '', salary: '' });
    setIncOpen(true);
  };

  const saveIncome = () => {
    const unchangedName = incIndex !== null && income[incIndex].name === incForm.name;
    const nameV = unchangedName ? { isValid: true as const, error: undefined } : validateIncomeName(incForm.name);
    const salaryV = validateSalaryAmount(incForm.salary);
    setIncErrors({ name: nameV.error || '', salary: salaryV.error || '' });
    if (!nameV.isValid || !salaryV.isValid) return;
    const item: Income = {
      name: incForm.name.trim(),
      salary: Math.floor(incForm.salary),
      benefits: incForm.benefits.map((b) => ({ ...b, amount: Math.floor(b.amount) })),
    };
    saveIncomeList(incIndex === null ? [...income, item] : income.map((x, i) => (i === incIndex ? item : x)));
    setIncOpen(false);
  };

  const deleteIncome = () => {
    if (incIndex === null) return;
    modal.confirm({
      title: t('expensesPage.deleteIncomeTitle'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => {
        saveIncomeList(income.filter((_, i) => i !== incIndex));
        setIncOpen(false);
      },
    });
  };

  // ---------------------------------------------------------------- PDF
  const pdfCtx: PdfContext = { appName: displayAppName(settings?.appName), fc: (n) => fc(n), fcSecondary, rate, region1Name, region2Name };
  const runPdf = async (job: () => Promise<void>) => {
    try {
      await job();
      message.success(t('expensesPage.pdfDone'));
    } catch (err) {
      console.error(err);
      message.error(t('expensesPage.pdfFail'));
    }
  };
  const pdfItems = [
    { key: 'monthly', label: t('expensesPage.pdfMonthly'), onClick: () => { void runPdf(() => exportMonthlyPdf(pdfCtx, monthKey, allRows, totalIncome)); } },
    { key: 'all', label: t('expensesPage.pdfAll'), onClick: () => { void runPdf(() => exportAllExpensesPdf(pdfCtx, expenses, region2Expenses, dayjs().format('YYYY-MM-DD'))); } },
  ];
  const setSource = (region: 'r1' | 'r2', v: Source) => setForm((p) => {
    const next = { ...p, [region === 'r1' ? 'r1Source' : 'r2Source']: v };
    return { ...next, funding: sharesForMode(effectiveMode(next), p.funding, incomeBenefits) };
  });
  const formGroupFunding = groups.find((g) => g.id === (form.groupId ?? (editName ? nameToGroup[editName] ?? 'other' : undefined)))?.funding;
  const hasGroupDefault = (formGroupFunding?.length ?? 0) > 0;
  const inheritFunding = form.fundInherit && hasGroupDefault;
  const formPlanned = Math.round(((form.r1 ?? 0) + (rate > 0 ? (form.r2 ?? 0) / rate : 0)) * 100) / 100;
  const sourceOptions = (key: string) => [
    { value: 'salary', label: t('expensesPage.salary'), testId: `expense-source-${key}-salary` },
    { value: 'foodCard', label: t('expensesPage.benefits'), testId: `expense-source-${key}-foodCard` },
    { value: 'both', label: t('expensesPage.both'), testId: `expense-source-${key}-both` },
  ];

  const regionOptions = [
    { value: 'region1', label: region1Name },
    { value: 'region2', label: region2Name },
    { value: 'all', label: t('expensesPage.allRegions') },
  ];

  const stuck = isTablet && scrolled;
  const expanded = isDesktop && !scrolled ? ' is-expanded' : '';
  const headerActions = (
    <>
      <Dropdown menu={{ items: pdfItems }} trigger={['click']}>
        <button type="button" className="pp-exp-hdrbtn pp-expbtn" aria-label={t('expensesPage.pdfMenu')} title={t('expensesPage.pdfMenu')} data-testid="expenses-pdf">
          <FilePdfOutlined />
          <span className="pp-expbtn__label">{t('expensesPage.pdfShort')}</span>
        </button>
      </Dropdown>
      <button type="button" className={`pp-exp-hdrbtn pp-expbtn${expanded}`} aria-label={t('expensesPage.addIncome')} title={t('expensesPage.addIncome')} data-testid="add-income" onClick={openAddIncome}>
        <RiseOutlined />
        <span className="pp-expbtn__label">{t('expensesPage.addIncome')}</span>
      </button>
      <button ref={addRef} type="button" className={`pp-exp-addbtn pp-expbtn${expanded}`} aria-label={t('expensesPage.addExpense')} title={t('expensesPage.addExpense')}
        aria-haspopup="dialog" aria-expanded={formOpen} data-testid="add-expense" onClick={openAdd}>
        <PlusOutlined className="pp-exp-addbtn__icon" />
        <span className="pp-expbtn__label">{t('expensesPage.addExpense')}</span>
      </button>
    </>
  );

  return (
    <div className="pp-exp" data-testid="expenses-page">
      <GlassHeader
        testId="expenses-header"
        className="pp-exp-in"
        style={{ '--i': 0 } as CSSProperties}
        stuck={stuck}
        title={t('expensesPage.title')}
        pill={<MonthPill selected={month} today={today} locale={locale} maxAhead={MAX_MONTHS_AHEAD} compact={stuck} onChange={selectMonth} />}
        actions={headerActions}
      />

      <div className="pp-exp-in" style={{ '--i': 1 } as CSSProperties}>
        <MonthStrip points={points} selectedIso={monthIso} income={totalIncome} locale={locale} format={(n) => fc(n)} onSelect={(p) => selectMonth(p.date)} />
      </div>

      <div key={monthIso} className={`pp-exp-body${slide ? ` pp-route pp-route--${slide}` : ''}`}>
        <div className="pp-exp-rail">
          <div className="pp-exp-in" style={{ '--i': 2 } as CSSProperties}>
            <ExpensesHero
              monthLabel={monthLabel}
              income={totalIncome}
              incomeList={income}
              planned={summary.planned}
              actual={summary.actual}
              hasActuals={summary.hasActuals}
              diff={summary.diff}
              spent={summary.effectiveSpent}
              format={(n) => fc(n)}
              onAddIncome={openAddIncome}
              onEditIncome={openEditIncome}
              sourceLines={sourceLines}
            />
          </div>

          {budgetSummaries.length > 0 && (
            <div className="pp-exp-budget" data-testid="expenses-budget" role="group" aria-label={t('expensesPage.budgetTitle', { month: monthKey })}>
              <span className="pp-exp-budget__title"><WalletOutlined aria-hidden="true" /> {t('expensesPage.budgetLine')}</span>
              <dl>
                <div><dt>{t('expensesPage.budgetTracked')}</dt><dd><b data-testid="budget-tracked">{fc(budgetTotals.totalBudget)}</b></dd></div>
                <div><dt>{t('expensesPage.budgetActual')}</dt><dd><b data-testid="budget-actual">{fc(budgetTotals.totalActual)}</b></dd></div>
                <div className={budgetTotals.remainingAmount < 0 ? 'is-over' : ''}>
                  <dt>{budgetTotals.remainingAmount < 0 ? t('expensesPage.budgetOver') : t('expensesPage.budgetRemaining')}</dt>
                  <dd>
                    {budgetTotals.remainingAmount < 0 && <WarningOutlined aria-hidden="true" />}
                    <b data-testid="budget-remaining">{fc(Math.abs(budgetTotals.remainingAmount))}</b>
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        <div className="pp-exp-in" style={{ '--i': 3 } as CSSProperties}>
          <CategoryList
            rows={regionRows}
            totalRows={allRows.length}
            region={region}
            regionOptions={regionOptions}
            showRegionTabs={showRegionTabs}
            onRegionChange={setRegion}
            regionName={region === 'region2' ? region2Name : region1Name}
            regionSummary={regionSummary}
            monthHasActuals={summary.hasActuals}
            monthIsFuture={isFutureMonth}
            monthLabel={monthLabel}
            format={(n) => fc(n)}
            onEdit={openEdit}
            onAdd={openAdd}
            onToggleCovered={toggleCovered}
            onToggleGroupCovered={toggleGroupCovered}
            groups={groups}
            nameToGroup={nameToGroup}
            statusCtx={statusCtx}
            organiseCount={organise.showBanner ? organise.ungroupedCount : 0}
            onOrganise={() => setOrganiseOpen(true)}
          />
        </div>
      </div>

      <ResponsiveModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editName === null ? t('expensesPage.addExpense') : t('expensesPage.editExpense')}
        testId="expense-modal"
        footer={(
          <>
            {editName !== null && (
              <Button danger icon={<DeleteOutlined />} data-testid="expense-delete" onClick={deleteExpense}>{t('common.delete')}</Button>
            )}
            <span className="pp-exp__footer-spacer" />
            <Button onClick={() => setFormOpen(false)}>{t('common.cancel')}</Button>
            <Button type="primary" data-testid="expense-save" onClick={saveExpense}>{t('common.save')}</Button>
          </>
        )}
      >
        <div className="pp-exp__form">
          <div className="pp-exp__field">
            <label className="pp-exp__label" htmlFor="expense-name">{t('expensesPage.fieldName')}</label>
            <Input id="expense-name" data-testid="expense-name" value={form.name} placeholder={t('expensesPage.namePlaceholder')} status={errors.name ? 'error' : undefined}
              onChange={(e) => { setForm((p) => ({ ...p, name: e.target.value })); setErrors((p) => ({ ...p, name: '' })); }}
              onBlur={() => { if (!groupTouched && editName === null && form.name.trim()) setForm((p) => ({ ...p, groupId: suggestGroup(p.name, groups) })); }} />
            {errors.name && <span className="pp-exp__error" role="alert">{errors.name}</span>}
          </div>

          <div className="pp-exp__field">
            <label className="pp-exp__label" htmlFor="expense-group">{t('expensesPage.groupField')}</label>
            <GroupSelect
              groups={groups}
              value={form.groupId}
              onChange={(id) => { setGroupTouched(true); setForm((p) => ({ ...p, groupId: id })); }}
              onCreate={createGroup}
            />
          </div>

          <div className="pp-exp__group">
            <div className="pp-exp__field">
              <label className="pp-exp__label" htmlFor="expense-r1">{t('expensesPage.plannedIn', { region: region1Name, currency: baseCode })}</label>
              <InputNumber id="expense-r1" data-testid="expense-r1" min={0} precision={2} placeholder="0" value={form.r1} status={errors.amount ? 'error' : undefined}
                onChange={(v) => { setForm((p) => ({ ...p, r1: v })); setErrors((p) => ({ ...p, amount: '' })); }} />
              {!inheritFunding && <SegmentedTabs size="sm" options={sourceOptions('r1')} value={form.r1Source} ariaLabel={t('expensesPage.source')} onChange={(v) => setSource('r1', v as Source)} />}
            </div>
          </div>

          <div className="pp-exp__group">
            <div className="pp-exp__field">
              <label className="pp-exp__label" htmlFor="expense-r2">{t('expensesPage.plannedIn', { region: region2Name, currency: secondaryCode })}</label>
              <InputNumber id="expense-r2" data-testid="expense-r2" min={0} precision={2} placeholder="0" value={form.r2} status={errors.amount ? 'error' : undefined}
                onChange={(v) => { setForm((p) => ({ ...p, r2: v })); setErrors((p) => ({ ...p, amount: '' })); }} />
              {!inheritFunding && <SegmentedTabs size="sm" options={sourceOptions('r2')} value={form.r2Source} ariaLabel={t('expensesPage.source')} onChange={(v) => setSource('r2', v as Source)} />}
              <span className="pp-exp__hint">{t('expensesPage.optionalHint')}</span>
            </div>
          </div>
          {errors.amount && <span className="pp-exp__error" role="alert">{errors.amount}</span>}

          {hasGroupDefault && (
            <label className="pp-exp__covered" data-testid="expense-inherit-label">
              <input type="checkbox" data-testid="expense-funding-inherit" checked={inheritFunding}
                onChange={(e) => setForm((p) => ({ ...p, fundInherit: e.target.checked }))} />
              <span>{t('expensesPage.fundingUseDefault', { value: describeShares(formGroupFunding ?? [], t('expensesPage.salary'), (n) => fc(n)) })}</span>
            </label>
          )}
          {!inheritFunding && effectiveMode(form) !== 'salary' && (
            <div className="pp-exp__field">
              <span className="pp-exp__label">{t('expensesPage.fundingTitle')}</span>
              <FundingEditor idPrefix="expense" mode={effectiveMode(form)} shares={form.funding} benefitTypes={incomeBenefits}
                onChange={(mode, shares) => setForm((p) => ({ ...p, r1Source: mode, r2Source: mode, funding: shares }))} />
            </div>
          )}

          <div className="pp-exp__field">
            <label className="pp-exp__label" htmlFor="expense-actual">{t('expensesPage.actualIn', { currency: baseCode })} · {monthKey}</label>
            <label className="pp-exp__covered">
              <input type="checkbox" data-testid="expense-covered" checked={form.covered}
                onChange={(e) => setForm((p) => ({ ...p, covered: e.target.checked, actual: e.target.checked ? p.actual : formPlanned }))} />
              <span>{t('expensesPage.coveredLabel')}</span>
            </label>
            <InputNumber id="expense-actual" data-testid="expense-actual" min={0} precision={2} placeholder="0" value={form.covered ? formPlanned : form.actual}
              disabled={form.covered} onChange={(v) => setForm((p) => ({ ...p, actual: v }))} />
            {form.covered && <span className="pp-exp__hint">{t('expensesPage.coveredHint')}</span>}
          </div>
        </div>
      </ResponsiveModal>

      <OrganiseSheet
        open={organiseOpen}
        onClose={() => setOrganiseOpen(false)}
        groups={groups}
        suggestions={organise.suggestions}
        onApply={(map) => { organise.apply(map); setOrganiseOpen(false); }}
        onNever={organise.never}
      />

      <ResponsiveModal
        open={incOpen}
        onClose={() => setIncOpen(false)}
        title={incIndex === null ? t('expensesPage.addIncome') : t('expensesPage.editIncome')}
        testId="income-modal"
        footer={(
          <>
            {incIndex !== null && (
              <Button danger icon={<DeleteOutlined />} data-testid="income-delete" onClick={deleteIncome}>{t('common.delete')}</Button>
            )}
            <span className="pp-exp__footer-spacer" />
            <Button onClick={() => setIncOpen(false)}>{t('common.cancel')}</Button>
            <Button type="primary" data-testid="income-save" onClick={saveIncome}>{t('common.save')}</Button>
          </>
        )}
      >
        <div className="pp-exp__form">
          <div className="pp-exp__field">
            <label className="pp-exp__label" htmlFor="income-name">{t('expensesPage.incomeName')}</label>
            <Input id="income-name" data-testid="income-name" value={incForm.name} placeholder={t('expensesPage.incomeNamePlaceholder')} status={incErrors.name ? 'error' : undefined}
              onChange={(e) => { setIncForm((p) => ({ ...p, name: e.target.value })); setIncErrors((p) => ({ ...p, name: '' })); }} />
            {incErrors.name && <span className="pp-exp__error" role="alert">{incErrors.name}</span>}
          </div>
          <div className="pp-exp__field">
            <label className="pp-exp__label" htmlFor="income-salary">{t('expensesPage.salaryIn', { currency: curr })}</label>
            <InputNumber id="income-salary" data-testid="income-salary" min={0} precision={0} placeholder="0" value={incForm.salary} status={incErrors.salary ? 'error' : undefined}
              onChange={(v) => { setIncForm((p) => ({ ...p, salary: v ?? 0 })); setIncErrors((p) => ({ ...p, salary: '' })); }} />
            {incErrors.salary && <span className="pp-exp__error" role="alert">{incErrors.salary}</span>}
          </div>
          <div className="pp-exp__field">
            <span className="pp-exp__label">{t('expensesPage.benefitsTitle')}</span>
            {incForm.benefits.length === 0 && <span className="pp-exp__hint">{t('expensesPage.noBenefits')}</span>}
            {incForm.benefits.map((b, idx) => (
              <div className="pp-exp__benefit" key={idx}>
                <AutoComplete
                  value={b.type}
                  placeholder={t('expensesPage.benefitType')}
                  aria-label={t('expensesPage.benefitType')}
                  options={benefitTypes.map((v) => ({ value: v }))}
                  onChange={(v) => setIncForm((p) => ({ ...p, benefits: p.benefits.map((x, i) => (i === idx ? { ...x, type: v } : x)) }))}
                />
                <InputNumber
                  min={0}
                  precision={0}
                  value={b.amount}
                  aria-label={t('common.amount')}
                  onChange={(v) => setIncForm((p) => ({ ...p, benefits: p.benefits.map((x, i) => (i === idx ? { ...x, amount: v ?? 0 } : x)) }))}
                />
                <Button type="text" danger icon={<DeleteOutlined />} aria-label={t('common.delete')} data-testid={`income-benefit-remove-${idx}`}
                  onClick={() => setIncForm((p) => ({ ...p, benefits: p.benefits.filter((_, i) => i !== idx) }))} />
              </div>
            ))}
            <Button type="dashed" icon={<PlusOutlined />} data-testid="income-benefit-add"
              onClick={() => setIncForm((p) => ({ ...p, benefits: [...p.benefits, { type: benefitTypes[0] || '', amount: 0 }] }))}>
              {t('expensesPage.addBenefit')}
            </Button>
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
}
