import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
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

describe('ExpensesPage funding and covered', () => {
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

    const covered = (over: Record<string, unknown> = {}) => ({ name: 'Temple', planned: 50, actual: 50, month: monthKey, coveredAsPlanned: true, ...over });
    const withCovered = () => { const d = buildData(); d.actualExpenses = [...(d.actualExpenses || []), covered()]; setCtx({}, d); };

    it('shows income minus funded per source; left per source adds up to left to save', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('income-toggle'));
      // spent = actuals 1300 + 280 + 100; Groceries is all Food Card, Transport half Food Card (50), the rest salary
      expect(screen.getByTestId('source-left-salary')).toHaveTextContent('C2650');
      expect(screen.getByTestId('source-left-benefit:food card')).toHaveTextContent('C-180');
      expect(screen.getByTestId('source-line-benefit:food card')).toHaveClass('is-over');
      expect(screen.getByTestId('source-line-benefit:food card')).toHaveTextContent('C330 used of C150');
      expect(2650 - 180).toBe(4150 - 1680);
    });

    it('ticking a row stores actual = plan with the flag', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-covered-Temple'));
      expect(lastPatch().actualExpenses.at(-1)).toEqual({ name: 'Temple', planned: 50, actual: 50, month: monthKey, coveredAsPlanned: true });
    });

    it('ticking a group covers what is not entered and keeps a deviating actual', async () => {
      const user = userEvent.setup();
      renderPage();
      const li = screen.getByTestId('expense-card-Temple').closest('li.pp-exp-group') as HTMLElement;
      await user.click(within(li).getByTestId(/^group-covered-/));
      const acts = lastPatch().actualExpenses;
      expect(acts.find((a: any) => a.name === 'Temple')).toMatchObject({ actual: 50, coveredAsPlanned: true });
      expect(acts.find((a: any) => a.name === 'Rent' && a.month === monthKey)).toMatchObject({ actual: 1300 });
      expect(acts.find((a: any) => a.name === 'Rent' && a.month === monthKey).coveredAsPlanned).toBeUndefined();
    });

    it('a covered row counts as on track at its plan and unticking clears it', async () => {
      const user = userEvent.setup();
      withCovered();
      renderPage();
      expect(screen.getByTestId('expense-card-Temple')).toHaveAttribute('data-status', 'onTrack');
      expect((screen.getByTestId('expense-covered-Temple') as HTMLInputElement).checked).toBe(true);
      await user.click(screen.getByTestId('expense-covered-Temple'));
      expect(lastPatch().actualExpenses.find((a: any) => a.name === 'Temple')).toEqual({ name: 'Temple', planned: 50, actual: null, month: monthKey });
    });

    it('the form ticks paid as planned without an amount', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Temple'));
      await user.click(screen.getByTestId('expense-covered'));
      expect(screen.getByLabelText(/Actual this month/)).toBeDisabled();
      expect(screen.getByLabelText(/Actual this month/)).toHaveValue('50.00');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().actualExpenses.find((a: any) => a.name === 'Temple')).toMatchObject({ actual: 50, coveredAsPlanned: true });
    });

    it('a later plan edit flows into this month\'s covered actual; earlier months keep their plan', async () => {
      const user = userEvent.setup();
      const d = buildData();
      d.actualExpenses = [...(d.actualExpenses || []), covered(), covered({ month: prevKey })];
      setCtx({}, d);
      renderPage();
      await user.click(screen.getByTestId('expense-card-Temple'));
      await user.clear(screen.getByLabelText(/Planned \(EUR\)/));
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '70');
      await user.click(screen.getByTestId('expense-save'));
      const temple = lastPatch().actualExpenses.filter((a: any) => a.name === 'Temple');
      expect(temple).toHaveLength(2);
      expect(temple.find((a: any) => a.month === monthKey)).toMatchObject({ planned: 70, actual: 70, coveredAsPlanned: true });
      expect(temple.find((a: any) => a.month === prevKey)).toMatchObject({ planned: 50, actual: 50, coveredAsPlanned: true });
    });

    it('entering an amount on a covered row (a deviation) unticks it', async () => {
      const user = userEvent.setup();
      withCovered();
      renderPage();
      await user.click(screen.getByTestId('expense-card-Temple'));
      await user.click(screen.getByTestId('expense-covered'));
      const actual = screen.getByLabelText(/Actual this month/);
      expect(actual).toBeEnabled();
      await user.clear(actual);
      await user.type(actual, '65');
      await user.click(screen.getByTestId('expense-save'));
      const entry = lastPatch().actualExpenses.find((a: any) => a.name === 'Temple');
      expect(entry).toMatchObject({ actual: 65 });
      expect(entry.coveredAsPlanned).toBeUndefined();
    });

    it('stores a split of percentages and keeps the legacy source label', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Gym');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '30');
      await user.click(screen.getByTestId('expense-source-r1-both'));
      const pct = screen.getByTestId('expense-funding-value-0');
      await user.clear(pct);
      await user.type(pct, '25');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses.at(-1)).toEqual({ name: 'Gym', amounts: { default: 30 }, source: 'both', funding: [{ benefit: 'Food Card', percent: 25 }], groupId: 'monthly' });
    });

    it('stores fixed amounts when the unit is switched', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Gym');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '30');
      await user.click(screen.getByTestId('expense-source-r1-both'));
      await user.click(screen.getByTestId('expense-funding-unit-amount'));
      const amt = screen.getByTestId('expense-funding-value-0');
      await user.clear(amt);
      await user.type(amt, '12');
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses.at(-1).funding).toEqual([{ benefit: 'Food Card', amount: 12 }]);
    });

    it('shows the benefit picker for a benefit-funded expense', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Gym');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '30');
      await user.click(screen.getByTestId('expense-source-r1-foodCard'));
      expect(screen.getByTestId('expense-funding')).toBeInTheDocument();
    });

    it('uses the category default funding unless overridden', async () => {
      const user = userEvent.setup();
      const d = buildData();
      d.settings = { ...d.settings!, expenseGroups: [
        { id: 'monthly', name: 'Monthly', color: 'a', icon: 'home', order: 0, funding: [{ benefit: 'Food Card', percent: 100 }] },
        { id: 'other', name: 'Other', color: 'neutral', icon: 'wallet', order: 1 },
      ] };
      setCtx({}, d);
      renderPage();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Gym');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '30');
      await user.tab();
      expect((screen.getByTestId('expense-funding-inherit') as HTMLInputElement).checked).toBe(true);
      expect(screen.queryByTestId('expense-source-r1-both')).toBeNull();
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses.at(-1)).toEqual({ name: 'Gym', amounts: { default: 30 }, source: 'salary', groupId: 'monthly' });

      mockUpdateData.mockClear();
      await user.click(screen.getByTestId('add-expense'));
      await user.type(screen.getByLabelText('Name'), 'Gym pass');
      await user.type(screen.getByLabelText(/Planned \(EUR\)/), '10');
      await user.tab();
      await user.click(screen.getByTestId('expense-funding-inherit'));
      await user.click(screen.getByTestId('expense-save'));
      expect(lastPatch().expenses.at(-1)).toEqual({ name: 'Gym pass', amounts: { default: 10 }, source: 'salary', funding: [], groupId: 'monthly' });
    });
});
