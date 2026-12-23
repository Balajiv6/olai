import { useRef, useState, type CSSProperties } from 'react';
import { useAddFromQuery } from '../../hooks/useAddFromQuery';
import { Alert, App, AutoComplete, Button, Dropdown, Empty, Input, InputNumber } from 'antd';
import { DeleteOutlined, FilePdfOutlined, PlusOutlined, RiseOutlined, WalletOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import { formatMoney } from '../../utils/currency';
import { APP_CURRENCY } from '../../utils/euroMigration';
import { useMask } from '../../context/PrivacyContext';
import { useResponsive } from '../../hooks/useResponsive';
import { useScrolledPast } from '../../hooks/useScrolledPast';
import { useMagnetic } from '../../hooks/useMagnetic';
import { buildBudgetSummaries, calculateBudgetTotals } from '../../utils/budgets';
import { validateIncomeName, validateSalaryAmount, validateExpenseName, validateExpenseAmount } from '../../utils/validation';
import {
  buildMonthRows, buildMonthSeries, buildPlannedMap, getExpenseAmount, isoMonthOf, monthIndexOf, monthKeyOf,
  monthWindow, removeExpenseActuals, setCovered, setGroupCovered, shiftMonth, summarize, syncCovered, upsertActual,
} from '../../utils/expensesView';
import {
  benefitTypesOf, buildSharesLookup, buildSourceLines, describeShares, impliedShares, sameShares, sharesForMode,
} from '../../utils/expenseFunding';
import { buildNameToGroup, dueDayResolver, insertGroup, resolveDueDay, resolveGroups, suggestGroup, type StatusCtx } from '../../utils/expenseGroups';
import { appliesFromMonth, incomeForMonth, isoFromMonthKey, valueForMonth, benefitForMonth, salaryForMonth, withPlanChange } from '../../utils/planHistory';
import { ErrorState, GlassHeader, ResponsiveModal, SegmentedTabs } from '../ui';
import AppliesFrom, { DEFAULT_APPLIES_FROM, type AppliesFromValue } from '../ui/AppliesFrom';
import { exportAllExpensesPdf, exportMonthlyPdf, type PdfContext } from './expensesPdf';
import MonthPill from './MonthPill';
import HistoryStrip from './HistoryStrip';
import ExpensesHero from './ExpensesHero';
import CategoryList from './CategoryList';
import GroupSelect from './GroupSelect';
import FundingEditor from './FundingEditor';
import OrganiseSheet from './OrganiseSheet';
import { useOrganise } from './useOrganise';
import type { AppData, Benefit, Expense, ExpenseGroup, FundingShare, Income } from '../../types';
import './expenses.css';
import { displayAppName } from '../../utils/appBrand';

type Source = 'salary' | 'foodCard' | 'both';

interface ExpenseForm {
  name: string;
  r1: number | null;
  r1Source: Source;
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

const emptyForm: ExpenseForm = { name: '', r1: null, r1Source: 'salary', actual: null, covered: false, funding: [], fundInherit: true };

/** The funding mode of an expense. */
const effectiveMode = (f: Pick<ExpenseForm, 'r1Source'>): Source => f.r1Source;

/** `base` = the stored original of an existing benefit (undefined for a new one); `amount` is the value shown for the viewed month. */
interface BenefitForm { type: string; amount: number; base?: number; history?: Benefit['history'] }
interface IncomeForm { name: string; salary: number; benefits: BenefitForm[] }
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
  const [applies, setApplies] = useState<AppliesFromValue>(DEFAULT_APPLIES_FROM);

  const expenses: Expense[] = data.expenses || [];
  const actualExpenses = data.actualExpenses || [];
  /** Expenses moved here from another currency while no usable rate was stored (euro-only migration): amounts kept, to be checked. */
  const unconverted = expenses.filter((e) => e.migratedFrom?.needsReview).length;
  const income = data.income || [];
  const settings = data.settings;
  const locale = settings?.locale || i18n.language;
  const { mask } = useMask();
  const fc = (amount: number) => mask(formatMoney(amount));

  const benefitTypes: string[] = settings?.configDropdowns?.benefitTypes || [];
  const incomeBenefits = benefitTypesOf(income);

  // Months: actual expenses use "MMMM YYYY", plan months compare as "YYYY-MM". Never mixed.
  const monthKey = monthKeyOf(month);
  const monthIso = isoMonthOf(month);
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);
  const isFutureMonth = monthIndexOf(month) > monthIndexOf(today);
  // Income as it was in the viewed month: salary and benefits resolve through their effective-dated history.
  const incomeView = incomeForMonth(income, monthIso);
  const totalIncome = incomeTotal(incomeView);

  // One source for hero, strip and list: buildMonthRows, then summarize.
  const budgetSummaries = buildBudgetSummaries(data.budgetLimits || [], actualExpenses, monthKey);
  const budgetTotals = calculateBudgetTotals(budgetSummaries);
  const allRows = buildMonthRows(expenses, actualExpenses, monthKey);
  const summary = summarize(allRows);
  const groups = resolveGroups(settings);
  const nameToGroup = buildNameToGroup(expenses, groups);
  const statusCtx: StatusCtx = { today, monthDate: month, dueDay: dueDayResolver(groups, resolveDueDay(settings)) };
  const groupFunding = Object.fromEntries(groups.map((g) => [g.id, g.funding]));
  const sharesFor = buildSharesLookup(expenses, nameToGroup, groupFunding, incomeBenefits);
  const sourceLines = buildSourceLines(incomeView, allRows, summary.hasActuals, sharesFor);
  // History strip: the last 12 months up to and including this one (never future months).
  const points = buildMonthSeries(expenses, actualExpenses, monthWindow(today, today, 12, 0), today);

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
    setApplies(DEFAULT_APPLIES_FROM);
    setEditName(null);
    setErrors({ name: '', amount: '' });
    setFormOpen(true);
  };

  useAddFromQuery(openAdd);

  const openEdit = (name: string) => {
    const e1 = expenses.find((e) => e.name === name);
    const act = actualExpenses.find((a) => a.name === name && a.month === monthKey);
    const own = e1 && (e1.funding !== undefined || e1.source !== 'salary') ? e1 : undefined;
    setForm({
      name,
      r1: e1 ? getExpenseAmount(e1, monthIso) : null,
      r1Source: e1?.source || 'salary',
      actual: act?.actual ?? null,
      groupId: e1?.groupId,
      covered: act?.coveredAsPlanned === true,
      funding: own?.funding ?? impliedShares(own?.source, incomeBenefits),
      fundInherit: own === undefined,
    });
    setGroupTouched(true);
    setApplies(DEFAULT_APPLIES_FROM);
    setEditName(name);
    setErrors({ name: '', amount: '' });
    setFormOpen(true);
  };

  const saveExpense = () => {
    const nameV = validateExpenseName(form.name, expenses.map((e) => e.name), editName);
    let amountError = '';
    if (form.r1 === null) amountError = t('expensesPage.needAmount');
    else amountError = validateExpenseAmount(form.r1).error || '';
    setErrors({ name: nameV.error || '', amount: amountError });
    if (!nameV.isValid || amountError) return;

    const name = form.name.trim();
    const idx1 = editName === null ? -1 : expenses.findIndex((e) => e.name === editName);

    // Group: the chosen one, else (new expense) the keyword suggestion, else keep what the item already had.
    const gid = form.groupId ?? (editName === null ? suggestGroup(name, groups) : undefined);
    // Funding: the category default (salary + tick), else the chosen benefit shares; only stored when they say more than the source does.
    const finalGid = gid ?? (idx1 >= 0 ? expenses[idx1].groupId : undefined);
    const hasDefault = (groups.find((g) => g.id === finalGid)?.funding?.length ?? 0) > 0;
    const inherit = form.fundInherit && hasDefault;
    const mode = inherit ? 'salary' : effectiveMode(form);
    const r1Source: Source = inherit ? 'salary' : form.r1Source;
    let funding: FundingShare[] | undefined;
    if (inherit) funding = undefined;
    else if (mode === 'salary') funding = hasDefault ? [] : undefined;
    else funding = form.funding.length === 0 || sameShares(form.funding, impliedShares(mode, incomeBenefits)) ? undefined : form.funding;
    const fundingProp = funding ? { funding } : {};
    let nextExpenses = [...expenses];
    if (form.r1 !== null) {
      const keep = gid ?? (idx1 >= 0 ? expenses[idx1].groupId : undefined);
      const prev = idx1 >= 0 ? expenses[idx1] : undefined;
      // A changed amount on an existing expense is a dated change: the stored original and earlier months stay as they were.
      const changed = prev !== undefined && form.r1 !== getExpenseAmount(prev, monthIso);
      const planHistory = changed ? withPlanChange(prev?.planHistory, appliesFromMonth(applies.choice, monthIso, applies.picked), form.r1) : prev?.planHistory;
      const amounts = prev === undefined ? { default: form.r1 } : prev.amounts;
      const item: Expense = { name, amounts, ...(planHistory?.length ? { planHistory } : {}), source: r1Source, ...fundingProp, ...(keep ? { groupId: keep } : {}) };
      if (idx1 >= 0) nextExpenses[idx1] = item; else nextExpenses.push(item);
    } else if (idx1 >= 0) nextExpenses = nextExpenses.filter((_, i) => i !== idx1);

    let nextActuals = editName !== null && editName !== name
      ? actualExpenses.map((a) => (a.name === editName ? { ...a, name } : a))
      : actualExpenses;
    const hasEntry = nextActuals.some((a) => a.name === name && a.month === monthKey);
    const plannedMap = buildPlannedMap(nextExpenses, monthIso);
    if (form.covered) nextActuals = setCovered(nextActuals, name, monthKey, true, plannedMap[name] || 0);
    else if (form.actual !== null || hasEntry) nextActuals = upsertActual(nextActuals, name, monthKey, form.actual, plannedMap[name] || 0);
    nextActuals = syncCovered(nextActuals, (mk) => buildPlannedMap(nextExpenses, isoFromMonthKey(mk)));

    void updateData({ expenses: nextExpenses, actualExpenses: nextActuals });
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
          actualExpenses: removeExpenseActuals(actualExpenses, editName),
        });
        message.success(t('expensesPage.deleted'));
        setFormOpen(false);
      },
    });
  };

  // ---------------------------------------------------------------- income form
  const saveIncomeList = (list: Income[]) => { void updateData({ income: list, totalIncome: incomeTotal(incomeForMonth(list, isoMonthOf(today))) }); };

  const openAddIncome = () => {
    setIncForm(emptyIncome);
    setApplies(DEFAULT_APPLIES_FROM);
    setIncIndex(null);
    setIncErrors({ name: '', salary: '' });
    setIncOpen(true);
  };

  const openEditIncome = (index: number) => {
    const item = income[index];
    setIncForm({
      name: item.name,
      salary: salaryForMonth(item, monthIso),
      benefits: (item.benefits || []).map((b) => ({ type: b.type, amount: benefitForMonth(b, monthIso), base: b.amount, history: b.history })),
    });
    setApplies(DEFAULT_APPLIES_FROM);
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
    const from = appliesFromMonth(applies.choice, monthIso, applies.picked);
    const prev = incIndex === null ? undefined : income[incIndex];
    // Edited amounts of an existing source become dated changes: the stored originals and earlier months stay as they were.
    const salary = Math.floor(incForm.salary);
    const salaryChanged = prev !== undefined && salary !== salaryForMonth(prev, monthIso);
    const salaryHistory = salaryChanged ? withPlanChange(prev?.salaryHistory, from, salary) : prev?.salaryHistory;
    const benefits: Benefit[] = incForm.benefits.map((b) => {
      const amount = Math.floor(b.amount);
      if (b.base === undefined) return { type: b.type, amount };
      const changed = amount !== valueForMonth(b.base, b.history, monthIso);
      const history = changed ? withPlanChange(b.history, from, amount) : b.history;
      return { type: b.type, amount: b.base, ...(history?.length ? { history } : {}) };
    });
    const item: Income = {
      name: incForm.name.trim(),
      salary: prev === undefined ? salary : prev.salary,
      ...(salaryHistory?.length ? { salaryHistory } : {}),
      benefits,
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
  const pdfCtx: PdfContext = { appName: displayAppName(settings?.appName), fc: (n) => fc(n) };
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
    { key: 'all', label: t('expensesPage.pdfAll'), onClick: () => { void runPdf(() => exportAllExpensesPdf(pdfCtx, expenses, dayjs().format('YYYY-MM-DD'), monthIso)); } },
  ];
  const setSource = (v: Source) => setForm((p) => {
    const next = { ...p, r1Source: v };
    return { ...next, funding: sharesForMode(effectiveMode(next), p.funding, incomeBenefits) };
  });
  const formGroupFunding = groups.find((g) => g.id === (form.groupId ?? (editName ? nameToGroup[editName] ?? 'other' : undefined)))?.funding;
  const hasGroupDefault = (formGroupFunding?.length ?? 0) > 0;
  const inheritFunding = form.fundInherit && hasGroupDefault;
  const formPlanned = Math.round((form.r1 ?? 0) * 100) / 100;
  const sourceOptions = (key: string) => [
    { value: 'salary', label: t('expensesPage.salary'), testId: `expense-source-${key}-salary` },
    { value: 'foodCard', label: t('expensesPage.benefits'), testId: `expense-source-${key}-foodCard` },
    { value: 'both', label: t('expensesPage.both'), testId: `expense-source-${key}-both` },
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

      {unconverted > 0 && (
        <Alert type="warning" showIcon data-testid="expenses-needs-rate" message={t('expensesPage.needsRate', { count: unconverted })} style={{ marginBottom: 12 }} />
      )}

      <div className="pp-exp-in" style={{ '--i': 1 } as CSSProperties}>
        <HistoryStrip points={points} selectedIso={monthIso} locale={locale} format={(n) => formatMoney(n)} onSelect={(p) => selectMonth(p.date)} />
      </div>

      <div key={monthIso} className={`pp-exp-body${slide ? ` pp-route pp-route--${slide}` : ''}`}>
        <div className="pp-exp-rail">
          <div className="pp-exp-in" style={{ '--i': 2 } as CSSProperties}>
            <ExpensesHero
              monthLabel={monthLabel}
              income={totalIncome}
              incomeList={incomeView}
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
            rows={allRows}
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
              <label className="pp-exp__label" htmlFor="expense-r1">{t('expensesPage.plannedAmount', { currency: APP_CURRENCY })}</label>
              <InputNumber id="expense-r1" data-testid="expense-r1" min={0} precision={2} placeholder="0" value={form.r1} status={errors.amount ? 'error' : undefined}
                onChange={(v) => { setForm((p) => ({ ...p, r1: v })); setErrors((p) => ({ ...p, amount: '' })); }} />
              {!inheritFunding && <SegmentedTabs size="sm" options={sourceOptions('r1')} value={form.r1Source} ariaLabel={t('expensesPage.source')} onChange={(v) => setSource(v as Source)} />}
            </div>
          </div>

          {errors.amount && <span className="pp-exp__error" role="alert">{errors.amount}</span>}
          {editName !== null && <AppliesFrom viewedIso={monthIso} value={applies} onChange={setApplies} locale={locale} idPrefix="expense-applies" />}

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
                onChange={(mode, shares) => setForm((p) => ({ ...p, r1Source: mode, funding: shares }))} />
            </div>
          )}

          <div className="pp-exp__field">
            <label className="pp-exp__label" htmlFor="expense-actual">{t('expensesPage.actualIn', { currency: APP_CURRENCY })} · {monthKey}</label>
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
            <label className="pp-exp__label" htmlFor="income-salary">{t('expensesPage.salaryIn', { currency: APP_CURRENCY })}</label>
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
          {incIndex !== null && <AppliesFrom viewedIso={monthIso} value={applies} onChange={setApplies} locale={locale} idPrefix="income-applies" />}
        </div>
      </ResponsiveModal>
    </div>
  );
}
