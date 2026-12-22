import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import type { AppData, SavingsGoal } from '../../types';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ verifyPin: vi.fn(), biometricEnabled: false }) }));
vi.mock('../../hooks/useResponsive', () => ({ useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 }) }));
vi.mock('../../utils/pdfExport', () => ({ downloadPdf: vi.fn(), downloadMultiTablePdf: vi.fn() }));
vi.mock('../../utils/currency', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/currency')>()),
  formatCurrency: vi.fn((v: number) => `E${v}`),
}));

import { useAppData } from '../../context/AppContext';
import SavingsGoalsPage from './SavingsGoalsPage';

// The page clock is pinned to 15 June 2026.
const iso = (ym: string) => new Date(`${ym}-01T00:00:00.000Z`).toISOString();
const goal = (id: string, over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id, title: id.toUpperCase(), targetAmount: 1000, priority: 1, isAchieved: false, remainingAmount: 1000, amountSavedSoFar: 0, currency: 'EUR',
  monthlyPlan: [], actualPlan: [], ...over,
});
const base = (over: Partial<AppData> = {}): AppData => ({
  savingsGoals: [goal('a', { priority: 1 }), goal('b', { priority: 2 })], savingsStatus: [], goals: [], todos: [],
  income: [{ name: 'A', salary: 3000, benefits: [] }], expenses: [{ name: 'Rent', amounts: { p1: 2000 }, source: 'salary' }], indiaExpenses: [], actualExpenses: [],
  activePeriodId: 'p1', expensePeriods: [{ id: 'p1', name: 'P1' }],
  settings: { eurToInrRate: 90, displayCurrency: 'EUR', baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', appName: 'Test', users: [], configDropdowns: {} },
  ...over,
} as unknown as AppData);

const updateData = vi.fn().mockResolvedValue(undefined);
const useData = (over: Partial<AppData> = {}) => vi.mocked(useAppData).mockReturnValue({ data: base(over), updateData, fetchData: vi.fn(), loading: false, error: null } as never);
const lastPatch = () => updateData.mock.calls[updateData.mock.calls.length - 1][0] as Partial<AppData>;
const renderPage = () => render(<MemoryRouter><App><SavingsGoalsPage /></App></MemoryRouter>);
/** Replaces the value of an antd number field. */
const setNum = async (user: ReturnType<typeof userEvent.setup>, el: HTMLElement, v: string) => {
  const input = (el.matches('input') ? el : within(el).getByRole('spinbutton')) as HTMLElement;
  await user.tripleClick(input);
  await user.keyboard(v);
};

describe('Savings allocation, long-term goals, review (finance)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
    useData();
  });
  afterEach(() => { vi.useRealTimers(); });

  it('month card shows "I can save" from income minus planned expenses, everything unallocated', () => {
    renderPage();
    const card = screen.getByTestId('month-allocation');
    expect(within(card).getByTestId('can-save-value')).toHaveTextContent('E1000');
    expect(within(card).getByTestId('unallocated')).toHaveTextContent('E1000');
  });

  it('shows the split by goal and the leftover when goals have planned amounts', () => {
    useData({ savingsGoals: [goal('a', { monthlyPlan: [{ month: iso('2026-06'), amount: 300 }] }), goal('b', { priority: 2, monthlyPlan: [{ month: iso('2026-06'), amount: 200 }] })] });
    renderPage();
    const card = screen.getByTestId('month-allocation');
    expect(within(card).getByTestId('unallocated')).toHaveTextContent('E500');
    expect(card).toHaveTextContent('A');
    expect(card.querySelectorAll('.sv-alloc__bar > span')).toHaveLength(2);
  });

  it('allocate sheet: split evenly, over-allocation only warns, save writes the plan and the typed amount', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('allocate-open'));
    await user.click(screen.getByTestId('allocate-split'));
    expect(screen.getByTestId('allocate-left')).toHaveTextContent('E0 left to allocate');
    expect(within(screen.getByTestId('allocate-row-a')).getByRole('spinbutton')).toHaveValue('500.00');

    // Allocating more than "I can save" warns but never blocks.
    await setNum(user, screen.getByTestId('allocate-input-a'), '800');
    await waitFor(() => expect(screen.getByTestId('allocate-over')).toHaveTextContent('Over by E300'));
    expect(screen.getByTestId('allocate-save')).toBeEnabled();

    await user.click(screen.getByTestId('allocate-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const patch = lastPatch();
    const goals = patch.savingsGoals as SavingsGoal[];
    expect(goals.find((g) => g.id === 'a')?.monthlyPlan).toEqual([{ month: new Date(2026, 5, 1).toISOString(), amount: 800 }]);
    expect(goals.find((g) => g.id === 'b')?.monthlyPlan[0].amount).toBe(500);
    expect(patch.canSave).toEqual({ '2026-06': 1000 });
  });

  it('clear all, steppers and a typed "I can save" that replaces the suggestion', async () => {
    useData({ savingsGoals: [goal('a', { monthlyPlan: [{ month: iso('2026-06'), amount: 200 }] }), goal('b', { priority: 2 })] });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('allocate-open'));
    expect(screen.getByTestId('allocate-summary')).toHaveTextContent('E200 of E1000 allocated');
    await user.click(screen.getByTestId('allocate-plus-b'));
    expect(within(screen.getByTestId('allocate-row-b')).getByRole('spinbutton')).toHaveValue('10.00');
    await user.click(screen.getByTestId('allocate-minus-b'));
    await user.click(screen.getByTestId('allocate-minus-b'));
    expect(within(screen.getByTestId('allocate-row-b')).getByRole('spinbutton')).toHaveValue('0.00');
    await setNum(user, screen.getByTestId('allocate-cansave'), '250');
    await waitFor(() => expect(screen.getByTestId('allocate-left')).toHaveTextContent('E50 left'));
    await user.click(screen.getByTestId('allocate-clear'));
    await waitFor(() => expect(screen.getByTestId('allocate-left')).toHaveTextContent('E250 left'));
    await user.click(screen.getByTestId('allocate-use-suggestion'));
    await waitFor(() => expect(screen.getByTestId('allocate-left')).toHaveTextContent('E1000 left'));
    await user.click(screen.getByTestId('allocate-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect((lastPatch().savingsGoals as SavingsGoal[])[0].monthlyPlan).toEqual([]);
  });

  it('shows the month by goal grid with planned over saved and totals', () => {
    useData({ savingsGoals: [goal('a', { monthlyPlan: [{ month: iso('2026-06'), amount: 300 }], actualPlan: [{ month: iso('2026-06'), amount: 300 }] }), goal('b', { priority: 2 })] });
    renderPage();
    const cell = screen.getByTestId('grid-cell-2026-06-a');
    expect(cell).toHaveTextContent('300');
    expect(cell.className).toContain('is-done');
    expect(within(screen.getByTestId('allocation-grid')).getAllByRole('row').length).toBeGreaterThan(14);
  });

  it('tapping a grid month opens that month', async () => {
    useData({ savingsGoals: [goal('a', { monthlyPlan: [{ month: iso('2026-06'), amount: 300 }] })] });
    const user = userEvent.setup();
    renderPage();
    await user.click(within(screen.getByTestId('grid-row-2026-06')).getByRole('button'));
    expect(await screen.findByTestId('month-sheet')).toBeInTheDocument();
  });

  it('list and timeline switch; long-term goals get their own group and chip', async () => {
    useData({ savingsGoals: [goal('a'), goal('b', { priority: 2, horizon: 'long-term', targetDate: '2029-01-01', startDate: '2026-01-01' })] });
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByTestId('goal-vessels')).toContainElement(screen.getByTestId('goal-card-a'));
    expect(screen.getByTestId('goal-vessels-long')).toContainElement(screen.getByTestId('goal-card-b'));
    await user.click(screen.getByTestId('goals-view-timeline'));
    expect(screen.getByTestId('goal-timeline-row-a')).toBeInTheDocument();
    expect(screen.getByTestId('goal-timeline-row-b')).toBeInTheDocument();
    expect(screen.queryByTestId('goal-card-a')).toBeNull();
    await user.click(screen.getByTestId('goals-view-list'));
    expect(screen.getByTestId('goal-card-a')).toBeInTheDocument();
  });

  it('keeps a flat list and the old disclosure when every goal is this year', () => {
    renderPage();
    expect(screen.queryByTestId('goal-vessels-long')).toBeNull();
  });

  it('the goal sheet has a Plan with a monthly amount rule row and the single-source note', async () => {
    const months = ['2026-06', '2026-07', '2026-08'].map((m) => ({ month: iso(m), amount: 250 }));
    useData({ savingsGoals: [goal('a', { monthlyPlan: months, actualPlan: [{ month: iso('2026-06'), amount: 250 }] })] });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('goal-card-a'));
    expect(screen.getByTestId('plan-amount-note')).toHaveTextContent('stored once');
    expect(screen.getByTestId('plan-summary')).toHaveTextContent('1 of 3 steps done');
    const run = screen.getByTestId('plan-run-2026-06');
    expect(run).toHaveTextContent('E250 every month');
    expect(screen.queryByTestId('plan-step-amt-2026-07')).toBeNull();
    await user.click(within(run).getByRole('button', { name: /every month/ }));
    expect(screen.getByTestId('plan-step-amt-2026-07')).toBeInTheDocument();
    expect(screen.getByTestId('plan-tick-amt-2026-06')).toBeDisabled();
  });

  it('adding an Amount step writes the same monthly plan the Allocate sheet uses', async () => {
    useData({ savingsGoals: [goal('a')] });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('goal-card-a'));
    await user.click(screen.getByTestId('plan-add-step'));
    await user.click(screen.getByTestId('step-kind-amount'));
    await user.click(screen.getByTestId('step-save'));
    expect(screen.getByTestId('step-error')).toHaveTextContent('amount above zero');
    await setNum(user, screen.getByTestId('step-amount'), '120');
    await user.click(screen.getByTestId('step-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect((lastPatch().savingsGoals as SavingsGoal[])[0].monthlyPlan).toEqual([{ month: new Date(2026, 5, 1).toISOString(), amount: 120 }]);
  });

  it('building an Even split template fills the monthly plan, keeping months that already have one', async () => {
    useData({ savingsGoals: [goal('a', { monthlyPlan: [{ month: iso('2026-07'), amount: 999 }] })] });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('goal-card-a'));
    await user.click(screen.getByTestId('plan-template-open'));
    await setNum(user, screen.getByTestId('template-total'), '1200');
    await waitFor(() => expect(screen.getByTestId('template-preview')).toHaveTextContent('Preview: 12 steps'));
    await user.click(screen.getByTestId('template-create'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const plan = (lastPatch().savingsGoals as SavingsGoal[])[0].monthlyPlan;
    expect(plan).toHaveLength(12);
    expect(plan.find((m) => m.month.startsWith('2026-07'))?.amount).toBe(999);
    expect(plan.filter((m) => m.amount === 100)).toHaveLength(11);
  });

  it('the edit form shows the horizon of an older goal from its plan and saves it with the new fields', async () => {
    useData({ savingsGoals: [goal('a', { title: 'Holiday', monthlyPlan: [{ month: iso('2029-02'), amount: 50 }] })] });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('goal-card-a'));
    await user.click(screen.getByTestId('segmented-tab-edit'));
    expect(within(screen.getByTestId('goal-form')).getByText('Long term', { selector: '.ant-select-content-value, .ant-select-selection-item' })).toBeInTheDocument();
    await user.click(screen.getByTestId('goal-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect((lastPatch().savingsGoals as SavingsGoal[])[0]).toMatchObject({ id: 'a', horizon: 'long-term' });
  });

  it('year-end review on the Savings screen carries over, drops and keeps dropped goals out of the lists', async () => {
    useData({ savingsGoals: [goal('a'), goal('b', { priority: 2 })] });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('goals-review-finance'));
    await user.click(screen.getByTestId('review-b-dropped'));
    await user.click(screen.getByTestId('review-apply'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const saved = lastPatch().savingsGoals as SavingsGoal[];
    expect(saved.map((g) => g.id)).toEqual(['a', 'b']);
    expect(saved[1].droppedAt).toBeDefined();
    expect(saved[0].reviews?.[0].outcome).toBe('carried');
  });

  it('dropped goals disappear from lists but are written back with every save', async () => {
    useData({ savingsGoals: [goal('a'), goal('b', { priority: 2, droppedAt: '2026-01-01T00:00:00.000Z' })] });
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByTestId('goal-card-b')).toBeNull();
    await user.click(screen.getByTestId('allocate-open'));
    await user.click(screen.getByTestId('allocate-save'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect((lastPatch().savingsGoals as SavingsGoal[]).map((g) => g.id)).toEqual(['a', 'b']);
  });
});
