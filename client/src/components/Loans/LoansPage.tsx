import { useState, useEffect, useMemo, type CSSProperties } from 'react';
import { App, Dropdown } from 'antd';
import {
  BankOutlined, CheckCircleFilled, ClockCircleOutlined, EditOutlined, EllipsisOutlined, FilePdfOutlined, FlagOutlined, HistoryOutlined, TableOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../../context/AppContext';
import { useResponsive } from '../../hooks/useResponsive';
import { useScrolledPast } from '../../hooks/useScrolledPast';
import { useNow } from '../../hooks/useNow';
import { formatDate, formatAmountInCurrency } from '../../utils/currency';
import { useMask } from '../../context/PrivacyContext';
import { formatDate as formatDateLocale, formatNumber } from '../../utils/format';
import { downloadMultiTablePdf } from '../../utils/pdfExport';
import { calculateEMI, generateEMISchedule, parseMonthKey } from '../../utils/emiCalculator';
import {
  applyEmiEdit, monthlyRateOf, loanCurrencyCode, YET_TO_PAY_DATE, groupPastTransactions, loanState, loanFlowAmounts, celebrationKey, hasCelebrated,
  markCelebrated, emiSummaryOf, loanSummary, emiSplitSeries, emiSplitGranularity, monthsElapsed, closedMonthLabel,
  prepaymentRows, prepaymentTotals, prepaymentMarkers, scheduleRowsForPdf,
} from '../../utils/loans';
import { validatePrincipalAmount, validateInterestRate, validateTenure, validateLoanStartDate } from '../../utils/validation';
import type { PropertyLoanExtension } from '../../types';
import dayjs from 'dayjs';
import { EmptyState, ErrorState, GlassHeader } from '../ui';
import { DEFAULT_COST_TYPES, normalizeCostStatus } from './costTypes';
import LoanCalculatorModal, { type EmiParams, type EmiParamErrors } from './LoanCalculatorModal';
import EmiScheduleModal from './EmiScheduleModal';
import LoanHero from './LoanHero';
import LoanSummary from './LoanSummary';
import EmiSplitChart from './EmiSplitChart';
import PastTransactionsSheet from './PastTransactionsSheet';
import PrepaymentsSheet from './PrepaymentsSheet';
import { readMigrated } from '../../utils/legacyStorage';
import './loans.css';

const CELEBRATED_KEY = 'olai.loan.celebrated';
const readCelebrated = (): string | null => {
  return readMigrated(CELEBRATED_KEY, 'pp.loan.celebrated');
};

function LoansSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="ln-page" aria-busy="true" data-testid="loan-loading">
      <div role="status" aria-label={t('ui.loading')} className="ln-skel">
        <div className="ln-skel__head"><span className="ln-skel__b" style={{ width: 140, height: 32 }} /><span className="ln-skel__b" style={{ width: 200, height: 36 }} /></div>
        <span className="ln-skel__b" style={{ height: 240 }} />
        <div className="ln-grid"><span className="ln-skel__b" style={{ height: 220 }} /><span className="ln-skel__b" style={{ height: 420 }} /></div>
      </div>
    </div>
  );
}

const NO_ERRORS: EmiParamErrors = { principal: '', interestRate: '', tenure: '', startDate: '' };

export default function LoansPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { data, updateData, loading, error, fetchData } = useAppData();
  const [emiParams, setEmiParams] = useState<EmiParams>({
    loanPrincipal: 0, annualInterestRate: 0, loanTenureMonths: 0, loanStartDate: '', prepaymentAmount: 0, loanRegion: '', closedOn: '',
  });
  const [emiParamsErrors, setEmiParamsErrors] = useState<EmiParamErrors>(NO_ERRORS);
  const [calcOpen, setCalcOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [prepayOpen, setPrepayOpen] = useState(false);
  const [scheduleOnlyPrepay, setScheduleOnlyPrepay] = useState(false);
  const now = useNow();
  const [celebratedRaw, setCelebratedRaw] = useState<string | null>(readCelebrated);
  const { isDesktop } = useResponsive();
  const scrolled = useScrolledPast(24);
  const { mask } = useMask();
  const [hasMigratedPartClosure, setHasMigratedPartClosure] = useState(false);

  const storedCostTypes = data?.settings?.configDropdowns?.customCostCategories || [];

  const costTypes = useMemo(() => {
    const mergedDefaults = DEFAULT_COST_TYPES.map((def) => {
      const existing = storedCostTypes.find((item) => item.statusValue === def.statusValue);
      return { ...def, ...existing, id: existing?.id || def.id, isDefault: true };
    });
    const customOnly = storedCostTypes
      .filter((item) => !DEFAULT_COST_TYPES.some((def) => def.statusValue === item.statusValue))
      .map((item) => ({ ...item, isDefault: false }));
    return [...mergedDefaults, ...customOnly];
  }, [storedCostTypes]);

  const STATUS_OPTIONS = useMemo(() => costTypes.map((cat) => ({ value: cat.statusValue, label: cat.name })), [costTypes]);

  const homeLoan = data?.homeLoan || ({} as any);
  const loanType = homeLoan.loanType || 'Home Loan';
  const loanName = (homeLoan.loanName || loanType || 'Loan').trim();
  const isPropertyLoan = loanType === 'Home Loan';
  const pl: PropertyLoanExtension = homeLoan.propertyLoan || {};

  // Initialize EMI params from homeLoan (this hook must run before any early return)
  useEffect(() => {
    if (homeLoan) {
      setEmiParams({
        loanPrincipal: homeLoan.loanPrincipal || homeLoan.loanSanctioned || 0,
        annualInterestRate: homeLoan.annualInterestRate || homeLoan.interestRate || 0,
        loanTenureMonths: homeLoan.loanTenureMonths || 0,
        loanStartDate: homeLoan.loanStartDate || '',
        prepaymentAmount: homeLoan.prepaymentAmount || 0,
        loanRegion: homeLoan.loanRegion || '',
        closedOn: homeLoan.closedOn || '',
      });
    }
  }, [homeLoan?.closedOn, homeLoan?.loanPrincipal, homeLoan?.loanSanctioned, homeLoan?.annualInterestRate, homeLoan?.interestRate, homeLoan?.loanTenureMonths, homeLoan?.loanStartDate, homeLoan?.prepaymentAmount, homeLoan?.loanRegion]);

  // Display schedule: the saved one, or generated from the entered values
  const displayEmiSchedule = useMemo(() => {
    const saved = data?.emiSchedule || [];
    if (saved.length > 0) return saved;
    const { loanPrincipal, annualInterestRate, loanTenureMonths, loanStartDate } = emiParams;
    if (!loanPrincipal || !annualInterestRate || !loanTenureMonths || !loanStartDate) return [];
    return generateEMISchedule({
      principal: loanPrincipal,
      annualInterestRate,
      tenureMonths: loanTenureMonths,
      startDate: loanStartDate,
      prepaymentAmount: emiParams.prepaymentAmount,
      existingPartClosures: [],
    });
  }, [data?.emiSchedule, emiParams]);

  const emiSummary = useMemo(
    () => emiSummaryOf(displayEmiSchedule, emiParams.loanTenureMonths, emiParams.loanStartDate),
    [displayEmiSchedule, emiParams.loanTenureMonths, emiParams.loanStartDate],
  );

  useEffect(() => {
    if (hasMigratedPartClosure) return;
    const profiles = { ...(homeLoan.loanProfiles || {}) } as Record<string, any>;
    const personalProfile = profiles['Personal Loan'];
    const homeProfile = profiles['Home Loan'];
    const personalSchedule = personalProfile?.emiSchedule || [];

    const partClosureMap = new Map<string, number>();
    personalSchedule.forEach((entry: any) => {
      if (entry.partClosure && entry.partClosure > 0) partClosureMap.set(entry.month, entry.partClosure);
    });
    if (!partClosureMap.size) { setHasMigratedPartClosure(true); return; }

    const baseHomeSchedule = homeProfile?.emiSchedule || [];
    const migratedHomeSchedule = (baseHomeSchedule.length ? baseHomeSchedule : personalSchedule).map((entry: any) => ({
      ...entry,
      partClosure: partClosureMap.get(entry.month) || entry.partClosure || null,
    }));
    const clearedPersonalSchedule = personalSchedule.map((entry: any) => ({ ...entry, partClosure: null }));

    profiles['Home Loan'] = { ...(homeProfile || {}), loanType: 'Home Loan', loanName: 'Home Loan', emiSchedule: migratedHomeSchedule };
    profiles['Personal Loan'] = { ...(personalProfile || {}), emiSchedule: clearedPersonalSchedule };

    updateData({
      homeLoan: { ...homeLoan, loanProfiles: profiles },
      ...(loanType === 'Home Loan' ? { emiSchedule: migratedHomeSchedule } : {}),
    });
    setHasMigratedPartClosure(true);
    message.success(t('loans.movedPartClosure'));
  }, [hasMigratedPartClosure, homeLoan, loanType, message, updateData, t]);

  if (loading && !data) return <LoansSkeleton />;
  if (error && !data) return <div className="ln-page"><ErrorState message={t('loansV11.loadError')} onRetry={() => { void fetchData?.(); }} /></div>;
  if (!data) return <div className="ln-page"><EmptyState icon={<BankOutlined />} title={t('loans.noData')} /></div>;

  const calculatedEMI = calculateEMI(emiParams.loanPrincipal, emiParams.annualInterestRate, emiParams.loanTenureMonths);

  const handleGenerateLoanDetails = () => {
    setEmiParamsErrors(NO_ERRORS);
    const principalValidation = validatePrincipalAmount(emiParams.loanPrincipal);
    const interestValidation = validateInterestRate(emiParams.annualInterestRate * 100);
    const tenureValidation = validateTenure(emiParams.loanTenureMonths);
    const startDateValidation = validateLoanStartDate(emiParams.loanStartDate);
    if (!principalValidation.isValid || !interestValidation.isValid || !tenureValidation.isValid || !startDateValidation.isValid) {
      setEmiParamsErrors({
        principal: principalValidation.error || '',
        interestRate: interestValidation.error || '',
        tenure: tenureValidation.error || '',
        startDate: startDateValidation.error || '',
      });
      return;
    }

    const existingPartClosures = (data.emiSchedule || [])
      .filter((e) => e.partClosure && e.partClosure > 0)
      .map((e) => ({ month: e.month, amount: e.partClosure! }));

    const newSchedule = generateEMISchedule({
      principal: emiParams.loanPrincipal,
      annualInterestRate: emiParams.annualInterestRate,
      tenureMonths: emiParams.loanTenureMonths,
      startDate: emiParams.loanStartDate,
      prepaymentAmount: emiParams.prepaymentAmount,
      existingPartClosures,
    });

    // Preserve paid status from the existing schedule
    const existingPaidMonths = new Set((data.emiSchedule || []).filter((e) => e.paid).map((e) => e.month));
    const scheduleWithPaidStatus = newSchedule.map((entry) => ({ ...entry, paid: existingPaidMonths.has(entry.month) }));

    const updatedProfiles = {
      ...(homeLoan.loanProfiles || {}),
      [loanType]: {
        loanType,
        loanPrincipal: emiParams.loanPrincipal,
        annualInterestRate: emiParams.annualInterestRate,
        loanTenureMonths: emiParams.loanTenureMonths,
        loanStartDate: emiParams.loanStartDate,
        prepaymentAmount: emiParams.prepaymentAmount,
        loanRegion: emiParams.loanRegion,
        emiInRupees: Math.round(calculatedEMI),
        emiSchedule: scheduleWithPaidStatus,
      },
    };

    const { closedOn: _previousClosedOn, ...homeLoanRest } = homeLoan;
    updateData({
      emiSchedule: scheduleWithPaidStatus,
      homeLoan: {
        ...homeLoanRest,
        loanType,
        loanName: loanType,
        loanPrincipal: emiParams.loanPrincipal,
        annualInterestRate: emiParams.annualInterestRate,
        loanTenureMonths: emiParams.loanTenureMonths,
        loanStartDate: emiParams.loanStartDate,
        prepaymentAmount: emiParams.prepaymentAmount,
        loanRegion: emiParams.loanRegion,
        emiAmount: Math.round(calculatedEMI),
        useCalculatedEMI: true,
        loanProfiles: updatedProfiles,
        ...(emiParams.closedOn ? { closedOn: emiParams.closedOn } : {}),
      },
    });
    setCalcOpen(false);
    message.success(t('loans.generated'));
  };

  const handleLoanTypeChange = (nextType: string) => {
    const profiles = { ...(homeLoan.loanProfiles || {}) } as Record<string, any>;
    profiles[loanType] = {
      loanType,
      loanPrincipal: emiParams.loanPrincipal,
      annualInterestRate: emiParams.annualInterestRate,
      loanTenureMonths: emiParams.loanTenureMonths,
      loanStartDate: emiParams.loanStartDate,
      prepaymentAmount: emiParams.prepaymentAmount,
      loanRegion: emiParams.loanRegion,
      emiInRupees: homeLoan.emiAmount || Math.round(calculatedEMI),
      emiSchedule: data.emiSchedule || [],
    };
    const nextProfile = profiles[nextType];
    const nextParams: EmiParams = {
      loanPrincipal: nextProfile?.loanPrincipal || 0,
      annualInterestRate: nextProfile?.annualInterestRate || 0,
      loanTenureMonths: nextProfile?.loanTenureMonths || 0,
      loanStartDate: nextProfile?.loanStartDate || '',
      prepaymentAmount: nextProfile?.prepaymentAmount || 0,
      loanRegion: nextProfile?.loanRegion || '',
    };
    setEmiParams(nextParams);
    setEmiParamsErrors(NO_ERRORS);
    const { closedOn: _closedOfPreviousType, ...homeLoanRest } = homeLoan;
    updateData({
      emiSchedule: nextProfile?.emiSchedule || [],
      homeLoan: {
        ...homeLoanRest,
        loanType: nextType,
        loanName: nextType,
        loanPrincipal: nextParams.loanPrincipal,
        annualInterestRate: nextParams.annualInterestRate,
        loanTenureMonths: nextParams.loanTenureMonths,
        loanStartDate: nextParams.loanStartDate,
        prepaymentAmount: nextParams.prepaymentAmount,
        loanRegion: nextParams.loanRegion,
        emiAmount: nextProfile?.emiInRupees || 0,
        loanProfiles: profiles,
      },
    });
  };

  const constructionTransactions = data.constructionTransactions || [];
  const emiSchedule = displayEmiSchedule;
  const isEmiAutoCalculated = !data.emiSchedule?.length && emiSchedule.length > 0;
  const settings = data.settings || { eurToInrRate: 1, displayCurrency: '', baseCurrencyCode: '', secondaryCurrencyCode: '' };
  const baseCurrencyCode = settings.baseCurrencyCode || '';
  const secondaryCurrencyCode = settings.secondaryCurrencyCode || '';
  const fc =(amount: number) => mask(formatAmountInCurrency(amount ?? 0, secondaryCurrencyCode));
  /** Exports (PDF) always carry the real values, never the privacy mask. */
  const fcRaw = (amount: number) => formatAmountInCurrency(amount ?? 0, secondaryCurrencyCode);

  // Loan region currency: region index 0 is the base currency, anything else the secondary one
  const regions = settings.regions || [];
  const loanRegionCurrency = loanCurrencyCode(regions, emiParams.loanRegion, baseCurrencyCode, secondaryCurrencyCode);
  const fcLoan = (amount: number) => mask(formatAmountInCurrency(amount ?? 0, loanRegionCurrency));
  const fcLoanRaw = (amount: number) => formatAmountInCurrency(amount ?? 0, loanRegionCurrency);

  const statusLabel = (status: string) => STATUS_OPTIONS.find((o) => o.value === normalizeCostStatus(status))?.label || status;

  // --- EMI schedule edits ---
  const handleEmiChange = (month: string, field: string, value: number) => {
    const result = applyEmiEdit(emiSchedule, month, field, value, monthlyRateOf(homeLoan.annualInterestRate || homeLoan.interestRate || 0));
    if (!result) return;
    if (result.recalculated) message.success(t('loans.emiRecalculated'));
    updateData({ emiSchedule: result.schedule });
  };
  const handleEmiPaidToggle = (month: string, checked: boolean) => {
    const result = applyEmiEdit(emiSchedule, month, 'paid', checked, 0);
    if (result) updateData({ emiSchedule: result.schedule });
  };

  // --- Derived view state ---
  const state = loanState(emiSchedule, now, homeLoan.closedOn);
  const closed = state === 'closed';
  const summary = loanSummary({ homeLoan, schedule: emiSchedule, transactions: constructionTransactions });
  const flow = loanFlowAmounts(emiSchedule, now, state);
  const closedLabel = closedMonthLabel(emiSchedule, homeLoan.closedOn);
  const endLabel = closed ? closedLabel : summary.endMonth;
  const key = celebrationKey(homeLoan);
  const celebrate = closed && !hasCelebrated(celebratedRaw, key);
  const onCelebrated = () => {
    const next = markCelebrated(readCelebrated(), key);
    try { localStorage.setItem(CELEBRATED_KEY, next); } catch { /* storage unavailable: celebrate again next time */ }
    setCelebratedRaw(next);
  };
  const splitSeries = emiSplitSeries(emiSchedule, emiSplitGranularity(emiSchedule));
  const splitGranularity = emiSplitGranularity(emiSchedule);
  const prepayRows = prepaymentRows(emiSchedule, now, summary.rate);
  const prepayMarkers = prepaymentMarkers(prepayRows, splitSeries, splitGranularity);
  const formatMonth = (month: string) => formatDateLocale(parseMonthKey(month), { day: 'numeric', month: 'short', year: 'numeric' });
  const openPrepay = () => { setPastOpen(false); setPrepayOpen(true); };

  const costByStatus = (status: string) => costTypes.find((c) => c.statusValue === normalizeCostStatus(status))?.costBucket ?? 'other';
  const bucketTotal = (bucket: string) => constructionTransactions.filter((tx) => costByStatus(tx.status) === bucket).reduce((sum, tx) => sum + tx.amount, 0);
  const totalProjectCost = constructionTransactions.reduce((sum, tx) => sum + tx.amount, 0);

  /** Prepayments table shared by the page PDF and the sheet PDF; a total row closes it. */
  const prepayTable = (money: (n: number) => string) => {
    const totals = prepaymentTotals(prepayRows);
    return {
      title: t('loansV11.prepayPdfTitle'),
      columns: [
        { title: t('loansV11.prepayColDate'), dataIndex: 'date' },
        { title: t('loansV11.prepayColAmount'), dataIndex: 'amount' },
        { title: t('loansV11.prepayColStatus'), dataIndex: 'status' },
        { title: t('loansV11.prepayColBefore'), dataIndex: 'before' },
        { title: t('loansV11.prepayColAfter'), dataIndex: 'after' },
        { title: t('loansV11.prepayColInterest'), dataIndex: 'interest' },
        { title: t('loansV11.prepayColMonths'), dataIndex: 'months' },
      ],
      data: [
        ...prepayRows.map((r) => ({
          date: formatMonth(r.month),
          amount: money(r.amount),
          status: t(r.status === 'made' ? 'loansV11.prepayMade' : 'loansV11.prepayPlanned'),
          before: money(r.balanceBefore),
          after: money(r.balanceAfter),
          interest: r.interestSaved > 0 ? `~${money(r.interestSaved)}` : '-',
          months: r.monthsSaved > 0 ? `~${r.monthsSaved}` : '-',
        })),
        { date: `${t('loansV11.pastTotal')} (${totals.count})`, amount: money(totals.total), status: '', before: '', after: '', interest: '', months: '' },
      ],
    };
  };

  const handlePrepayPdf = async () => {
    try {
      await downloadMultiTablePdf({
        title: `${loanName} - ${t('loansV11.prepayTitle')}`,
        filename: `Loan_Prepayments_${dayjs().format('YYYY-MM-DD')}`,
        tables: [prepayTable(fcLoanRaw)],
        additionalInfo: [`Generated on ${dayjs().format('DD MMM YYYY')}`],
      });
      message.success(t('common.done'));
    } catch (err) {
      console.error(err);
      message.error(t('common.somethingWentWrong'));
    }
  };

  const handleDownloadPdf = async () => {
    try {
      await downloadMultiTablePdf({
        title: `${loanName} & Construction`,
        filename: `Loan_${dayjs().format('YYYY-MM-DD')}`,
        tables: [
          {
            title: 'Loan Overview',
            columns: [{ title: 'Item', dataIndex: 'item' }, { title: 'Value', dataIndex: 'value' }],
            data: [
              { item: 'Loan Amount', value: fcRaw(homeLoan.loanSanctioned) },
              { item: 'Monthly EMI', value: fcRaw(homeLoan.emiAmount ?? pl.emiInRupees ?? 0) },
              { item: 'Interest Rate', value: `${formatNumber((homeLoan.interestRate || 0) * 100, undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` },
              { item: 'Tenure', value: `${homeLoan.loanTenureMonths} months` },
              { item: 'Total Project Cost', value: fcRaw(totalProjectCost) },
            ],
          },
          {
            title: 'EMI Calculator Summary',
            columns: [{ title: 'Item', dataIndex: 'item' }, { title: 'Value', dataIndex: 'value' }],
            data: [
              { item: 'Calculated EMI', value: fcRaw(Math.round(calculatedEMI)) },
              { item: 'Actual Total Payment', value: fcRaw(emiSummary.actualTotalPayment) },
              { item: 'Actual Total Interest', value: fcRaw(emiSummary.actualTotalInterest) },
              { item: 'Loan Closes On', value: emiSummary.actualEndDate },
              { item: 'Early Closure', value: emiSummary.monthsSaved > 0 ? `${emiSummary.yearsSaved > 0 ? emiSummary.yearsSaved + ' yr ' : ''}${emiSummary.remainingMonthsSaved > 0 ? emiSummary.remainingMonthsSaved + ' mo' : ''}` : 'On schedule' },
              { item: 'Original End Date', value: emiSummary.originalEndDate },
              { item: 'Total Part Closures', value: emiSummary.totalPartClosures > 0 ? fcRaw(emiSummary.totalPartClosures) : 'None' },
              { item: 'Actual Tenure', value: `${Math.floor(emiSchedule.length / 12)} yr ${emiSchedule.length % 12} mo` },
              { item: 'Original Tenure', value: `${Math.floor(emiParams.loanTenureMonths / 12)} yr ${emiParams.loanTenureMonths % 12} mo` },
            ],
          },
          {
            title: 'Cost Breakdown',
            columns: [{ title: 'Category', dataIndex: 'category' }, { title: 'Amount', dataIndex: 'amount' }],
            data: [
              { category: 'Plot Costs', amount: fcRaw(bucketTotal('plot')) },
              { category: 'Construction Costs', amount: fcRaw(bucketTotal('construction')) },
              { category: 'Interior Costs', amount: fcRaw(bucketTotal('interior')) },
              { category: 'Total', amount: fcRaw(totalProjectCost) },
            ],
          },
          ...(prepayRows.length > 0 ? [prepayTable(fcRaw)] : []),
          {
            title: 'EMI Schedule (Summary)',
            columns: [
              { title: 'Month', dataIndex: 'month' },
              { title: 'EMI', dataIndex: 'emi' },
              { title: 'Interest', dataIndex: 'interest' },
              { title: 'Principal', dataIndex: 'principal' },
              { title: 'Prepayment', dataIndex: 'prepayment' },
              { title: 'Balance', dataIndex: 'balance' },
              { title: 'Paid', dataIndex: 'paid' },
            ],
            data: scheduleRowsForPdf(emiSchedule, now, 6).map((row) => (row.kind === 'prepay'
              ? { month: 'Prepayment', emi: '-', interest: '-', principal: '-', prepayment: fcRaw(row.entry.partClosure || 0), balance: fcRaw(row.closing), paid: '' }
              : {
                month: formatDate(row.entry.month),
                emi: fcRaw(row.entry.emiAmount),
                interest: fcRaw(row.entry.interestPaid),
                principal: fcRaw(row.entry.principlePaid),
                prepayment: '-',
                balance: fcRaw(row.closing),
                paid: row.entry.paid ? 'Yes' : 'No',
              })),
          },
          {
            title: 'Transaction History',
            columns: [
              { title: 'Type', dataIndex: 'type' },
              { title: 'Amount', dataIndex: 'amount', render: (v: number) => fcRaw(v) },
              { title: 'Date', dataIndex: 'date', render: (v: string) => (v && v !== YET_TO_PAY_DATE ? formatDate(v) : '-') },
              { title: 'Status', dataIndex: 'status' },
            ],
            data: constructionTransactions,
          },
        ],
        additionalInfo: [`Generated on ${dayjs().format('DD MMM YYYY')}`],
      });
      message.success(t('common.done'));
    } catch (err) {
      console.error(err);
      message.error(t('common.somethingWentWrong'));
    }
  };

  /** One table with a subtotal row per year group (the grouping the sheet opens with). */
  const handlePastPdf = async () => {
    try {
      const rows = groupPastTransactions(constructionTransactions, 'year').flatMap((g) => [
        ...g.items.map(({ tx }) => ({ type: tx.type, amount: tx.amount, date: tx.date, status: statusLabel(tx.status) })),
        { type: `${g.key || t('loansV11.noDate')} (${g.count})`, amount: g.total, date: '', status: '' },
      ]);
      await downloadMultiTablePdf({
        title: `${loanName} - ${t('loansV11.pastTitle')}`,
        filename: `Loan_Transactions_${dayjs().format('YYYY-MM-DD')}`,
        tables: [{
          title: 'Transaction History',
          columns: [
            { title: 'Type', dataIndex: 'type' },
            { title: 'Amount', dataIndex: 'amount', render: (v: number) => fcRaw(v) },
            { title: 'Date', dataIndex: 'date', render: (v: string) => (v && v !== YET_TO_PAY_DATE ? formatDate(v) : '-') },
            { title: 'Status', dataIndex: 'status' },
          ],
          data: rows,
        }],
        additionalInfo: [`Generated on ${dayjs().format('DD MMM YYYY')}`],
      });
      message.success(t('common.done'));
    } catch (err) {
      console.error(err);
      message.error(t('common.somethingWentWrong'));
    }
  };

  const openCalc = () => { setEmiParamsErrors(NO_ERRORS); setCalcOpen(true); };

  const expanded = isDesktop && !scrolled ? ' is-expanded' : '';
  const pastExpanded = isDesktop && (!scrolled || closed) ? ' is-expanded' : '';
  const hasLoan = state !== 'none';
  const headerActions = hasLoan ? (
    <>
      <button type="button" className={`ln-hdrbtn pp-expbtn${pastExpanded}`} aria-label={t('loansV11.pastTx')} title={t('loansV11.pastTx')} data-testid="loan-past-open" onClick={() => setPastOpen(true)}>
        <HistoryOutlined aria-hidden="true" />
        <span className="pp-expbtn__label">{t('loansV11.pastTx')}</span>
      </button>
      <button type="button" className={`ln-hdrbtn pp-expbtn${expanded}`} aria-label={t('loans.viewSchedule')} title={t('loans.viewSchedule')} data-testid="loan-schedule-open" onClick={() => setScheduleOpen(true)}>
        <TableOutlined aria-hidden="true" />
        <span className="pp-expbtn__label">{t('loans.viewSchedule')}</span>
      </button>
      <button type="button" className="ln-hdrbtn pp-expbtn" aria-label={t('loans.exportPdf')} title={t('loans.exportPdf')} data-testid="loan-pdf" onClick={() => { void handleDownloadPdf(); }}>
        <FilePdfOutlined aria-hidden="true" />
        <span className="pp-expbtn__label">{t('loansV11.pdf')}</span>
      </button>
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            { key: 'prepay', icon: <FlagOutlined />, label: <span data-testid="loan-prepay-open">{t('loansV11.prepayTitle')}</span> },
            { key: 'edit', icon: <EditOutlined />, label: <span data-testid="loan-calc-open">{t('loansV11.editLoan')}</span> },
          ],
          onClick: ({ key: item }) => { if (item === 'prepay') setPrepayOpen(true); else openCalc(); },
        }}
      >
        <button type="button" className="ln-hdrbtn pp-expbtn" aria-label={t('loans.moreActions')} title={t('loans.moreActions')} data-testid="loan-more">
          <EllipsisOutlined aria-hidden="true" />
          <span className="pp-expbtn__label">{t('loansV11.more')}</span>
        </button>
      </Dropdown>
    </>
  ) : (
    <button type="button" className={`ln-hdrbtn ln-hdrbtn--lit pp-expbtn${expanded}`} aria-label={t('loansV11.setupLoan')} title={t('loansV11.setupLoan')} data-testid="loan-calc-open" onClick={openCalc}>
      <EditOutlined aria-hidden="true" />
      <span className="pp-expbtn__label">{t('loansV11.setupLoan')}</span>
    </button>
  );

  const pill = hasLoan ? (
    <span className={`ln-pill${closed ? ' is-ok' : ''}`} role="status" data-testid="loan-status-pill">
      {closed ? <CheckCircleFilled aria-hidden="true" /> : <ClockCircleOutlined aria-hidden="true" />}
      {closed
        ? t('loansV11.pillClosed', { name: loanName, month: closedLabel })
        : t('loansV11.pillActive', { name: loanName, paid: monthsElapsed(emiSchedule, now), total: emiSchedule.length })}
    </span>
  ) : undefined;

  return (
    <div className="ln-page" data-testid="loans-page">
      <GlassHeader
        testId="loans-header"
        className="ln-in"
        style={{ '--i': 0 } as CSSProperties}
        stuck={!isDesktop && scrolled}
        title={t('loans.title')}
        pill={pill}
        actions={headerActions}
      />

      {!hasLoan && (
        <EmptyState icon={<BankOutlined />} title={t('loans.emptyTitle')} description={t('loans.emptyDesc')} actionLabel={t('loans.calculator')} onAction={openCalc} />
      )}

      {hasLoan && flow && (
        <>
          <div className="ln-in" style={{ '--i': 1 } as CSSProperties}>
            <LoanHero
              state={closed ? 'closed' : 'active'}
              paid={flow.paid}
              remaining={flow.remaining}
              emi={homeLoan.emiAmount || pl.emiInRupees || Math.round(calculatedEMI) || flow.emi}
              monthLabel={endLabel}
              prepayAmount={summary.prepayEntries.length > 0 ? summary.prepayEntries[summary.prepayEntries.length - 1].amount : undefined}
              interestPaid={summary.interestTotal}
              format={fcLoan}
              celebrate={celebrate}
              onCelebrated={onCelebrated}
              homeLabel={loanName}
              bankLabel={t('loansV11.bank')}
              loanKind={isPropertyLoan ? 'home' : 'other'}
            />
          </div>
          <div className="ln-grid ln-in" style={{ '--i': 2 } as CSSProperties}>
            <EmiSplitChart
              series={splitSeries}
              granularity={splitGranularity}
              format={fcLoan}
              saved={summary.monthsSaved > 0 && summary.interestSaved > 0 ? { interest: fcLoan(summary.interestSaved), months: summary.monthsSaved } : undefined}
              prepayments={prepayMarkers}
              onViewPrepayments={() => setPrepayOpen(true)}
            />
            <LoanSummary
              summary={summary}
              closed={closed}
              endLabel={endLabel}
              outstanding={flow.remaining}
              format={fcLoan}
              formatCost={fc}
              onEdit={openCalc}
              onViewPrepayments={() => setPrepayOpen(true)}
            />
          </div>
        </>
      )}

      {calcOpen && (
        <LoanCalculatorModal
          onClose={() => setCalcOpen(false)}
          loanType={loanType}
          onLoanTypeChange={handleLoanTypeChange}
          regions={regions}
          params={emiParams}
          setParams={setEmiParams}
          errors={emiParamsErrors}
          clearError={(k) => setEmiParamsErrors((e) => ({ ...e, [k]: '' }))}
          currency={loanRegionCurrency}
          onGenerate={handleGenerateLoanDetails}
        />
      )}
      {scheduleOpen && (
        <EmiScheduleModal
          schedule={emiSchedule}
          isAutoCalculated={isEmiAutoCalculated}
          format={fc}
          now={now}
          initialOnlyPrepay={scheduleOnlyPrepay}
          onClose={() => { setScheduleOpen(false); setScheduleOnlyPrepay(false); }}
          onEdit={handleEmiChange}
          onPaidToggle={handleEmiPaidToggle}
        />
      )}
      {pastOpen && (
        <PastTransactionsSheet
          transactions={constructionTransactions}
          statusLabel={statusLabel}
          format={fc}
          onClose={() => setPastOpen(false)}
          onDownloadPdf={() => { void handlePastPdf(); }}
          onViewPrepayments={openPrepay}
        />
      )}
      {prepayOpen && (
        <PrepaymentsSheet
          rows={prepayRows}
          interestSaved={summary.interestSaved}
          monthsSaved={summary.monthsSaved}
          upfront={homeLoan.prepaymentAmount || 0}
          format={fcLoan}
          formatMonth={formatMonth}
          onClose={() => setPrepayOpen(false)}
          onDownloadPdf={() => { void handlePrepayPdf(); }}
          onOpenSchedule={() => { setPrepayOpen(false); setScheduleOnlyPrepay(true); setScheduleOpen(true); }}
        />
      )}
    </div>
  );
}
