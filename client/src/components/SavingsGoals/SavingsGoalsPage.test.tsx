import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import dayjs from 'dayjs';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import type { AppData, SavingsGoal } from '../../types';

vi.mock('../../context/AppContext', () => ({
  useAppData: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ verifyPin: vi.fn(), biometricEnabled: false }) }));

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));

vi.mock('../../utils/pdfExport', () => ({
  downloadPdf: vi.fn(),
  downloadMultiTablePdf: vi.fn(),
}));

vi.mock('../../utils/currency', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/currency')>()),
  formatCurrency: vi.fn((v: number) => `€${v}`),
  formatDate: vi.fn((v: string) => v),
}));

import { useAppData } from '../../context/AppContext';
import { downloadMultiTablePdf } from '../../utils/pdfExport';
import { useResponsive } from '../../hooks/useResponsive';
import SavingsGoalsPage from './SavingsGoalsPage';
import { PrivacyProvider } from '../../context/PrivacyContext';

// The page clock is pinned to 15 June 2026 in beforeEach.
const thisMonth = dayjs(new Date(2026, 5, 15)).startOf('month');
const iso = (m: dayjs.Dayjs) => m.startOf('month').toISOString();
const ym = (m: dayjs.Dayjs) => m.format('YYYY-MM');

const mockGoal: SavingsGoal = {
  id: 'goal1',
  title: 'New Car',
  targetAmount: 20000,
  amountSavedSoFar: 5000,
  priority: 1,
  isAchieved: false,
  remainingAmount: 15000,
  currency: 'EUR',
  monthlyPlan: [],
  actualPlan: [],
};

const planned = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  ...mockGoal,
  targetAmount: 1000,
  amountSavedSoFar: 100,
  monthlyPlan: [{ month: iso(thisMonth), amount: 600 }, { month: iso(thisMonth.add(1, 'month')), amount: 600 }],
  actualPlan: [{ month: iso(thisMonth), amount: 100 }],
  ...over,
});

const mockData: Partial<AppData> = {
  savingsGoals: [mockGoal],
  savingsStatus: [],
  income: [{ name: 'A', salary: 3000, benefits: [] }],
  expenses: [{ name: 'Rent', amounts: { p1: 1000 }, source: 'salary' }],
  indiaExpenses: [],
  actualExpenses: [],
  activePeriodId: 'p1',
  expensePeriods: [{ id: 'p1', label: 'P1' }] as never,
  settings: {
    eurToInrRate: 90,
    displayCurrency: 'EUR',
    baseCurrencyCode: 'EUR',
    secondaryCurrencyCode: 'INR',
    appName: 'Test',
    users: [],
    configDropdowns: {
      expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [],
      noteCategories: [], customCostCategories: [], benefitTypes: [], familyMembers: [],
    },
  },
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

/** Replaces the text of a precision-2 number field (clear() would leave "0.00" that the typed digits append to). */
const setNumber = async (user: ReturnType<typeof userEvent.setup>, input: HTMLElement, value: string) => {
  await user.tripleClick(input);
  await user.keyboard(value);
};

const lastGoals = (): SavingsGoal[] => mockUpdateData.mock.calls[mockUpdateData.mock.calls.length - 1][0].savingsGoals;

describe('SavingsGoalsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Pin the clock (mid-month, mid-year) so month arithmetic never crosses a boundary by accident.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
    vi.mocked(useResponsive).mockReturnValue({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 });
    useData({});
  });
  afterEach(() => { vi.useRealTimers(); });

  it('shows empty state when data is null', () => {
    useData(null);
    render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    expect(screen.getByText(/No data loaded/i)).toBeInTheDocument();
  });

  it('keeps hook order when the same instance goes from no data to loaded data', () => {
    useData(null);
    const { rerender } = render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    expect(screen.getByText(/No data loaded/i)).toBeInTheDocument();
    useData({});
    expect(() => rerender(<Wrapper><SavingsGoalsPage /></Wrapper>)).not.toThrow();
    expect(screen.getByTestId('goal-card-goal1')).toBeInTheDocument();
  });

  it('renders each goal as a tappable card with a vessel using the chosen skin', () => {
    render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    const card = screen.getByTestId('goal-card-goal1');
    expect(within(card).getByText('New Car')).toBeInTheDocument();
    expect(within(card).getByTestId('vessel')).toHaveAttribute('data-skin', 'pouch');
    expect(screen.getByTestId('add-goal')).toBeInTheDocument();
    expect(screen.queryByTestId('fab-add-goal')).toBeNull();
  });

  it('has no tables, alerts or inline add form', () => {
    const { container } = render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    expect(container.querySelector('table')).toBeNull();
    expect(container.querySelector('.ant-alert')).toBeNull();
    expect(screen.queryByTestId('goal-form')).toBeNull();
  });

  it('shows the empty state with an add action when there are no goals', async () => {
    useData({ savingsGoals: [] });
    const user = userEvent.setup();
    render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    expect(screen.getByText('No savings goals yet')).toBeInTheDocument();
    await user.click(screen.getByTestId('empty-state-action'));
    expect(await screen.findByTestId('goal-sheet')).toBeInTheDocument();
  });

  describe('hero (this month saved vs planned)', () => {
    it('shows saved, planned, the to-go status, the next month and the overall target', () => {
      useData({ savingsGoals: [planned()] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const hero = screen.getByTestId('savings-hero');
      expect(within(hero).getByTestId('hero-saved')).toHaveTextContent('€100');
      expect(within(hero).getByTestId('hero-planned')).toHaveTextContent('of €600 planned');
      // current month, 100 saved of 600: 500 to go (words, not colour alone)
      expect(within(hero).getByTestId('savings-diff')).toHaveTextContent('€500 to go');
      expect(within(hero).getByTestId('hero-next')).toHaveTextContent('€600 planned');
      expect(within(hero).getByTestId('hero-total')).toHaveTextContent('€100 of €1000');
      expect(screen.queryByTestId('savings-capwarn')).toBeNull();
    });

    it('warns once, in words, when the month plan is above what is left after expenses', () => {
      // income 3000 - rent 1000 = 2000 left; plan 2500 is 500 more
      useData({ savingsGoals: [planned({ monthlyPlan: [{ month: iso(thisMonth), amount: 2500 }], actualPlan: [] })] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('savings-capwarn')).toHaveTextContent('Plan is €500 more than what is left after expenses');
    });

    it('says On plan when the month is saved exactly as planned and Ahead when above', () => {
      useData({ savingsGoals: [planned({ actualPlan: [{ month: iso(thisMonth), amount: 600 }] })] });
      const { unmount } = render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('savings-diff')).toHaveTextContent('On plan');
      unmount();
      useData({ savingsGoals: [planned({ actualPlan: [{ month: iso(thisMonth), amount: 700 }] })] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('savings-diff')).toHaveTextContent('Ahead by €100');
    });

    it('invites planning the first month when no goal has a plan, and opens the goal sheet on its plan tab', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.queryByTestId('hero-saved')).toBeNull();
      await user.click(screen.getByTestId('hero-plan-first'));
      const sheet = await screen.findByTestId('goal-sheet');
      expect(within(sheet).getByTestId('goal-summary')).toBeInTheDocument();
    });

    it('shows "All goals reached" and no log-saving button when every goal is achieved', () => {
      useData({ savingsGoals: [{ ...mockGoal, isAchieved: true }] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('hero-all-done')).toHaveTextContent('All goals reached');
      expect(screen.queryByTestId('log-saving')).toBeNull();
    });

    it('opens the month sheet from the hero and from the next-month cell', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByRole('button', { name: 'Open this month' }));
      expect(await screen.findByTestId('month-sheet')).toBeInTheDocument();
      await user.click(within(screen.getByTestId('month-sheet')).getByTestId('month-save'));
      await waitFor(() => expect(screen.queryByTestId('month-sheet')).toBeNull());
      await user.click(screen.getByTestId('hero-next'));
      expect(await screen.findByTestId('month-planned-goal1')).toBeInTheDocument();
    });
  });

  describe('month plan grid', () => {
    it('shows 16 tiles (3 past, current, 12 future) with status data attributes', () => {
      useData({ savingsGoals: [planned()] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const grid = screen.getByTestId('plan-grid');
      expect(within(grid).getAllByTestId(/^plan-tile-\d{4}-\d{2}$/)).toHaveLength(16);
      const cur = within(grid).getByTestId(`plan-tile-${ym(thisMonth)}`);
      expect(cur).toHaveAttribute('data-rel', 'current');
      expect(cur).toHaveAttribute('data-status', 'toGo');
      expect(cur).toHaveAttribute('aria-current', 'date');
      expect(cur).toHaveAccessibleName(/planned €600, saved €100, €500 to go/);
      expect(within(grid).getByTestId(`plan-tile-${ym(thisMonth.add(1, 'month'))}`)).toHaveAttribute('data-status', 'planned');
      expect(within(grid).getByTestId(`plan-tile-${ym(thisMonth.subtract(1, 'month'))}`)).toHaveAttribute('data-status', 'none');
      expect(within(grid).getByText('Amounts in EUR, tap a month')).toBeInTheDocument();
    });

    it('shows a start hint instead of the unit line when nothing is planned', () => {
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(within(screen.getByTestId('plan-grid')).getByText('Tap a month to start planning.')).toBeInTheDocument();
    });

    it('pages by 12 months, disables the pager at its limits and returns with "This month"', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const range = () => screen.getByTestId('plan-range').textContent;
      const first = range();
      expect(screen.queryByTestId('plan-today')).toBeNull();
      await user.click(screen.getByTestId('plan-pager-next'));
      expect(range()).not.toBe(first);
      expect(screen.getAllByTestId(/^plan-tile-/)).toHaveLength(16);
      expect(screen.getByTestId('plan-tile-' + ym(thisMonth.add(12, 'month')))).toBeInTheDocument();
      // last planned month is +1; paging stops 12 months after it
      expect(screen.getByTestId('plan-pager-next')).toBeDisabled();
      await user.click(screen.getByTestId('plan-today'));
      expect(range()).toBe(first);
      await user.click(screen.getByTestId('plan-pager-prev'));
      expect(screen.getByTestId('plan-pager-prev')).toBeDisabled();
      expect(screen.getByTestId('plan-tile-' + ym(thisMonth.subtract(15, 'month')))).toBeInTheDocument();
    });

    it('moves focus with the arrow keys (roving tabindex)', () => {
      useData({ savingsGoals: [planned()] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const tile = (n: number) => screen.getByTestId(`plan-tile-${ym(thisMonth.add(n, 'month'))}`);
      expect(tile(0)).toHaveAttribute('tabindex', '0');
      fireEvent.keyDown(tile(0), { key: 'ArrowRight' });
      expect(tile(1)).toHaveFocus();
      expect(tile(1)).toHaveAttribute('tabindex', '0');
      fireEvent.keyDown(tile(1), { key: 'ArrowLeft' });
      expect(tile(0)).toHaveFocus();
      fireEvent.keyDown(tile(0), { key: 'Home' });
      expect(tile(-3)).toHaveFocus();
      fireEvent.keyDown(tile(-3), { key: 'End' });
      expect(tile(12)).toHaveFocus();
    });
  });

  describe('month sheet', () => {
    const openCurrent = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByTestId(`plan-tile-${ym(thisMonth)}`));
      return screen.findByTestId('month-sheet');
    };

    it('lists the goals of the month with planned, saved and the difference', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      expect(within(sheet).getByTestId('month-planned')).toHaveTextContent('€600');
      expect(within(sheet).getByTestId('month-saved')).toHaveTextContent('€100');
      expect(within(sheet).getByTestId('month-diff')).toHaveTextContent('€500 to go');
      expect(within(sheet).getByTestId('month-row-goal1')).toHaveTextContent('Goal total: €100 of €1000');
    });

    it('keeps typed digits after clearing the saved field of a month (regression)', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      const input = within(sheet).getByTestId('month-saved-goal1');
      await user.click(input);
      await user.clear(input);
      expect(input).toHaveValue('');
      await user.keyboard('250');
      expect(input).toHaveValue('250');
      expect(within(sheet).getByTestId('month-saved')).toHaveTextContent('€250');
    });

    it('sets the saved amount of a month and stores it as the month actual', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      const input = within(sheet).getByTestId('month-saved-goal1');
      await setNumber(user, input, '400');
      expect(within(sheet).getByTestId('month-saved')).toHaveTextContent('€400');
      await user.click(within(sheet).getByTestId('month-save'));
      expect(lastGoals()[0].actualPlan).toEqual([{ month: iso(thisMonth), amount: 400 }]);
      expect(lastGoals()[0].monthlyPlan).toEqual(planned().monthlyPlan);
      await waitFor(() => expect(screen.queryByTestId('month-sheet')).toBeNull());
    });

    it('"Saved in full" sets the saved amount to the planned amount and then disappears', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      await user.click(within(sheet).getByTestId('month-full-goal1'));
      expect(within(sheet).getByTestId('month-saved-goal1')).toHaveValue('600.00');
      expect(within(sheet).queryByTestId('month-full-goal1')).toBeNull();
      expect(within(sheet).getByTestId('month-diff')).toHaveTextContent('On plan');
      await user.click(within(sheet).getByTestId('month-save'));
      expect(lastGoals()[0].actualPlan).toEqual([{ month: iso(thisMonth), amount: 600 }]);
    });

    it('"Mark all as saved" fills every open goal with its planned amount and skips achieved goals', async () => {
      useData({
        savingsGoals: [
          planned({ id: 'g1', title: 'One', priority: 1, monthlyPlan: [{ month: iso(thisMonth), amount: 300 }], actualPlan: [] }),
          planned({ id: 'g2', title: 'Two', priority: 2, monthlyPlan: [{ month: iso(thisMonth), amount: 200 }], actualPlan: [{ month: iso(thisMonth), amount: 50 }] }),
          planned({ id: 'g3', title: 'Done', priority: 3, isAchieved: true, monthlyPlan: [{ month: iso(thisMonth), amount: 999 }], actualPlan: [] }),
        ],
      });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      await user.click(within(sheet).getByTestId('month-all-full'));
      expect(within(sheet).getByTestId('month-saved-g1')).toHaveValue('300.00');
      expect(within(sheet).getByTestId('month-saved-g2')).toHaveValue('200.00');
      expect(within(sheet).getByTestId('month-saved-g3')).toBeDisabled();
      await user.click(within(sheet).getByTestId('month-save'));
      const goals = lastGoals();
      expect(goals.find((g) => g.id === 'g1')!.actualPlan).toEqual([{ month: iso(thisMonth), amount: 300 }]);
      expect(goals.find((g) => g.id === 'g2')!.actualPlan).toEqual([{ month: iso(thisMonth), amount: 200 }]);
      expect(goals.find((g) => g.id === 'g3')!.actualPlan).toEqual([]);
    });

    it('a future month edits planned amounts only (no saved fields, no mark-all)', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId(`plan-tile-${ym(thisMonth.add(1, 'month'))}`));
      const sheet = await screen.findByTestId('month-sheet');
      expect(within(sheet).queryByTestId('month-all-full')).toBeNull();
      expect(within(sheet).queryByTestId('month-saved-goal1')).toBeNull();
      const input = within(sheet).getByTestId('month-planned-goal1');
      await setNumber(user, input, '750');
      await user.click(within(sheet).getByTestId('month-save'));
      const g = lastGoals()[0];
      expect(g.monthlyPlan.find((m) => ym(dayjs(m.month)) === ym(thisMonth.add(1, 'month')))!.amount).toBe(750);
      expect(g.monthlyPlan.find((m) => ym(dayjs(m.month)) === ym(thisMonth))!.amount).toBe(600);
    });

    it('an empty month offers to plan a goal for it', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId(`plan-tile-${ym(thisMonth.add(5, 'month'))}`));
      const sheet = await screen.findByTestId('month-sheet');
      expect(within(sheet).getByTestId('month-empty')).toBeInTheDocument();
      await user.click(within(sheet).getByTestId('month-add-goal'));
      await user.click(await screen.findByText('New Car', { selector: '.ant-dropdown-menu-title-content' }));
      expect(await screen.findByTestId('goal-month-edit')).toBeInTheDocument();
    });

    it('edits the planned amount of a past or current month through the pencil', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      await user.click(within(sheet).getByTestId('month-edit-planned-goal1'));
      const modal = await screen.findByTestId('goal-month-edit');
      const planInput = within(modal).getByTestId('goal-month-planned');
      await user.clear(planInput);
      await user.type(planInput, '650');
      await user.click(within(modal).getByTestId('goal-month-save'));
      expect(lastGoals()[0].monthlyPlan.find((m) => ym(dayjs(m.month)) === ym(thisMonth))!.amount).toBe(650);
    });

    it('opens the goal sheet from a goal name and closes the month sheet', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const sheet = await openCurrent(user);
      await user.click(within(sheet).getByRole('button', { name: 'New Car' }));
      expect(await screen.findByTestId('goal-sheet')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByTestId('month-sheet')).toBeNull());
    });
  });

  describe('quick save ("I saved this month")', () => {
    it('is prefilled with what is still planned and ADDS to the month actual', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('log-saving'));
      const sheet = await screen.findByTestId('quick-save-sheet');
      expect(within(sheet).getByTestId('quick-amount-goal1')).toHaveValue('500.00');
      expect(within(sheet).getByTestId('quick-save')).toHaveTextContent('Save €500');
      await user.click(within(sheet).getByTestId('quick-save'));
      // 100 already saved + 500 = 600
      expect(lastGoals()[0].actualPlan).toEqual([{ month: iso(thisMonth), amount: 600 }]);
      await waitFor(() => expect(screen.queryByTestId('quick-save-sheet')).toBeNull());
      expect(await screen.findByText('Savings logged')).toBeInTheDocument();
    });

    it('replaces the amount after clearing instead of appending to 0.00 (regression)', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('log-saving'));
      const sheet = await screen.findByTestId('quick-save-sheet');
      const amount = within(sheet).getByTestId('quick-amount-goal1');
      await user.click(amount);
      await user.clear(amount);
      expect(amount).toHaveValue('');
      await user.keyboard('75');
      expect(amount).toHaveValue('75');
      await user.tab();
      expect(amount).toHaveValue('75.00');
    });

    it('saves a custom amount and is disabled when unchecked', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('log-saving'));
      const sheet = await screen.findByTestId('quick-save-sheet');
      await user.click(within(sheet).getByTestId('quick-check-goal1'));
      expect(within(sheet).getByTestId('quick-save')).toBeDisabled();
      const amount = within(sheet).getByTestId('quick-amount-goal1');
      await setNumber(user, amount, '50');
      expect(within(sheet).getByTestId('quick-save')).toBeEnabled();
      expect(within(sheet).getByTestId('quick-save')).toHaveTextContent('Save €50');
      await user.click(within(sheet).getByTestId('quick-save'));
      expect(lastGoals()[0].actualPlan).toEqual([{ month: iso(thisMonth), amount: 150 }]);
    });

    it('lists goals without a plan under "Not planned this month" and can save them', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('log-saving'));
      const sheet = await screen.findByTestId('quick-save-sheet');
      expect(within(sheet).getByText('Not planned this month')).toBeInTheDocument();
      expect(within(sheet).getByTestId('quick-save')).toBeDisabled();
      await setNumber(user, within(sheet).getByTestId('quick-amount-goal1'), '30');
      expect(within(sheet).getByTestId('quick-check-goal1')).toBeChecked();
      await user.click(within(sheet).getByTestId('quick-save'));
      expect(lastGoals()[0].actualPlan).toEqual([{ month: iso(thisMonth), amount: 30 }]);
    });

    it('"Plan a month" closes the sheet and opens the month sheet', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('log-saving'));
      await user.click(await screen.findByTestId('quick-plan-month'));
      expect(await screen.findByTestId('month-sheet')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByTestId('quick-save-sheet')).toBeNull());
    });

    it('cancels without saving', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('log-saving'));
      const sheet = await screen.findByTestId('quick-save-sheet');
      await user.click(within(sheet).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByTestId('quick-save-sheet')).toBeNull());
      expect(mockUpdateData).not.toHaveBeenCalled();
    });
  });

  describe('timeline disclosure', () => {
    it('is open on desktop and toggles', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const toggle = screen.getByTestId('timeline-toggle');
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('goal-timeline')).toBeInTheDocument();
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
    });

    it('starts collapsed on a phone and is absent when no goal has a plan', () => {
      vi.mocked(useResponsive).mockReturnValue({ isMobile: true, isTablet: false, isDesktop: false, width: 390 });
      useData({ savingsGoals: [planned()] });
      const { unmount } = render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('timeline-toggle')).toHaveAttribute('aria-expanded', 'false');
      unmount();
      useData({});
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.queryByTestId('timeline-toggle')).toBeNull();
    });
  });

  describe('goal cards', () => {
    it('shows this month saved / planned and its status on the card', () => {
      useData({ savingsGoals: [planned()] });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      const line = screen.getByTestId('goal-month-line-goal1');
      expect(line).toHaveTextContent('This month €100 / €600');
      expect(line).toHaveTextContent('€500 to go');
    });

    it('shows Planned for a goal with only future months and Completed for an achieved one', () => {
      useData({
        savingsGoals: [
          planned({ id: 'f', priority: 1, monthlyPlan: [{ month: iso(thisMonth.add(2, 'month')), amount: 100 }], actualPlan: [] }),
          { ...mockGoal, id: 'd', title: 'Done', priority: 2, isAchieved: true },
        ],
      });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('goal-month-line-f')).toHaveTextContent('Planned');
      expect(screen.getByTestId('goal-month-line-d')).toHaveTextContent('Completed');
    });
  });

  describe('states and deep links', () => {
    it('shows the loading skeleton', () => {
      vi.mocked(useAppData).mockReturnValue({ data: null, updateData: mockUpdateData, fetchData: vi.fn(), loading: true, error: null } as never);
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByTestId('savings-loading')).toHaveAttribute('aria-busy', 'true');
    });

    it('shows an error with retry', async () => {
      const fetchData = vi.fn();
      vi.mocked(useAppData).mockReturnValue({ data: null, updateData: mockUpdateData, fetchData, loading: false, error: 'boom' } as never);
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(screen.getByText('Could not load your savings goals.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /retry|try again/i }));
      expect(fetchData).toHaveBeenCalled();
    });

    it('opens the add pop-up for ?add=1', async () => {
      render(<MemoryRouter initialEntries={['/savings?add=1']}><App><SavingsGoalsPage /></App></MemoryRouter>);
      const sheet = await screen.findByTestId('goal-sheet');
      expect(within(sheet).getByTestId('goal-form')).toBeInTheDocument();
      expect(screen.queryByTestId('segmented-tab-plan')).toBeNull();
    });
  });

  describe('outlook chips', () => {
    it('summarises achieved, dated, unplanned and short goals', () => {
      useData({
        savingsGoals: [
          { ...mockGoal, id: 'a', title: 'Done goal', priority: 0, isAchieved: true },
          planned({ id: 'b', title: 'Dated goal', priority: 1, targetAmount: 500, monthlyPlan: [{ month: iso(thisMonth), amount: 600 }], actualPlan: [] }),
          { ...mockGoal, id: 'c', title: 'Bare goal', priority: 2 },
          planned({ id: 'd', title: 'Short goal', priority: 3, targetAmount: 5000, monthlyPlan: [{ month: iso(thisMonth), amount: 200 }], actualPlan: [] }),
        ],
      });
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      expect(within(screen.getByTestId('goal-card-a')).getByText('Achieved')).toBeInTheDocument();
      expect(within(screen.getByTestId('goal-card-b')).getByText(`By ${thisMonth.format('MMM YYYY')}`)).toBeInTheDocument();
      expect(within(screen.getByTestId('goal-card-c')).getByText('No monthly plan yet')).toBeInTheDocument();
      expect(within(screen.getByTestId('goal-card-d')).getByText('Short by €4700')).toBeInTheDocument();
      expect(screen.getByTestId('goal-timeline')).toBeInTheDocument();
    });
  });

  describe('add goal', () => {
    it('opens the add pop-up from the header button and cancels it', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('add-goal'));
      expect(await screen.findByTestId('goal-sheet')).toBeInTheDocument();
      expect(screen.queryByTestId('segmented-tab-plan')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByTestId('goal-sheet')).toBeNull());
    });

    it('creates a goal with the entered values', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('add-goal'));
      await user.type(await screen.findByLabelText('Goal name'), 'Holiday');
      await user.type(screen.getByLabelText('Target amount'), '1500');
      await user.click(screen.getByTestId('goal-save'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      const goals = lastGoals();
      expect(goals).toHaveLength(2);
      expect(goals[1]).toMatchObject({ title: 'Holiday', targetAmount: 1500, currency: 'EUR', amountSavedSoFar: 0, remainingAmount: 1500, monthlyPlan: [], actualPlan: [], isAchieved: false });
      await waitFor(() => expect(screen.queryByTestId('goal-sheet')).toBeNull());
    });

    it('validates the form and does not save an empty goal', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('add-goal'));
      await user.click(await screen.findByTestId('goal-save'));
      expect(await screen.findByText('Enter goal name')).toBeInTheDocument();
      expect(mockUpdateData).not.toHaveBeenCalled();
    });
  });

  describe('goal sheet', () => {
    it('opens on card tap with the plan tab and an empty-months hint', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      const sheet = await screen.findByTestId('goal-sheet');
      expect(within(sheet).getByTestId('goal-summary')).toBeInTheDocument();
      expect(within(sheet).getByTestId('goal-no-months')).toBeInTheDocument();
      expect(within(sheet).getByText('Add monthly amounts so this goal gets a date.')).toBeInTheDocument();
      expect(screen.queryAllByTestId(/^goal-plan-tile-/)).toHaveLength(0);
    });

    it('shows a warn hint with the shortfall when the plan does not cover the target', async () => {
      useData({ savingsGoals: [planned({ targetAmount: 5000 })] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      const sheet = await screen.findByTestId('goal-sheet');
      expect(within(sheet).getByText(/short of the target/)).toBeInTheDocument();
      expect(within(sheet).getByText(/Short by €3/)).toBeInTheDocument();
    });

    it('shows the date a plan reaches the target', async () => {
      useData({ savingsGoals: [planned({ targetAmount: 1000 })] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      const sheet = await screen.findByTestId('goal-sheet');
      expect(within(sheet).getByText(/Reaches €1200 by/)).toBeInTheDocument();
    });

    it('draws a tile per month, with a text label and status', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      const chart = await screen.findByTestId('goal-plan-chart');
      const tile = within(chart).getByTestId(`goal-plan-tile-${ym(thisMonth)}`);
      expect(tile).toHaveAccessibleName(`${thisMonth.format('MMMM YYYY')}: planned €600, saved €100, €500 to go`);
      expect(tile).toHaveAttribute('data-scope', 'goal');
      expect(within(chart).getByTestId(`goal-plan-tile-${ym(thisMonth.add(1, 'month'))}`)).toHaveAccessibleName(/planned €600, saved €0, Planned/);
    });

    it('adds a planned month from the nested pop-up', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId('goal-add-month'));
      const modal = await screen.findByTestId('goal-month-edit');
      await user.clear(within(modal).getByTestId('goal-month-planned'));
      await user.type(within(modal).getByTestId('goal-month-planned'), '250');
      await user.click(within(modal).getByTestId('goal-month-save'));
      expect(lastGoals()[0].monthlyPlan).toEqual([{ month: iso(thisMonth), amount: 250 }]);
      await waitFor(() => expect(screen.queryByTestId('goal-month-edit')).toBeNull());
    });

    it('edits actual and planned amounts of a month; saved total follows the actuals', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId(`goal-plan-tile-${ym(thisMonth)}`));
      const modal = await screen.findByTestId('goal-month-edit');
      const planInput = within(modal).getByTestId('goal-month-planned');
      const actInput = within(modal).getByTestId('goal-month-actual');
      await user.clear(planInput); await user.type(planInput, '700');
      await user.clear(actInput); await user.type(actInput, '400');
      await user.click(within(modal).getByTestId('goal-month-save'));
      const g = lastGoals()[0];
      expect(g.monthlyPlan.find((m) => m.month === iso(thisMonth))?.amount).toBe(700);
      expect(g.actualPlan).toEqual([{ month: iso(thisMonth), amount: 400 }]);
      expect(g).toMatchObject({ amountSavedSoFar: 400, remainingAmount: 600, isAchieved: false });
    });

    it('does not touch amounts that were not changed', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId(`goal-plan-tile-${ym(thisMonth.add(1, 'month'))}`));
      await user.click(await screen.findByTestId('goal-month-save'));
      expect(lastGoals()[0]).toMatchObject({ amountSavedSoFar: 100, monthlyPlan: planned().monthlyPlan, actualPlan: planned().actualPlan });
    });

    it('removes a month after confirmation', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId(`goal-plan-tile-${ym(thisMonth)}`));
      await user.click(await screen.findByTestId('goal-month-delete'));
      const confirm = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('no confirm'); return el as HTMLElement; });
      await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      const g = lastGoals()[0];
      expect(g.monthlyPlan).toHaveLength(1);
      expect(g.actualPlan).toHaveLength(0);
    });

    it('moves a month when the month picker changes', async () => {
      useData({ savingsGoals: [planned()] });
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId(`goal-plan-tile-${ym(thisMonth.add(1, 'month'))}`));
      const modal = await screen.findByTestId('goal-month-edit');
      const input = within(modal).getAllByRole('textbox')[0];
      const target = thisMonth.add(3, 'month');
      fireEvent.mouseDown(input);
      fireEvent.change(input, { target: { value: target.format('YYYY-MM') } });
      fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
      await user.click(within(modal).getByTestId('goal-month-save'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastGoals()[0].monthlyPlan.map((m) => ym(dayjs(m.month)))).toContain(ym(target));
    });

    it('edits goal fields on the edit tab', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId('segmented-tab-edit'));
      const name = await screen.findByLabelText('Goal name');
      expect(name).toHaveValue('New Car');
      await user.clear(name);
      await user.type(name, 'Used car');
      const saved = screen.getByLabelText('Amount saved so far');
      await user.clear(saved);
      await user.type(saved, '8000');
      await user.click(screen.getByTestId('goal-save'));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalled());
      expect(lastGoals()[0]).toMatchObject({ title: 'Used car', amountSavedSoFar: 8000, remainingAmount: 12000 });
    });

    it('deletes a goal from the edit tab after confirmation', async () => {
      const user = userEvent.setup();
      render(<Wrapper><SavingsGoalsPage /></Wrapper>);
      await user.click(screen.getByTestId('goal-card-goal1'));
      await user.click(await screen.findByTestId('segmented-tab-edit'));
      await user.click(await screen.findByTestId('goal-delete'));
      const confirm = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('no confirm'); return el as HTMLElement; });
      await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(mockUpdateData).toHaveBeenCalledWith({ savingsGoals: [] }));
      await waitFor(() => expect(screen.queryByTestId('goal-sheet')).toBeNull());
    });
  });

  it('exports a PDF from the header action', async () => {
    useData({ savingsGoals: [planned()] });
    const user = userEvent.setup();
    render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    await user.click(screen.getByTestId('savings-pdf'));
    await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalledTimes(1));
    const arg = vi.mocked(downloadMultiTablePdf).mock.calls[0][0];
    expect(arg.tables[1].data).toHaveLength(2);
    expect(arg.tables[1].data[0]).toMatchObject({ goalTitle: 'New Car', planned: 600, actual: 100 });
    // exercise the column renderers
    arg.tables.forEach((tbl) => tbl.columns.forEach((c) => (tbl.data as never[]).forEach((row) => c.render?.((row as never)[c.dataIndex as never], row as never, 0))));
  });

  it('the PDF carries real amounts even while privacy mode masks the screen', async () => {
    useData({ savingsGoals: [planned()] });
    const user = userEvent.setup();
    render(<Wrapper><PrivacyProvider><SavingsGoalsPage /></PrivacyProvider></Wrapper>);
    expect(screen.getByTestId('goal-card-goal1').textContent).toContain('\u2022\u2022\u2022\u2022');
    await user.click(screen.getByTestId('savings-pdf'));
    await waitFor(() => expect(downloadMultiTablePdf).toHaveBeenCalled());
    const arg = vi.mocked(downloadMultiTablePdf).mock.calls.at(-1)![0];
    const cells = arg.tables.flatMap((tbl) => tbl.columns.flatMap((c) => (tbl.data as never[]).map((row) => String(c.render ? c.render((row as never)[c.dataIndex as never], row as never, 0) : (row as never)[c.dataIndex as never]))));
    expect(cells.some((v) => v.startsWith('€'))).toBe(true);
    expect([...cells, ...(arg.additionalInfo ?? [])].some((v) => v.includes('\u2022'))).toBe(false);
  });

  it('reports a failed PDF export', async () => {
    vi.mocked(downloadMultiTablePdf).mockRejectedValueOnce(new Error('boom'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    render(<Wrapper><SavingsGoalsPage /></Wrapper>);
    await user.click(screen.getByTestId('savings-pdf'));
    await waitFor(() => expect(err).toHaveBeenCalled());
    err.mockRestore();
  });

  describe('privacy mode', () => {
    afterEach(() => localStorage.clear());
    it('masks the goal amounts by default and shows them once hiding is off', () => {
      const { unmount } = render(<Wrapper><PrivacyProvider><SavingsGoalsPage /></PrivacyProvider></Wrapper>);
      const card = screen.getByTestId('goal-card-goal1');
      expect(card.textContent).toContain('\u2022\u2022\u2022\u2022');
      expect(card.textContent).not.toMatch(/20000|5000/);
      unmount();
      localStorage.setItem('app.privacy', JSON.stringify({ hideAmounts: false }));
      render(<Wrapper><PrivacyProvider><SavingsGoalsPage /></PrivacyProvider></Wrapper>);
      expect(screen.getByTestId('goal-card-goal1').textContent).toMatch(/20000/);
    });
  });
});
