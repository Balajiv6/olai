import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import type { AppData } from '../../types';
import '../../i18n';

vi.mock('../../context/AppContext', () => ({
  useAppData: vi.fn(),
}));

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));

vi.mock('../../utils/currency', () => ({
  formatMoney: vi.fn((v: number) => `C${Math.round(v * 100) / 100}`),
}));

vi.mock('./expensesPdf', () => ({
  exportMonthlyPdf: vi.fn().mockResolvedValue(undefined),
  exportAllExpensesPdf: vi.fn().mockResolvedValue(undefined),
}));

import { useAppData } from '../../context/AppContext';
import { useResponsive } from '../../hooks/useResponsive';
import { exportMonthlyPdf, exportAllExpensesPdf } from './expensesPdf';
import ExpensesPage from './ExpensesPage';

const monthKey = dayjs().format('MMMM YYYY');
const prevKey = dayjs().subtract(1, 'month').format('MMMM YYYY');

const buildData = (): Partial<AppData> => ({
  income: [{ name: 'Main Salary', salary: 4000, benefits: [{ type: 'Food Card', amount: 150 }] }],
  totalIncome: 4150,
  expenses: [
    { name: 'Rent', amounts: { default: 1200 }, source: 'salary' },
    { name: 'Groceries', amounts: { default: 300 }, source: 'foodCard' },
    { name: 'Transport', amounts: { default: 100 }, source: 'both' },
    // was a secondary-region item (5000 at a rate of 100) before the euro-only change
    { name: 'Temple', amounts: { default: 50 }, source: 'salary' },
  ],
  actualExpenses: [
    { name: 'Rent', planned: 1200, actual: 1300, month: monthKey },
    { name: 'Groceries', planned: 300, actual: 280, month: monthKey },
    { name: 'Transport', planned: 100, actual: 100, month: monthKey },
    { name: 'Rent', planned: 1200, actual: 1, month: 'January 1999' },
  ],
  settings: {
    displayCurrency: 'EUR',
    baseCurrencyCode: 'EUR',
    appName: 'Test App',
    regions: [{ id: 'r1', name: 'Belgium' }],
    users: [],
    configDropdowns: {
      expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [],
      noteCategories: [], customCostCategories: [], benefitTypes: ['Food Card', 'Transport'], familyMembers: [],
    },
  } as AppData['settings'],
});

const mockUpdateData = vi.fn().mockResolvedValue(undefined);
const mockFetchData = vi.fn();

const setCtx = (over: Record<string, unknown> = {}, data: Partial<AppData> | null = buildData()) => {
  vi.mocked(useAppData).mockReturnValue({
    data: data as AppData | null,
    updateData: mockUpdateData,
    fetchData: mockFetchData,
    loading: false,
    error: null,
    isOffline: false,
    platform: 'web',
    clearData: vi.fn(),
    uploadFiles: vi.fn(),
    ...over,
  } as any);
};

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}{loc.search}</div>;
}
const renderPage = (url = '/expenses') => render(<MemoryRouter initialEntries={[url]}><App><ExpensesPage /><Probe /></App></MemoryRouter>);
const lastPatch = () => mockUpdateData.mock.calls[mockUpdateData.mock.calls.length - 1][0];
const label = () => screen.getByTestId('month-label');
const confirmOk = () => waitFor(() => {
  const b = document.querySelector('.ant-modal-confirm-btns .ant-btn-dangerous') as HTMLElement | null;
  if (!b) throw new Error('no confirm');
  return b;
});
const desktop = { isMobile: false, isTablet: false, isDesktop: true, width: 1024 };

describe('ExpensesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.mocked(useResponsive).mockReturnValue(desktop);
    // The Overdue status depends on today vs the due day (10): pin the clock to 20th so it is deterministic.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 20, 12, 0, 0));
    setCtx();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('states', () => {
    it('shows an empty message when there is no data', () => {
      setCtx({}, null);
      renderPage();
      expect(screen.getByText('No data loaded.')).toBeInTheDocument();
    });

    it('shows the loading skeleton while loading', () => {
      setCtx({ loading: true }, null);
      renderPage();
      expect(screen.getByTestId('expenses-loading')).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.queryByTestId('expenses-page')).toBeNull();
    });

    it('shows an error with retry', async () => {
      setCtx({ error: 'boom' }, null);
      renderPage();
      expect(screen.getByText('Could not load your expenses.')).toBeInTheDocument();
      await userEvent.click(screen.getByTestId('error-state-retry'));
      expect(mockFetchData).toHaveBeenCalled();
    });

    it('shows an empty state with an add action when nothing is planned', async () => {
      setCtx({}, { ...buildData(), expenses: [] });
      renderPage();
      expect(screen.getByText('No expenses this month')).toBeInTheDocument();
      expect(screen.queryByTestId('expense-card-Rent')).toBeNull();
      await userEvent.click(screen.getByTestId('empty-state-action'));
      expect(screen.getByTestId('expense-modal')).toBeInTheDocument();
    });

    it('without income the hero asks for it and offers an add button', async () => {
      setCtx({}, { ...buildData(), income: [] });
      renderPage();
      expect(screen.getByText('Add income to see what is left')).toBeInTheDocument();
      expect(screen.getByTestId('hero-income')).toHaveTextContent('–');
      expect(screen.queryByTestId('hero-saved')).toBeNull();
      await userEvent.click(screen.getByTestId('income-empty-add'));
      expect(screen.getByTestId('income-modal')).toBeInTheDocument();
    });

    it('renders no table and none of the removed widgets', () => {
      renderPage();
      expect(document.querySelector('table')).toBeNull();
      expect(screen.getByTestId('expenses-page')).toBeInTheDocument();
      expect(screen.queryByTestId('fab-add-expense')).toBeNull();
      expect(screen.queryByTestId('expenses-spend')).toBeNull();
      expect(screen.queryByTestId('expenses-ranked')).toBeNull();
    });
  });

  describe('month navigation', () => {
    it('starts on the current month and has no "This month" button', () => {
      renderPage();
      expect(label()).toHaveTextContent(dayjs().format('MMMM YYYY'));
      expect(screen.queryByTestId('month-today')).toBeNull();
    });

    it('goes to the previous and next month and back with "This month"', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-prev'));
      expect(label()).toHaveTextContent(prevKey);
      expect(screen.getByTestId('month-today')).toBeInTheDocument();
      await user.click(screen.getByTestId('month-prev'));
      expect(label()).toHaveTextContent(dayjs().subtract(2, 'month').format('MMMM YYYY'));
      await user.click(screen.getByTestId('month-today'));
      expect(label()).toHaveTextContent(dayjs().format('MMMM YYYY'));
      expect(screen.queryByTestId('month-today')).toBeNull();
      await user.click(screen.getByTestId('month-next'));
      expect(label()).toHaveTextContent(dayjs().add(1, 'month').format('MMMM YYYY'));
    });

    it('rolls the year backwards from January and forwards from December', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 0, 15));
      const user = userEvent.setup();
      const first = renderPage();
      expect(label()).toHaveTextContent('January 2026');
      await user.click(screen.getByTestId('month-prev'));
      expect(label()).toHaveTextContent('December 2025');
      expect(screen.getByTestId('strip-month-2025-12')).toHaveAttribute('aria-current', 'true');
      await user.click(screen.getByTestId('month-next'));
      expect(label()).toHaveTextContent('January 2026');
      first.unmount();

      vi.setSystemTime(new Date(2026, 11, 15));
      renderPage();
      await user.click(screen.getByTestId('month-next'));
      expect(label()).toHaveTextContent('January 2027');
      // The history strip only covers past months and this one, so the future month is not in it.
      expect(screen.queryByTestId('strip-month-2027-01')).toBeNull();
    });

    it('stops 12 months after today', async () => {
      const user = userEvent.setup();
      renderPage();
      for (let i = 0; i < 12; i++) await user.click(screen.getByTestId('month-next'));
      expect(label()).toHaveTextContent(dayjs().add(12, 'month').format('MMMM YYYY'));
      expect(screen.getByTestId('month-next')).toBeDisabled();
    });

    it('opens the month picker behind the pill and picks a month', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(label());
      const cell = await waitFor(() => {
        const c = document.querySelector(`td[title="${dayjs().year()}-01"]`) as HTMLElement | null;
        if (!c) throw new Error('no cell');
        return c;
      });
      await user.click(cell);
      await waitFor(() => expect(label()).toHaveTextContent(`January ${dayjs().year()}`));
    });

    it('uses the settings locale for the month label', () => {
      const d = buildData();
      d.settings = { ...d.settings!, locale: 'fr' } as AppData['settings'];
      setCtx({}, d);
      renderPage();
      expect(label()).toHaveTextContent(new Intl.DateTimeFormat('fr', { month: 'long', year: 'numeric' }).format(new Date()));
    });

    it('keeps the compact pill (no "This month") in the sticky mobile header', async () => {
      vi.mocked(useResponsive).mockReturnValue({ isMobile: true, isTablet: true, isDesktop: false, width: 390 });
      const original = window.scrollY;
      Object.defineProperty(window, 'scrollY', { value: 200, configurable: true });
      try {
        const user = userEvent.setup();
        renderPage();
        expect(screen.getByTestId('expenses-header')).toHaveClass('is-stuck');
        await user.click(screen.getByTestId('month-prev'));
        expect(screen.queryByTestId('month-today')).toBeNull();
      } finally {
        Object.defineProperty(window, 'scrollY', { value: original, configurable: true });
      }
    });
  });

  describe('planned, actual and difference', () => {
    it('shows the month in five numbers for a month with actuals', () => {
      renderPage();
      // planned 1200+300+100+5000/100, actual 1300+280+100 (Temple not entered)
      expect(screen.getByTestId('expenses-stat-planned')).toHaveTextContent('C1650');
      expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('C1680');
      expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Over plan by C30');
      expect(screen.getByTestId('hero-income')).toHaveTextContent('C4150');
      expect(screen.getByTestId('hero-saved')).toHaveTextContent('C2470');
      expect(screen.getByText('Based on actuals')).toBeInTheDocument();
      expect(screen.queryByTestId('expenses-list-hint')).toBeNull();
    });

    it('shows "Under plan by" and the money left for a month under plan', () => {
      setCtx({}, { ...buildData(), actualExpenses: [{ name: 'Rent', planned: 1200, actual: 10, month: monthKey }] });
      renderPage();
      expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('C10');
      expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Under plan by C1640');
      expect(screen.getByTestId('hero-saved')).toHaveTextContent('C4140');
    });

    it('says "Short by" when the actuals exceed income', () => {
      setCtx({}, { ...buildData(), actualExpenses: [{ name: 'Rent', planned: 1200, actual: 5000, month: monthKey }] });
      renderPage();
      expect(screen.getByText('Short by')).toBeInTheDocument();
      expect(screen.getByTestId('hero-saved')).toHaveTextContent('C850');
    });

    it('a past month without actuals is "Planned only" with the plan as spend', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-prev'));
      expect(screen.getByTestId('expenses-stat-planned')).toHaveTextContent('C1650');
      expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('–');
      expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('Not entered');
      expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Planned only');
      expect(screen.getByText('Based on plan (no actuals yet)')).toBeInTheDocument();
      // spent falls back to the plan: 4150 - 1650
      expect(screen.getByTestId('hero-saved')).toHaveTextContent('C2500');
      expect(screen.getByTestId('expenses-list-hint')).toHaveTextContent(`No actuals entered for ${prevKey} yet`);
      expect(screen.getByTestId('expense-card-Rent')).toHaveTextContent('Overdue');
      expect(screen.getByTestId('expense-card-Rent')).toHaveAttribute('data-status', 'overdue');
    });

    it('a future month is plan-only with the future hint', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-next'));
      expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Planned only');
      expect(screen.getByTestId('expenses-list-hint')).toHaveTextContent('Future month: plan only.');
    });

    it('each month uses its own actuals', async () => {
      const d = buildData();
      d.actualExpenses = [...d.actualExpenses!, { name: 'Rent', planned: 1200, actual: 1100, month: prevKey }];
      setCtx({}, d);
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-prev'));
      expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('C1100');
      expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Under plan by C550');
      expect(screen.getByTestId('hero-saved')).toHaveTextContent('C3050');
      expect(screen.getByTestId('expense-card-Rent')).toHaveTextContent('Under by C100');
      await user.click(screen.getByTestId('month-today'));
      expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('C1680');
    });
  });

  describe('spending history strip', () => {
    it('shows 12 months ending this month with the current one selected', () => {
      renderPage();
      const items = screen.getAllByTestId(/^strip-month-\d{4}-\d{2}$/);
      expect(items).toHaveLength(12);
      expect(items[11]).toHaveAttribute('data-testid', `strip-month-${dayjs().format('YYYY-MM')}`);
      expect(items[0]).toHaveAttribute('data-testid', `strip-month-${dayjs().subtract(11, 'month').format('YYYY-MM')}`);
      expect(items[11]).toHaveAttribute('aria-current', 'true');
      expect(items[11].getAttribute('aria-label')).toMatch(/over plan/);
      expect(items[11]).toHaveAttribute('data-status', 'over');
      expect(items[10].getAttribute('aria-label')).toMatch(/no spending entered/);
      expect(items[10]).toHaveAttribute('data-status', 'nodata');
      expect(screen.getByTestId('history-summary')).toHaveTextContent('1 of 1 tracked months over plan');
    });

    it('selecting a month in the strip changes the page month', async () => {
      const user = userEvent.setup();
      renderPage();
      const iso = dayjs().subtract(3, 'month').format('YYYY-MM');
      await user.click(screen.getByTestId(`strip-month-${iso}`));
      expect(label()).toHaveTextContent(dayjs().subtract(3, 'month').format('MMMM YYYY'));
      expect(screen.getByTestId(`strip-month-${iso}`)).toHaveAttribute('aria-current', 'true');
      expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Planned only');
    });

    it('never shows future months: moving ahead keeps the same 12 past months with none selected', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-next'));
      const items = screen.getAllByTestId(/^strip-month-\d{4}-\d{2}$/);
      expect(items).toHaveLength(12);
      expect(items[11]).toHaveAttribute('data-testid', `strip-month-${dayjs().format('YYYY-MM')}`);
      expect(items.some((i) => i.getAttribute('aria-current') === 'true')).toBe(false);
    });
  });

  describe('category list', () => {
    it('lists groups worst first, rows worst first inside, with Over by, Under by, On track and Overdue', () => {
      const d = buildData();
      // Rent, Groceries, Transport in Monthly; Temple in Support. Today is the 20th, after the due day.
      d.expenses = d.expenses!.map((e) => ({ ...e, groupId: e.name === 'Temple' ? 'support' : 'monthly' }));
      setCtx({}, d);
      renderPage();
      expect(screen.getByTestId('group-support')).toHaveAttribute('data-status', 'overdue');
      expect(screen.getByTestId('group-monthly')).toHaveAttribute('data-status', 'over');
      const groupOrder = screen.getAllByTestId(/^group-(monthly|support)$/).map((g) => g.getAttribute('data-testid'));
      expect(groupOrder).toEqual(['group-support', 'group-monthly']);
      const rows = screen.getAllByTestId(/^expense-card-[A-Za-z]+$/);
      expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual(['expense-card-Temple', 'expense-card-Rent', 'expense-card-Groceries', 'expense-card-Transport']);
      expect(rows[0]).toHaveTextContent('Overdue');
      expect(rows[0]).toHaveAttribute('data-status', 'overdue');
      expect(rows[1]).toHaveTextContent('Over by C100');
      expect(rows[1]).toHaveAttribute('data-status', 'over');
      expect(rows[2]).toHaveTextContent('Under by C20');
      expect(rows[2]).toHaveAttribute('data-status', 'onTrack');
      expect(rows[3]).toHaveTextContent('On track');
      expect(rows[3]).toHaveAttribute('data-status', 'onTrack');
      expect(rows[1]).toHaveTextContent('C1300');
      expect(rows[1]).toHaveTextContent('of C1200');
    });

    it('puts the biggest overspend first inside a group, whatever the data order', () => {
      const d = buildData();
      d.actualExpenses = [
        { name: 'Rent', planned: 1200, actual: 1210, month: monthKey },
        { name: 'Groceries', planned: 300, actual: 450, month: monthKey },
        { name: 'Transport', planned: 100, actual: 100, month: monthKey },
        { name: 'Temple', planned: 50, actual: 50, month: monthKey },
      ];
      setCtx({}, d);
      renderPage();
      const rows = screen.getAllByTestId(/^expense-card-[A-Za-z]+$/);
      expect(rows[0]).toHaveAttribute('data-testid', 'expense-card-Groceries');
      expect(rows[1]).toHaveAttribute('data-testid', 'expense-card-Rent');
    });

    it('has no region or currency filter: one list in euro, hero total covers every expense', () => {
      renderPage();
      expect(screen.queryByTestId('expenses-region-tabs')).toBeNull();
      expect(screen.queryByTestId('expenses-region-total')).toBeNull();
      expect(screen.getByTestId('expense-card-Temple')).toBeInTheDocument();
      expect(screen.getByTestId('expense-card-Rent')).toBeInTheDocument();
      expect(screen.getByTestId('expenses-stat-planned')).toHaveTextContent('C1650');
    });

    it('does not show the unconverted notice for converted expenses, and shows it for flagged ones', () => {
      renderPage();
      expect(screen.queryByTestId('expenses-needs-rate')).toBeNull();
      const d = buildData();
      d.expenses = [...d.expenses!, { name: 'Care', amounts: { default: 450 }, source: 'salary', migratedFrom: { currency: 'INR', amount: 450, needsReview: true } }];
      setCtx({}, d);
      cleanup();
      renderPage();
      expect(screen.getByTestId('expenses-needs-rate')).toHaveTextContent('1 expense(s) were moved here from another currency');
    });

    it('rows are focusable buttons that open the editor', async () => {
      const user = userEvent.setup();
      renderPage();
      const row = screen.getByTestId('expense-card-Groceries');
      expect(row.tagName).toBe('BUTTON');
      row.focus();
      await user.keyboard('{Enter}');
      expect(screen.getByTestId('expense-modal')).toBeInTheDocument();
    });
  });

  describe('budget line', () => {
    const withBudget = (actual?: number) => ({
      ...buildData(),
      budgetLimits: [{ id: 'b1', category: 'Rent', monthlyLimit: 1500 }],
      ...(actual === undefined ? {} : { actualExpenses: [{ name: 'Rent', planned: 1200, actual, month: monthKey }] }),
    });

    it('shows tracked, actual and remaining when limits exist', () => {
      setCtx({}, withBudget(1000));
      renderPage();
      expect(screen.getByTestId('expenses-budget')).toBeInTheDocument();
      expect(screen.getByTestId('budget-tracked')).toHaveTextContent('C1500');
      expect(screen.getByTestId('budget-actual')).toHaveTextContent('C1000');
      expect(screen.getByTestId('budget-remaining')).toHaveTextContent('C500');
      expect(screen.getByTestId('expenses-budget')).toHaveTextContent('Remaining');
      expect(screen.getByTestId('expenses-budget')).not.toHaveTextContent('Over budget');
    });

    it('flags an overspent budget as over', () => {
      setCtx({}, withBudget(1800));
      renderPage();
      expect(screen.getByTestId('budget-remaining')).toHaveTextContent('C300');
      expect(screen.getByTestId('expenses-budget')).toHaveTextContent('Over budget');
      expect(screen.getByTestId('budget-remaining').closest('div')).toHaveClass('is-over');
    });

    it('is hidden without budget limits', () => {
      renderPage();
      expect(screen.queryByTestId('expenses-budget')).toBeNull();
      expect(screen.queryByTestId('budget-tracked')).toBeNull();
    });
  });

  describe('expense form', () => {
    it('opens from the header button and validates', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      expect(screen.getByTestId('expense-modal')).toBeInTheDocument();
      expect(screen.queryByTestId('expense-delete')).toBeNull();
      await user.click(screen.getByTestId('expense-save'));
      expect(screen.getByText('Expense name is required')).toBeInTheDocument();
      expect(screen.getByText('Enter a planned amount.')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();
      await user.click(screen.getByText('Cancel'));
      await waitFor(() => expect(screen.queryByTestId('expense-modal')).toBeNull());
    });

    it('rejects invalid amounts', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Phone');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '2000000');
      await user.click(screen.getByTestId('expense-save'));
      expect(screen.getByText('Amount must be between 0-1,000,000')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();
    });

    it('adds an expense with its source and an actual for the viewed month', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), '  Phone ');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '20');
      await user.click(screen.getByTestId('expense-source-r1-foodCard'));
      await user.type(screen.getByLabelText(/Actual this month/), '25');
      await user.click(screen.getByTestId('expense-save'));
      const patch = lastPatch();
      expect(patch.expenses.at(-1)).toEqual({ name: 'Phone', amounts: { default: 20 }, source: 'foodCard', groupId: 'monthly' });
      expect(patch.indiaExpenses).toBeUndefined();
      expect(patch.actualExpenses.at(-1)).toEqual({ name: 'Phone', planned: 20, actual: 25, month: monthKey });
      await waitFor(() => expect(screen.queryByTestId('expense-modal')).toBeNull());
    });

    it('adds without an actual: no actual row is created', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Gym');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '30');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().actualExpenses).toHaveLength(4);
      expect(lastPatch().expenses.at(-1)).toEqual({ name: 'Gym', amounts: { default: 30 }, source: 'salary', groupId: 'monthly' });
    });

    it('opens a row prefilled and updates planned and actual', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      expect(screen.getByLabelText('Name')).toHaveValue('Rent');
      expect(screen.getByLabelText(/Planned \(EUR\)/)).toHaveValue('1200.00');
      expect(screen.getByLabelText(/Actual this month/)).toHaveValue('1300.00');
      expect(screen.getByTestId('expense-delete')).toBeInTheDocument();
      const planned = screen.getByLabelText(/Planned \(EUR\)/);
      await user.clear(planned);
      await user.type(planned, '1250');
      const actual = screen.getByLabelText(/Actual this month/);
      await user.clear(actual);
      await user.type(actual, '1000');
      await user.click(screen.getByTestId('expense-save'));
      const patch = lastPatch();
      // A changed plan is a dated change (default: this month); the stored original and earlier months stay.
      expect(patch.expenses[0]).toEqual({ name: 'Rent', amounts: { default: 1200 }, planHistory: [{ from: dayjs().format('YYYY-MM'), amount: 1250 }], source: 'salary' });
      expect(patch.actualExpenses[0]).toMatchObject({ name: 'Rent', actual: 1000, month: monthKey });
      // another month is untouched
      expect(patch.actualExpenses[3]).toMatchObject({ name: 'Rent', actual: 1, month: 'January 1999' });
    });

    it('stores an actual entered in a past month under that month key only', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-prev'));
      await user.click(screen.getByTestId('expense-card-Rent'));
      expect(screen.getByLabelText(/Actual this month/)).toHaveValue('');
      await user.type(screen.getByLabelText(/Actual this month/), '900');
      await user.click(screen.getByTestId('expense-save'));
      const patch = lastPatch();
      expect(patch.actualExpenses.at(-1)).toEqual({ name: 'Rent', planned: 1200, actual: 900, month: prevKey });
      expect(patch.actualExpenses[0]).toMatchObject({ actual: 1300, month: monthKey });
    });

    it('renames an expense everywhere, including stored actuals', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      const name = screen.getByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'Housing');
      await user.click(screen.getByTestId('expense-save'));
      const patch = lastPatch();
      expect(patch.expenses[0].name).toBe('Housing');
      expect(patch.actualExpenses.filter((a: any) => a.name === 'Housing')).toHaveLength(2);
      expect(patch.actualExpenses.some((a: any) => a.name === 'Rent')).toBe(false);
    });

    it('editing the planned amount keeps the other amounts; clearing the actual stores null', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Temple'));
      expect(screen.getByLabelText(/Planned \(EUR\)/)).toHaveValue('50.00');
      await user.clear(screen.getByLabelText(/Planned \(EUR\)/));
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '10');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses.find((e: any) => e.name === 'Temple')).toEqual({ name: 'Temple', amounts: { default: 50 }, planHistory: [{ from: dayjs().format('YYYY-MM'), amount: 10 }], source: 'salary' });
      expect(lastPatch().indiaExpenses).toBeUndefined();

      mockUpdateData.mockClear();
      await user.click(screen.getByTestId('expense-card-Groceries'));
      await user.clear(screen.getByLabelText(/Actual this month/));
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().actualExpenses[1]).toMatchObject({ name: 'Groceries', actual: null });
      expect(lastPatch().expenses).toHaveLength(4);
    });

    it('Applies from: next month writes the change from next month, earlier months keep the old plan', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      expect(screen.getByTestId('expense-applies-hint')).toBeInTheDocument();
      await user.click(screen.getByTestId('expense-applies-next'));
      await user.clear(screen.getByLabelText(/Planned \(EUR\)/));
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '1300');
      await user.click(screen.getByTestId('expense-save'));
      const rent = lastPatch().expenses[0];
      expect(rent.amounts).toEqual({ default: 1200 });
      expect(rent.planHistory).toEqual([{ from: dayjs().add(1, 'month').format('YYYY-MM'), amount: 1300 }]);
    });

    it('Applies from: a second edit in the same month replaces that entry and keeps the earlier ones', async () => {
      const d = buildData();
      const thisIso = dayjs().format('YYYY-MM');
      const earlier = { from: dayjs().subtract(3, 'month').format('YYYY-MM'), amount: 1100 };
      d.expenses = d.expenses.map((e: any) => (e.name === 'Rent' ? { ...e, planHistory: [earlier, { from: thisIso, amount: 1250 }] } : e));
      setCtx({}, d);
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      expect(screen.getByLabelText(/Planned \(EUR\)/)).toHaveValue('1250.00');
      await user.clear(screen.getByLabelText(/Planned \(EUR\)/));
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '1400');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses[0].planHistory).toEqual([earlier, { from: thisIso, amount: 1400 }]);
    });

    it('saving an expense without changing the amount adds no history', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses[0].planHistory).toBeUndefined();
    });

    it('a new expense has no Applies from choice', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      expect(screen.queryByTestId('expense-applies-field')).not.toBeInTheDocument();
    });

    it('deletes after confirmation and removes its actuals', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      await user.click(screen.getByTestId('expense-delete'));
      await user.click(await confirmOk());
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastPatch().expenses.map((e: any) => e.name)).toEqual(['Groceries', 'Transport', 'Temple']);
      expect(lastPatch().actualExpenses.some((a: any) => a.name === 'Rent')).toBe(false);
      expect(lastPatch().actualExpenses.length).toBeGreaterThan(0);
      expect(await screen.findByText('Expense deleted.')).toBeInTheDocument();
    });

    it('rejects adding a duplicate name (case-insensitive, trimmed)', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), ' rent ');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '20');
      await user.click(screen.getByTestId('expense-save'));
      expect(screen.getByText('An expense with this name already exists')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();
    });

    it('rejects a duplicate of an existing expense name whatever its case', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'temple');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '20');
      await user.click(screen.getByTestId('expense-save'));
      expect(screen.getByText('An expense with this name already exists')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();
    });

    it('rejects renaming onto another existing expense', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      const name = screen.getByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'GROCERIES');
      await user.click(screen.getByTestId('expense-save'));
      expect(screen.getByText('An expense with this name already exists')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();
    });

    it('allows an edit that only changes the case of its own name', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Rent'));
      const name = screen.getByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'RENT');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses[0].name).toBe('RENT');
    });
  });

  describe('income', () => {
    it('is one number in the hero that expands to the sources', async () => {
      const user = userEvent.setup();
      renderPage();
      expect(screen.getByTestId('hero-income')).toHaveTextContent('C4150');
      expect(screen.getByTestId('income-toggle')).toHaveTextContent('1 source');
      expect(screen.getByTestId('income-toggle')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByTestId('income-panel')).toHaveAttribute('data-open', 'false');
      await user.click(screen.getByTestId('income-toggle'));
      expect(screen.getByTestId('income-toggle')).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('income-panel')).toHaveAttribute('data-open', 'true');
      const row = screen.getByTestId('income-row-0');
      expect(row).toHaveTextContent('Main Salary');
      expect(row).toHaveTextContent('Salary C4000 + benefits C150');
      expect(row).toHaveTextContent('C4150');
      await user.click(screen.getByTestId('income-toggle'));
      expect(screen.getByTestId('income-panel')).toHaveAttribute('data-open', 'false');
    });

    it('income is salary plus benefits summed over several sources', () => {
      const d = buildData();
      d.income = [
        { name: 'Job A', salary: 1000, benefits: [{ type: 'Food Card', amount: 100 }, { type: 'Transport', amount: 50 }] },
        { name: 'Job B', salary: 500, benefits: [] },
      ];
      setCtx({}, d);
      renderPage();
      expect(screen.getByTestId('hero-income')).toHaveTextContent('C1650');
      expect(screen.getByTestId('income-toggle')).toHaveTextContent('2 sources');
    });

    it('validates and adds an income source with benefits from the header button', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-income'));
      expect(screen.queryByTestId('income-delete')).toBeNull();
      await user.click(screen.getByTestId('income-save'));
      expect(screen.getByText('Income name is required')).toBeInTheDocument();
      await user.type(screen.getByTestId('income-name'), 'Side Job');
      await user.type(screen.getByLabelText(/^Salary \(/), '1000');
      await user.click(screen.getByTestId('income-benefit-add'));
      await user.click(screen.getByTestId('income-benefit-add'));
      await user.click(screen.getByTestId('income-benefit-remove-1'));
      const amount = screen.getAllByLabelText('Amount')[0];
      await user.clear(amount);
      await user.type(amount, '50');
      const type = screen.getByLabelText('Benefit type');
      await user.clear(type);
      await user.type(type, 'Bonus');
      await user.click(screen.getByTestId('income-save'));
      const patch = lastPatch();
      expect(patch.income.at(-1)).toEqual({ name: 'Side Job', salary: 1000, benefits: [{ type: 'Bonus', amount: 50 }] });
      expect(patch.totalIncome).toBe(4000 + 150 + 1000 + 50);
    });

    it('adds an income source from the add row in the expanded panel', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      await user.click(screen.getByTestId('income-add'));
      expect(screen.getByTestId('income-modal')).toBeInTheDocument();
      await user.type(screen.getByTestId('income-name'), 'Rental');
      await user.type(screen.getByLabelText(/^Salary \(/), '300');
      await user.click(screen.getByTestId('income-save'));
      expect(lastPatch().income.at(-1)).toEqual({ name: 'Rental', salary: 300, benefits: [] });
      expect(lastPatch().totalIncome).toBe(4450);
    });

    it('edits an income row prefilled', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      await user.click(screen.getByTestId('income-row-0'));
      expect(screen.getByTestId('income-name')).toHaveValue('Main Salary');
      expect(screen.getByLabelText(/^Salary \(/)).toHaveValue('4000');
      expect(screen.getByTestId('income-delete')).toBeInTheDocument();
      const salary = screen.getByLabelText(/^Salary \(/);
      await user.clear(salary);
      await user.type(salary, '4200');
      await user.click(screen.getByTestId('income-save'));
      expect(lastPatch().income).toEqual([{ name: 'Main Salary', salary: 4000, salaryHistory: [{ from: dayjs().format('YYYY-MM'), amount: 4200 }], benefits: [{ type: 'Food Card', amount: 150 }] }]);
      expect(lastPatch().totalIncome).toBe(4350);
    });

    it('income: a benefit raise is a dated change and the salary stays untouched', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      await user.click(screen.getByTestId('income-row-0'));
      await user.click(screen.getByTestId('income-applies-next'));
      const amount = screen.getAllByLabelText('Amount')[0];
      await user.clear(amount);
      await user.type(amount, '200');
      await user.click(screen.getByTestId('income-save'));
      const saved = lastPatch().income[0];
      expect(saved.salary).toBe(4000);
      expect(saved.salaryHistory).toBeUndefined();
      expect(saved.benefits).toEqual([{ type: 'Food Card', amount: 150, history: [{ from: dayjs().add(1, 'month').format('YYYY-MM'), amount: 200 }] }]);
      expect(lastPatch().totalIncome).toBe(4150);
    });

    it('edits a source without re-validating an unchanged legacy name', async () => {
      const d = buildData();
      d.income = [{ name: 'Job 2', salary: 100, benefits: [] }];
      setCtx({}, d);
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      await user.click(screen.getByTestId('income-row-0'));
      expect(screen.getByText('No benefits added')).toBeInTheDocument();
      const salary = screen.getByLabelText(/^Salary \(/);
      await user.clear(salary);
      await user.type(salary, '200');
      await user.click(screen.getByTestId('income-save'));
      expect(lastPatch().income).toEqual([{ name: 'Job 2', salary: 100, salaryHistory: [{ from: dayjs().format('YYYY-MM'), amount: 200 }], benefits: [] }]);
      expect(lastPatch().totalIncome).toBe(200);
    });

    it('rejects an invalid salary, then deletes with confirmation', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      await user.click(screen.getByTestId('income-row-0'));
      const salary = screen.getByLabelText(/^Salary \(/);
      await user.clear(salary);
      await user.type(salary, '2000000');
      await user.click(screen.getByTestId('income-save'));
      expect(screen.getByText('Salary must be between 0-1,000,000')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();

      await user.click(screen.getByTestId('income-delete'));
      await user.click(await confirmOk());
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastPatch()).toEqual({ income: [], totalIncome: 0 });
    });

    it('shows the empty line inside the panel when there is no income', async () => {
      setCtx({}, { ...buildData(), income: [] });
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      expect(within(screen.getByTestId('income-panel')).getByText('No income sources added')).toBeInTheDocument();
    });
  });

  describe('PDF export', () => {
    it('is still available on the Expenses page', () => {
      renderPage();
      expect(screen.getByTestId('expenses-pdf')).toBeInTheDocument();
    });

    it('exports the monthly report from the menu', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expenses-pdf'));
      await user.click(await screen.findByText('Monthly report'));
      await waitFor(() => expect(exportMonthlyPdf).toHaveBeenCalled());
      const args = vi.mocked(exportMonthlyPdf).mock.calls[0];
      expect(args[1]).toBe(monthKey);
      expect(args[2]).toHaveLength(4);
      expect(args[3]).toBe(4150);
      expect(await screen.findByText('PDF downloaded.')).toBeInTheDocument();
    });

    it('exports the viewed month, not always the current one', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('month-prev'));
      await user.click(screen.getByTestId('expenses-pdf'));
      await user.click(await screen.findByText('Monthly report'));
      await waitFor(() => expect(exportMonthlyPdf).toHaveBeenCalled());
      expect(vi.mocked(exportMonthlyPdf).mock.calls[0][1]).toBe(prevKey);
    });

    it('exports all expenses and reports failures', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expenses-pdf'));
      vi.mocked(exportAllExpensesPdf).mockRejectedValueOnce(new Error('x'));
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await user.click(await screen.findByText('All expenses'));
      expect(await screen.findByText('Failed to generate PDF.')).toBeInTheDocument();
      expect(exportAllExpensesPdf).toHaveBeenCalledWith(expect.anything(), expect.any(Array), dayjs().format('YYYY-MM-DD'), dayjs().format('YYYY-MM'));
      spy.mockRestore();
    });
  });

  describe('?add=1', () => {
    it('opens the add form once and clears the param', async () => {
      const user = userEvent.setup();
      renderPage('/expenses?add=1');
      expect(await screen.findByTestId('expense-modal')).toBeInTheDocument();
      expect(screen.getByTestId('loc')).toHaveTextContent(/^\/expenses$/);
      await user.click(screen.getByText('Cancel'));
      await waitFor(() => expect(screen.queryByTestId('expense-modal')).toBeNull());
      // a re-render must not reopen it
      await user.click(screen.getByTestId('month-prev'));
      expect(screen.queryByTestId('expense-modal')).toBeNull();
    });

    it('does not open the add form without ?add=1', () => {
      renderPage();
      expect(screen.queryByTestId('expense-modal')).not.toBeInTheDocument();
    });
  });

  it('keeps keyboard access to rows via fireEvent as well', () => {
    renderPage();
    fireEvent.click(screen.getByTestId('expense-card-Groceries'));
    expect(screen.getByTestId('expense-modal')).toBeInTheDocument();
  });
});
