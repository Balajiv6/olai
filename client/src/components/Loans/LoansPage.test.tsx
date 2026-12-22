import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import dayjs from 'dayjs';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import type { AppData, ConstructionTransaction } from '../../types';
import { generateEMISchedule } from '../../utils/emiCalculator';
import { celebrationKey } from '../../utils/loans';

vi.mock('../../context/AppContext', () => ({
  useAppData: vi.fn(),
}));

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ verifyPin: vi.fn(), biometricEnabled: false }) }));

vi.mock('../../utils/currency', () => ({
  formatDate: vi.fn((v: string) => v),
  formatAmountInCurrency: vi.fn((v: number, code: string) => `${code} ${v}`),
}));

vi.mock('../../utils/format', () => ({
  formatDate: vi.fn((v: string | Date) => (v instanceof Date ? dayjs(v).format('D MMM YYYY') : v)),
  formatNumber: vi.fn((v: number) => String(v)),
}));

vi.mock('../../utils/pdfExport', () => ({
  downloadMultiTablePdf: vi.fn(),
  downloadPdf: vi.fn(),
}));

import { useAppData } from '../../context/AppContext';
import { downloadMultiTablePdf } from '../../utils/pdfExport';
import { PrivacyProvider } from '../../context/PrivacyContext';
import LoansPage from './LoansPage';

const start = dayjs().subtract(6, 'month').startOf('month').toISOString();
const closedStart = dayjs().subtract(40, 'month').startOf('month').toISOString();
const schedule = (paidCount = 0, from = start) => generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: from, existingPartClosures: [] })
  .map((e, i) => ({ ...e, paid: i < paidCount }));
const keyOf = (month: string) => month.replace(/\s+/g, '-');

const baseLoan = {
  loanType: 'Home Loan', loanName: 'Home Loan', loanPrincipal: 120000, annualInterestRate: 0.09, loanStartDate: start,
  useCalculatedEMI: true, loanSanctioned: 120000, prepaymentAmount: 0, interestRate: 0.09, loanTenureMonths: 36,
  emiAmount: 3816, propertyLoan: {}, loanRegion: 'Belgium',
};

const tx = (over: Partial<ConstructionTransaction> = {}): ConstructionTransaction => ({ type: 'Contractor payment', amount: 1000, date: '2030-03-10T00:00:00.000Z', status: 'Amount Paid from Loan Amount for Plot', ...over });

const mockData: Partial<AppData> = {
  homeLoan: baseLoan as never,
  loanTransactions: [],
  constructionTransactions: [],
  constructionSummary: {
    amountFromLoanForPlot: 0, extraAmountPaidForPlot: 0, amountFromLoanForConstruction: 0,
    extraAmountFromHand: 0, amountToBePaid: 0, amountAvailableInBank: 0,
    amountFromBelgium: 0, amountNeededInEuro: 0, amountAvailableInBelgium: 0,
    amountAvailableToSend: 0, additionalAmountInEuro: 0, availableInIndiaINR: 0,
  },
  emiSchedule: [],
  actualExpenses: [],
  savingsGoals: [],
  settings: {
    eurToInrRate: 90,
    displayCurrency: 'EUR',
    baseCurrencyCode: 'EUR',
    secondaryCurrencyCode: 'INR',
    appName: 'Test',
    regions: [{ id: 'r1', name: 'Belgium' }, { id: 'r2', name: 'India' }],
    users: [],
    configDropdowns: {
      expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [],
      noteCategories: [], customCostCategories: [], costBuckets: [], benefitTypes: [], familyMembers: [],
    },
  } as never,
};

function Wrapper({ children }: { children: React.ReactNode }) {
  return <MemoryRouter><App>{children}</App></MemoryRouter>;
}

const mockUpdateData = vi.fn().mockResolvedValue(undefined);

function useData(over: Partial<AppData> | null) {
  vi.mocked(useAppData).mockReturnValue({
    data: over === null ? null : ({ ...mockData, ...over } as AppData),
    updateData: mockUpdateData,
    fetchData: vi.fn(), loading: false, error: null, isOffline: false, platform: 'web',
    clearData: vi.fn(), uploadFiles: vi.fn(),
  } as never);
}
const lastUpdate = () => mockUpdateData.mock.calls[mockUpdateData.mock.calls.length - 1][0];
const confirmButtons = () => waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('no confirm'); return el as HTMLElement; });
const confirmDelete = async (user: ReturnType<typeof userEvent.setup>) => user.click(within(await confirmButtons()).getByRole('button', { name: 'Delete' }));
const openMenu = async (user: ReturnType<typeof userEvent.setup>, item: string) => {
  await user.click(screen.getByTestId('loan-more'));
  await user.click(await screen.findByText(item));
};

const closedSchedule = () => schedule(0, closedStart);
const unmountable = () => render(<Wrapper><LoansPage /></Wrapper>);
const setReducedMotion = (reduced: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })) as never;
};

describe('LoansPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setReducedMotion(false);
    useData({ homeLoan: { ...baseLoan, loanPrincipal: 0, loanSanctioned: 0 } as never });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('keeps hook order when the same instance goes from no data to loaded data', () => {
    useData(null);
    const { rerender } = render(<Wrapper><LoansPage /></Wrapper>);
    expect(screen.getByText(/No data loaded/i)).toBeInTheDocument();
    useData({});
    expect(() => rerender(<Wrapper><LoansPage /></Wrapper>)).not.toThrow();
    expect(screen.queryByText(/No data loaded/i)).toBeNull();
  });

  it('shows empty state when data is null', () => {
    useData(null);
    render(<Wrapper><LoansPage /></Wrapper>);
    expect(screen.getByText(/No data loaded/i)).toBeInTheDocument();
  });

  it('shows the skeleton while loading and an error with retry', async () => {
    const fetchData = vi.fn();
    vi.mocked(useAppData).mockReturnValue({ data: null, updateData: mockUpdateData, fetchData, loading: true, error: null } as never);
    const { unmount } = render(<Wrapper><LoansPage /></Wrapper>);
    expect(screen.getByTestId('loan-loading')).toHaveAttribute('aria-busy', 'true');
    unmount();
    vi.mocked(useAppData).mockReturnValue({ data: null, updateData: mockUpdateData, fetchData, loading: false, error: 'boom' } as never);
    render(<Wrapper><LoansPage /></Wrapper>);
    await userEvent.setup().click(screen.getByTestId('error-state-retry'));
    expect(fetchData).toHaveBeenCalled();
  });

  describe('without a loan', () => {
    it('shows an empty state and a single header button that open the calculator', async () => {
      const user = userEvent.setup();
      render(<Wrapper><LoansPage /></Wrapper>);
      expect(screen.getByText('No loan set up yet')).toBeInTheDocument();
      expect(screen.queryByTestId('loan-flow')).not.toBeInTheDocument();
      expect(screen.queryByTestId('loan-past-open')).not.toBeInTheDocument();
      expect(screen.queryByTestId('loan-status-pill')).not.toBeInTheDocument();
      await user.click(screen.getByTestId('empty-state-action'));
      expect(await screen.findByTestId('loan-calc-modal')).toBeInTheDocument();
    });

    it('hides everything when there is no home loan at all', () => {
      useData({ homeLoan: undefined, emiSchedule: [] } as never);
      render(<Wrapper><LoansPage /></Wrapper>);
      expect(screen.queryByTestId('loan-flow')).not.toBeInTheDocument();
      expect(screen.queryByTestId('loan-summary')).not.toBeInTheDocument();
    });

    it('shows validation errors and does not save when generating an empty loan', async () => {
      const user = userEvent.setup();
      render(<Wrapper><LoansPage /></Wrapper>);
      await user.click(screen.getByTestId('loan-calc-open'));
      await user.click(await screen.findByTestId('loan-generate'));
      expect((await screen.findAllByRole('alert')).length).toBeGreaterThan(0);
      expect(mockUpdateData).not.toHaveBeenCalled();
    });
  });

  describe('active loan', () => {
    beforeEach(() => useData({ emiSchedule: schedule(3), constructionTransactions: [tx(), tx({ amount: 99000, type: 'House', date: '2031-01-02T00:00:00.000Z' })] }));

    it('shows the header buttons, status pill, flowing coins, stats, chart and summary', () => {
      unmountable();
      ['loan-past-open', 'loan-schedule-open', 'loan-pdf', 'loan-more'].forEach((id) => expect(screen.getByTestId(id)).toBeInTheDocument());
      expect(screen.getByTestId('loan-status-pill')).toHaveTextContent(/Home Loan - \d+ of 36 months/);
      expect(screen.getByTestId('loan-flow')).toHaveAttribute('data-state', 'active');
      const coins = document.querySelectorAll('.ln-coin').length;
      expect(coins).toBeGreaterThanOrEqual(2);
      expect(coins).toBeLessThanOrEqual(6);
      expect(screen.getByTestId('loan-stat-emi')).toBeInTheDocument();
      expect(screen.getByTestId('loan-stat-paid')).toBeInTheDocument();
      expect(screen.getByTestId('loan-stat-remaining')).toBeInTheDocument();
      expect(screen.getByTestId('loan-emi-chart')).toBeInTheDocument();
      expect(screen.getByTestId('loan-split-readout')).toHaveTextContent(/principal .*interest/);
      expect(screen.getByTestId('loan-summary')).toBeInTheDocument();
      expect(screen.getByTestId('loan-ring')).toBeInTheDocument();
      expect(screen.getByTestId('loan-details-edit')).toBeInTheDocument();
    });

    it('removed everything the user no longer wants', () => {
      unmountable();
      ['fab-add-loan-tx', 'loan-cost-stack', 'loan-transactions', 'loan-arrange', 'loan-part-closures', 'loan-details-card', 'loan-emi-card'].forEach((id) => expect(screen.queryByTestId(id)).not.toBeInTheDocument());
    });

    it('does not celebrate while active', async () => {
      vi.useFakeTimers();
      unmountable();
      await act(async () => { vi.advanceTimersByTime(3500); });
      expect(screen.queryByTestId('loan-celebration')).not.toBeInTheDocument();
      expect(localStorage.getItem('olai.loan.celebrated')).toBeNull();
    });

    it('moves on to the next month without a reload (the clock ticks)', async () => {
      const fake = new Date(2031, 0, 31, 23, 59, 30);
      vi.useFakeTimers({ now: fake });
      const from = dayjs(fake).subtract(6, 'month').startOf('month').toISOString();
      useData({ emiSchedule: schedule(0, from), homeLoan: { ...baseLoan, loanStartDate: from } as never });
      unmountable();
      const paid = () => Number(/(\d+) of 36/.exec(screen.getByTestId('loan-status-pill').textContent || '')?.[1]);
      const before = paid();
      await act(async () => { vi.advanceTimersByTime(61_000); });
      expect(paid()).toBe(before + 1);
    });

    it('opens the schedule from the header', async () => {
      unmountable();
      await userEvent.setup().click(screen.getByTestId('loan-schedule-open'));
      expect(await screen.findByTestId('loan-schedule-modal')).toBeInTheDocument();
    });

    it('opens the calculator from the foot button and from More > Edit loan', async () => {
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-details-edit'));
      expect(await screen.findByTestId('loan-calc-modal')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByTestId('loan-calc-modal')).toBeNull());
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      expect(await screen.findByTestId('loan-calc-modal')).toBeInTheDocument();
    });

    it('hides the split ring when there is no property cost, and shows the facts', () => {
      useData({ emiSchedule: schedule(3), constructionTransactions: [] });
      unmountable();
      expect(screen.queryByTestId('loan-ring')).not.toBeInTheDocument();
      expect(screen.getByTestId('loan-fact-amount')).toBeInTheDocument();
      expect(screen.queryByTestId('loan-fact-cost')).not.toBeInTheDocument();
      expect(screen.queryByTestId('loan-fact-own')).not.toBeInTheDocument();
    });

    it('merges loan and project cost: property cost, loan amount and own money', () => {
      unmountable();
      expect(screen.getByTestId('loan-fact-cost')).toHaveTextContent('100000');
      expect(screen.getByTestId('loan-fact-amount')).toHaveTextContent('120000');
      expect(screen.getByTestId('loan-fact-own')).toHaveTextContent('0');
      expect(screen.getByTestId('loan-fact-end')).toHaveTextContent('Ends on');
    });

    it('exports the full record from the header PDF button', async () => {
      unmountable();
      await userEvent.setup().click(screen.getByTestId('loan-pdf'));
      await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalledTimes(1));
      const arg = vi.mocked(downloadMultiTablePdf).mock.calls[0][0];
      expect(arg.tables.map((x) => x.title)).toEqual(expect.arrayContaining(['Loan Overview', 'Cost Breakdown', 'Transaction History']));
      arg.tables.forEach((tbl) => tbl.columns.forEach((c) => (tbl.data as never[]).forEach((row) => c.render?.((row as never)[c.dataIndex as never], row as never, 0))));
    });

    it('the PDF carries real amounts even while privacy mode masks the screen', async () => {
      render(<Wrapper><PrivacyProvider><LoansPage /></PrivacyProvider></Wrapper>);
      expect(screen.getByTestId('loan-fact-amount').textContent).toContain('\u2022\u2022\u2022\u2022');
      await userEvent.setup().click(screen.getByTestId('loan-pdf'));
      await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalledTimes(1));
      const arg = vi.mocked(downloadMultiTablePdf).mock.calls[0][0];
      const cells = arg.tables.flatMap((tbl) => tbl.columns.flatMap((c) => (tbl.data as never[]).map((row) => String(c.render ? c.render((row as never)[c.dataIndex as never], row as never, 0) : (row as never)[c.dataIndex as never]))));
      expect(cells.some((v) => v.includes('120000'))).toBe(true);
      expect(cells.some((v) => v.includes('\u2022'))).toBe(false);
    });

    it('survives a failing export', async () => {
      vi.mocked(downloadMultiTablePdf).mockRejectedValueOnce(new Error('boom'));
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      unmountable();
      await userEvent.setup().click(screen.getByTestId('loan-pdf'));
      await waitFor(() => expect(err).toHaveBeenCalled());
      err.mockRestore();
    });
  });

  describe('closed loan', () => {
    beforeEach(() => useData({ emiSchedule: closedSchedule(), homeLoan: { ...baseLoan, loanStartDate: closedStart } as never }));

    it('shows the fully paid hero with the closed stats, no coins, no edit button', () => {
      unmountable();
      expect(screen.getByTestId('loan-flow')).toHaveAttribute('data-state', 'closed');
      expect(screen.getByText('Loan fully paid', { selector: 'h2' })).toBeInTheDocument();
      expect(screen.getByTestId('loan-status-pill')).toHaveTextContent(/Home Loan - Closed /);
      ['loan-stat-paid', 'loan-stat-closed', 'loan-stat-interest'].forEach((id) => expect(screen.getByTestId(id)).toBeInTheDocument());
      expect(screen.queryByTestId('loan-stat-emi')).not.toBeInTheDocument();
      expect(document.querySelectorAll('.ln-coin')).toHaveLength(0);
      expect(screen.queryByTestId('loan-details-edit')).not.toBeInTheDocument();
      expect(screen.getByTestId('loan-fact-end')).toHaveTextContent('Closed on');
      expect(screen.getByTestId('loan-past-open')).toBeInTheDocument();
    });

    it('celebrates once: confetti runs, the key is stored and a remount stays quiet', async () => {
      vi.useFakeTimers();
      const first = unmountable();
      expect(screen.queryByTestId('loan-celebration')).not.toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(700); });
      expect(screen.getByTestId('loan-celebration').children).toHaveLength(16);
      expect(localStorage.getItem('olai.loan.celebrated')).toBeNull();
      await act(async () => { vi.advanceTimersByTime(2000); });
      expect(screen.queryByTestId('loan-celebration')).not.toBeInTheDocument();
      const stored = JSON.parse(localStorage.getItem('olai.loan.celebrated') || '[]');
      expect(stored).toEqual([celebrationKey({ ...baseLoan, loanStartDate: closedStart } as never)]);
      first.unmount();
      unmountable();
      await act(async () => { vi.advanceTimersByTime(4000); });
      expect(screen.queryByTestId('loan-celebration')).not.toBeInTheDocument();
    });

    it('under reduced motion renders no coins or confetti but still records the celebration', async () => {
      setReducedMotion(true);
      vi.useFakeTimers();
      unmountable();
      await act(async () => { vi.advanceTimersByTime(3000); });
      expect(screen.queryByTestId('loan-celebration')).not.toBeInTheDocument();
      expect(document.querySelectorAll('.ln-coin, circle animateMotion')).toHaveLength(0);
      expect(JSON.parse(localStorage.getItem('olai.loan.celebrated') || '[]')).toHaveLength(1);
    });

    it('tolerates unavailable storage', async () => {
      vi.useFakeTimers();
      const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
      const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
      unmountable();
      await act(async () => { vi.advanceTimersByTime(3000); });
      expect(screen.getByTestId('loan-flow')).toBeInTheDocument();
      get.mockRestore(); set.mockRestore();
    });
  });

  describe('closedOn override', () => {
    it('shows an unfinished loan as closed in the chosen month', () => {
      useData({ emiSchedule: schedule(), homeLoan: { ...baseLoan, closedOn: dayjs().format('YYYY-MM') } as never });
      unmountable();
      expect(screen.getByTestId('loan-flow')).toHaveAttribute('data-state', 'closed');
      expect(screen.getByTestId('loan-status-pill')).toHaveTextContent(`Closed ${dayjs().format('MMM YYYY')}`);
    });

    it('saves the month chosen in the Edit loan pop-up, and clears it when the loan type changes', async () => {
      useData({ emiSchedule: schedule(), homeLoan: { ...baseLoan, closedOn: '2031-05' } as never });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      expect(await screen.findByLabelText('Mark as closed in')).toHaveValue('2031-05');
      await user.click(screen.getByTestId('loan-generate'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastUpdate().homeLoan.closedOn).toBe('2031-05');
    });

    it('removes closedOn on save when the field is empty', async () => {
      useData({ emiSchedule: schedule(), homeLoan: { ...baseLoan } as never });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      await user.click(await screen.findByTestId('loan-generate'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect('closedOn' in lastUpdate().homeLoan).toBe(false);
    });
  });

  describe('past transactions sheet', () => {
    const txs = [
      tx({ type: 'Plot', amount: 100, date: '2030-03-10T00:00:00.000Z' }),
      tx({ type: 'House', amount: 400, date: '2031-05-10T00:00:00.000Z' }),
      tx({ type: 'Plot', amount: 50, date: '2031-06-10T00:00:00.000Z' }),
      tx({ type: 'Interior', amount: 25, date: 'Yet to Pay', status: 'Yet to be paid' }),
    ];
    beforeEach(() => useData({ emiSchedule: closedSchedule(), homeLoan: { ...baseLoan, loanStartDate: closedStart } as never, constructionTransactions: txs }));

    it('groups by year, then by type, with totals, read-only', async () => {
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-past-open'));
      const modal = await screen.findByTestId('loan-past-modal');
      expect(within(modal).getByText('4 transactions, INR 575')).toBeInTheDocument();
      expect(within(modal).getByTestId('loan-past-group-2031')).toHaveTextContent('INR 450');
      expect(within(modal).getByTestId('loan-past-group-2030')).toHaveTextContent('INR 100');
      expect(within(modal).getByTestId('loan-past-group-none')).toHaveTextContent('INR 25');
      expect(within(modal).getByTestId('loan-past-row-3')).toHaveTextContent('Yet to be paid');
      await user.click(within(modal).getByTestId('loan-past-tab-type'));
      expect(within(modal).getByTestId('loan-past-group-House')).toHaveTextContent('INR 400');
      expect(within(modal).getByTestId('loan-past-group-Plot')).toHaveTextContent('INR 150');
      const buttons = within(modal).getAllByRole('button').map((b) => b.getAttribute('data-testid') || b.getAttribute('aria-label') || b.textContent);
      expect(buttons.filter((b) => /edit|delete|add/i.test(String(b)))).toEqual([]);
      expect(within(modal).getAllByRole('listitem').every((li) => li.querySelector('button') === null)).toBe(true);
    });

    it('downloads one table with a subtotal row per group', async () => {
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-past-open'));
      await user.click(await screen.findByTestId('loan-past-pdf'));
      await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalledTimes(1));
      const arg = vi.mocked(downloadMultiTablePdf).mock.calls[0][0];
      expect(arg.filename).toMatch(/^Loan_Transactions_/);
      expect(arg.tables).toHaveLength(1);
      const data = arg.tables[0].data as { type: string; amount: number }[];
      expect(data).toHaveLength(4 + 3);
      expect(data.filter((r) => /\(\d+\)$/.test(r.type)).map((r) => r.amount)).toEqual([450, 100, 25]);
      arg.tables[0].columns.forEach((c) => (arg.tables[0].data as never[]).forEach((row) => c.render?.((row as never)[c.dataIndex as never], row as never, 0)));
    });

    it('reports a failing past-transactions export', async () => {
      vi.mocked(downloadMultiTablePdf).mockRejectedValueOnce(new Error('boom'));
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-past-open'));
      await user.click(await screen.findByTestId('loan-past-pdf'));
      await waitFor(() => expect(err).toHaveBeenCalled());
      err.mockRestore();
    });

    it('shows an empty state and a disabled PDF button without transactions', async () => {
      useData({ emiSchedule: closedSchedule(), homeLoan: { ...baseLoan, loanStartDate: closedStart } as never, constructionTransactions: [] });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-past-open'));
      const modal = await screen.findByTestId('loan-past-modal');
      expect(within(modal).getByText('No transactions recorded.')).toBeInTheDocument();
      expect(within(modal).getByTestId('loan-past-pdf')).toBeDisabled();
    });

    it('closes with the close button', async () => {
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-past-open'));
      const modal = await screen.findByTestId('loan-past-modal');
      await user.click(within(modal).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByTestId('loan-past-modal')).toBeNull());
    });
  });

  describe('calculator pop-up', () => {
    it('generates the schedule from the entered values, keeping paid months, and closes', async () => {
      useData({ emiSchedule: schedule(2) });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      const principal = await screen.findByLabelText(/Principal Amount/);
      await user.clear(principal);
      await user.type(principal, '90000');
      await user.click(screen.getByTestId('loan-generate'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      const u = lastUpdate();
      expect(u.homeLoan).toMatchObject({ loanPrincipal: 90000, loanTenureMonths: 36, useCalculatedEMI: true });
      expect(u.emiSchedule).toHaveLength(36);
      expect(u.emiSchedule.filter((e: { paid: boolean }) => e.paid)).toHaveLength(2);
      expect(u.homeLoan.loanProfiles['Home Loan'].loanPrincipal).toBe(90000);
      await waitFor(() => expect(screen.queryByTestId('loan-calc-modal')).toBeNull());
    });

    it('edits rate, tenure and region before generating', async () => {
      useData({ emiSchedule: schedule() });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      const rate = await screen.findByLabelText('Annual Interest Rate (%)');
      fireEvent.change(rate, { target: { value: '7.5' } });
      const tenure = screen.getByLabelText('Tenure (Months)');
      await user.clear(tenure); await user.type(tenure, '48');
      fireEvent.mouseDown(screen.getByLabelText('Region'));
      await user.click(await screen.findByTitle('India'));
      await user.click(screen.getByTestId('loan-generate'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastUpdate().homeLoan).toMatchObject({ annualInterestRate: 0.075, loanTenureMonths: 48, loanRegion: 'India' });
    });

    it('switches loan type, stores the current loan as a profile and drops closedOn', async () => {
      useData({ emiSchedule: schedule(), homeLoan: { ...baseLoan, closedOn: '2031-05' } as never });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      fireEvent.mouseDown(await screen.findByLabelText('Loan type'));
      await user.click(await screen.findByTitle('Car Loan'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      const u = lastUpdate();
      expect(u.homeLoan.loanType).toBe('Car Loan');
      expect(u.homeLoan.loanProfiles['Home Loan'].loanPrincipal).toBe(120000);
      expect('closedOn' in u.homeLoan).toBe(false);
      expect(u.emiSchedule).toEqual([]);
    });

    it('restores a stored profile when switching back to it', async () => {
      const profile = { loanType: 'Car Loan', loanPrincipal: 5000, annualInterestRate: 0.05, loanTenureMonths: 12, loanStartDate: start, prepaymentAmount: 0, loanRegion: 'India', emiInRupees: 430, emiSchedule: schedule().slice(0, 12) };
      useData({ emiSchedule: schedule(), homeLoan: { ...baseLoan, loanProfiles: { 'Car Loan': profile } } as never });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-calc-open'));
      fireEvent.mouseDown(await screen.findByLabelText('Loan type'));
      await user.click(await screen.findByTitle('Car Loan'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastUpdate().homeLoan).toMatchObject({ loanType: 'Car Loan', loanPrincipal: 5000, emiAmount: 430 });
      expect(lastUpdate().emiSchedule).toHaveLength(12);
    });
  });

  describe('prepayments (design spec 20.B)', () => {
    // a past prepayment (made) and a future one (planned), relative to today
    const withPrepayments = () => {
      const first = dayjs(start);
      const made = first.add(2, 'month').format('MMM YYYY');
      const planned = first.add(9, 'month').format('MMM YYYY');
      return {
        made, planned,
        schedule: generateEMISchedule({
          principal: 120000, annualInterestRate: 0.09, tenureMonths: 36, startDate: start,
          existingPartClosures: [{ month: made, amount: 20000 }, { month: planned, amount: 10000 }],
        }),
      };
    };

    it('card is titled "Property and loan" with the Loan and Property groups', () => {
      useData({ emiSchedule: schedule(3), constructionTransactions: [tx()] });
      unmountable();
      expect(screen.getByRole('heading', { level: 2, name: 'Property and loan' })).toBeInTheDocument();
      expect(screen.getByTestId('loan-group-loan')).toContainElement(screen.getByTestId('loan-fact-outstanding'));
      expect(screen.getByTestId('loan-group-property')).toContainElement(screen.getByTestId('loan-ring'));
    });

    it('the flow reads home -> bank with the bank label and the "You pay" chip', () => {
      useData({ emiSchedule: schedule(3) });
      unmountable();
      expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('Bank');
      expect(screen.getByTestId('loan-flow-home-label')).toHaveTextContent('Home Loan');
      expect(screen.getByTestId('loan-flow-chip')).toHaveTextContent(/You pay .* \/ month/);
    });

    it('opens the prepayments sheet from More, from the summary link and from the chart link', async () => {
      const { schedule: s } = withPrepayments();
      useData({ emiSchedule: s, constructionTransactions: [tx()] });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-prepay-open'));
      const sheet = await screen.findByTestId('loan-prepay-modal');
      expect(within(sheet).getByTestId('loan-prepay-row-0')).toHaveTextContent('Made');
      expect(within(sheet).getByTestId('loan-prepay-row-1')).toHaveTextContent('Planned');
      await user.click(within(sheet).getByTestId('loan-prepay-modal-close'));
      await waitFor(() => expect(screen.queryByTestId('loan-prepay-modal')).toBeNull());
      await user.click(screen.getByTestId('loan-prepay-link-summary'));
      expect(await screen.findByTestId('loan-prepay-modal')).toBeInTheDocument();
      await user.click(screen.getByTestId('loan-prepay-modal-close'));
      await waitFor(() => expect(screen.queryByTestId('loan-prepay-modal')).toBeNull());
      await user.click(screen.getByTestId('loan-prepay-link-chart'));
      expect(await screen.findByTestId('loan-prepay-modal')).toBeInTheDocument();
    });

    it('draws made and planned pins on the chart', () => {
      useData({ emiSchedule: withPrepayments().schedule });
      unmountable();
      expect(screen.getByTestId('loan-legend-made')).toBeInTheDocument();
      expect(screen.getByTestId('loan-legend-planned')).toBeInTheDocument();
      expect(screen.getByTestId('loan-prepay-marks')).toBeInTheDocument();
    });

    it('the prepayments sheet opens even without prepayments and explains how to add one', async () => {
      useData({ emiSchedule: schedule(3) });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-prepay-open'));
      const sheet = await screen.findByTestId('loan-prepay-modal');
      expect(within(sheet).getByText('No prepayments yet.')).toBeInTheDocument();
      expect(within(sheet).getByTestId('loan-prepay-pdf')).toBeDisabled();
      expect(screen.queryByTestId('loan-prepay-link-summary')).toBeNull();
    });

    it('past transactions links to prepayments (swaps the sheets)', async () => {
      useData({ emiSchedule: withPrepayments().schedule, constructionTransactions: [tx()] });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-past-open'));
      expect(await screen.findByTestId('loan-past-note')).toHaveTextContent('Payments to the bank');
      await user.click(screen.getByTestId('loan-past-to-prepay'));
      expect(await screen.findByTestId('loan-prepay-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('loan-past-modal')).toBeNull();
    });

    it('"Open in schedule" opens the schedule with only the prepayment rows', async () => {
      const { schedule: s } = withPrepayments();
      useData({ emiSchedule: s });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-prepay-open'));
      await user.click(await screen.findByTestId('loan-prepay-to-schedule'));
      const modal = await screen.findByTestId('loan-schedule-modal');
      expect(screen.queryByTestId('loan-prepay-modal')).toBeNull();
      expect(screen.getByTestId('sched-prepay-only')).toBeChecked();
      expect(within(modal).getAllByRole('row').filter((r) => r.classList.contains('ln-prepay-row'))).toHaveLength(2);
      expect(within(modal).queryByTestId(`emi-paid-${keyOf(s[0].month)}`)).toBeNull();
    });

    it('downloads the Prepayments table with a total row from the sheet', async () => {
      useData({ emiSchedule: withPrepayments().schedule });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-prepay-open'));
      await user.click(await screen.findByTestId('loan-prepay-pdf'));
      await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalledTimes(1));
      const arg = vi.mocked(downloadMultiTablePdf).mock.calls[0][0];
      expect(arg.filename).toMatch(/^Loan_Prepayments_/);
      expect(arg.tables).toHaveLength(1);
      expect(arg.tables[0].title).toBe('Prepayments');
      const data = arg.tables[0].data as Record<string, string>[];
      expect(data).toHaveLength(3); // 2 prepayments + total
      expect(data[0].status).toBe('Made');
      expect(data[1].status).toBe('Planned');
      expect(data[2].date).toContain('Total');
    });

    it('reports a failing prepayments export', async () => {
      useData({ emiSchedule: withPrepayments().schedule });
      vi.mocked(downloadMultiTablePdf).mockRejectedValueOnce(new Error('boom'));
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-more'));
      await user.click(await screen.findByTestId('loan-prepay-open'));
      await user.click(await screen.findByTestId('loan-prepay-pdf'));
      await waitFor(() => expect(err).toHaveBeenCalled());
      err.mockRestore();
    });

    it('the header PDF titles the table "Prepayments" and keeps the prepayment months in the schedule table', async () => {
      const { schedule: s, planned } = withPrepayments();
      useData({ emiSchedule: s });
      unmountable();
      await userEvent.setup().click(screen.getByTestId('loan-pdf'));
      await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalledTimes(1));
      const tables = vi.mocked(downloadMultiTablePdf).mock.calls[0][0].tables;
      expect(tables.map((x) => x.title)).toContain('Prepayments');
      expect(tables.map((x) => x.title)).not.toContain('Part Closures');
      const sched = tables.find((x) => x.title === 'EMI Schedule (Summary)')!;
      const rows = sched.data as Record<string, string>[];
      expect(rows.some((r) => r.month === 'Prepayment')).toBe(true);
      expect(rows.filter((r) => r.month === 'Prepayment')).toHaveLength(2);
      expect(rows.some((r) => String(r.month).includes(planned.slice(0, 3)))).toBe(true);
    });

    it('the schedule shows a separate Prepayment row under its month, and an edit there still saves', async () => {
      const { schedule: s, made } = withPrepayments();
      useData({ emiSchedule: s });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-schedule-open'));
      const modal = await screen.findByTestId('loan-schedule-modal');
      expect(within(modal).getByTestId(`emi-${keyOf(made)}-prepay-tag`)).toHaveTextContent('Prepayment');
      expect(within(modal).getAllByTestId(`emi-${keyOf(made)}-partClosure`)).toHaveLength(1);
      expect(within(modal).getByRole('columnheader', { name: 'Prepayment' })).toBeInTheDocument();
      await user.click(within(modal).getByTestId(`emi-${keyOf(made)}-partClosure`));
      const input = await within(modal).findByTestId(`emi-${keyOf(made)}-partClosure-input`);
      await user.clear(input);
      await user.type(input, '0{enter}');
      await waitFor(() => expect(lastUpdate().emiSchedule.find((e: { month: string }) => e.month === made).partClosure).toBe(0));
    });
  });

  describe('schedule edits', () => {
    it('toggles a paid month and recalculates after a part closure', async () => {
      useData({ emiSchedule: schedule() });
      const user = userEvent.setup();
      unmountable();
      await user.click(screen.getByTestId('loan-schedule-open'));
      const month = schedule()[1].month;
      await user.click(await screen.findByTestId(`emi-paid-${keyOf(month)}`));
      expect(lastUpdate().emiSchedule[1].paid).toBe(true);
      await user.click(screen.getByTestId(`emi-${keyOf(month)}-partClosure`));
      const input = await screen.findByTestId(`emi-${keyOf(month)}-partClosure-input`);
      await user.type(input, '5000{enter}');
      await waitFor(() => expect(lastUpdate().emiSchedule[1].partClosure).toBe(5000));
    });
  });

  describe('legacy part-closure migration', () => {
    it('moves part closures from the personal loan profile into the home loan', async () => {
      const personal = schedule().map((e, i) => (i === 4 ? { ...e, partClosure: 2500 } : e));
      useData({ emiSchedule: schedule(), homeLoan: { ...baseLoan, loanProfiles: { 'Personal Loan': { emiSchedule: personal } } } as never });
      unmountable();
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      const u = lastUpdate();
      expect(u.homeLoan.loanProfiles['Home Loan'].emiSchedule[4].partClosure).toBe(2500);
      expect(u.homeLoan.loanProfiles['Personal Loan'].emiSchedule[4].partClosure).toBeNull();
      expect(u.emiSchedule[4].partClosure).toBe(2500);
    });
  });
});
