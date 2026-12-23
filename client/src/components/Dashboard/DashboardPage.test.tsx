import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useAppData } from '../../context/AppContext';
import { downloadPdf } from '../../utils/pdfExport';
import type { AppData, EMIEntry, TodoItem } from '../../types';

vi.mock('../../context/AppContext', () => ({
  useAppData: vi.fn(),
}));

const privacy = vi.hoisted(() => ({ masked: false }));
vi.mock('../../context/PrivacyContext', () => ({
  useMask: () => ({ masked: privacy.masked, mask: (text: string) => (privacy.masked ? '••••' : text) }),
}));

vi.mock('../../utils/pdfExport', () => ({
  downloadPdf: vi.fn().mockResolvedValue(null),
  downloadMultiTablePdf: vi.fn(),
}));

vi.mock('../../utils/currency', () => ({
  formatMoney: vi.fn((v: number) => `C${Math.round(v)}`),
  formatAmountInCurrency: vi.fn((v: number, code: string) => `${code}${Math.round(v)}`),
}));

import '../../i18n';
import DashboardPage from './DashboardPage';

// Fixed clock: Thursday 15 May 2031, 09:00 local.
const NOW = new Date(2031, 4, 15, 9, 0, 0);
const MONTH = 'May 2031';

const emiEntry = (month: string, paid: boolean, closingBalance = 0): EMIEntry => ({
  month, principalAmount: 5000, emiAmount: 100, interestPaid: 0, principlePaid: 0, closingBalance, closingBalanceWithPayment: 0,
  interestPaidSoFar: 0, preclosureAmount: 0, principalPaidSoFar: 0, partClosure: null, paid,
});

const baseData = (): AppData => ({
  income: [{ name: 'Salary', salary: 4000, benefits: [{ type: 'Food Card', amount: 150 }] }],
  totalIncome: 4150,
  expenses: [{ name: 'Rent', amounts: { period1: 1200 }, source: 'salary' }],
  expensePeriods: [{ id: 'period1', name: 'Period 1' }],
  activePeriodId: 'period1',
  savingsGoals: [
    { id: 'goal1', title: 'New Car', targetAmount: 20000, amountSavedSoFar: 5000, priority: 1, isAchieved: false, remainingAmount: 15000, currency: 'EUR', monthlyPlan: [{ month: '2031-08-01', amount: 300 }], actualPlan: [] },
  ],
  savingsStatus: [],
  loanTransactions: [],
  homeLoan: { loanPrincipal: 200000, annualInterestRate: 0.08, loanStartDate: new Date(2030, 0, 18).toISOString(), useCalculatedEMI: true, loanSanctioned: 200000, prepaymentAmount: 0, interestRate: 8, loanTenureMonths: 240, loanRegion: 'Belgium' },
  constructionTransactions: [],
  constructionSummary: {} as AppData['constructionSummary'],
  emiSchedule: [],
  actualExpenses: [{ name: 'Rent', planned: 1200, actual: 900, month: MONTH }],
  budgetLimits: [{ id: 'b1', category: 'Rent', monthlyLimit: 1200 }],
  budgetAlerts: [],
  todos: [],
  notes: [],
  personalInfo: [],
  credentials: [],
  fitnessEntries: [],
  workoutPlans: [],
  settings: {
    displayCurrency: 'EUR',
    baseCurrencyCode: 'EUR',
    appName: 'Test App',
    locale: 'en',
    nickname: 'Sam',
    regions: [{ id: 'r1', name: 'Belgium' }],
    users: [],
    configDropdowns: { expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [], noteCategories: [], customCostCategories: [], benefitTypes: [], familyMembers: [] },
  },
});

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}{loc.search}</div>;
}

const setCtx = (data: AppData | null, over: Record<string, unknown> = {}) => {
  vi.mocked(useAppData).mockReturnValue({ data, updateData: vi.fn(), fetchData: vi.fn(), loading: false, error: null, isOffline: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn(), ...over } as never);
};
const renderDash = (data: AppData | null = baseData(), over: Record<string, unknown> = {}) => {
  setCtx(data, over);
  return render(<MemoryRouter><App><DashboardPage /><Probe /></App></MemoryRouter>);
};
const originalMatchMedia = window.matchMedia;
const at = (h: number) => vi.setSystemTime(new Date(2031, 4, 15, h, 0, 0));

const todoRow = (id: string, over: Partial<TodoItem> = {}): TodoItem =>
  ({ id, name: id, priority: 'medium', status: 'in progress', isAppointment: false, ...over });
const overdueTodo = (id: string, day: number, name = id): TodoItem =>
  todoRow(id, { name, status: 'yet to start', isAppointment: true, appointmentDate: new Date(2031, 4, day).toISOString() });
const walk = (id: string, day: number, steps: number, healthKitSteps?: number) =>
  ({ id, startTime: new Date(2031, 4, day, 7).toISOString(), endTime: '', durationSec: 0, distanceKm: 0, avgPaceMinPerKm: 0, caloriesBurned: 0, steps, healthKitSteps, route: [] });

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    privacy.masked = false;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    // Reduced motion: CountUp renders its final value at once (the animation itself is covered in CountUp.test.tsx).
    window.matchMedia = ((q: string) => ({
      matches: q.includes('reduce'), media: q, onchange: null,
      addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => { vi.useRealTimers(); window.matchMedia = originalMatchMedia; });

  describe('states', () => {
    it('shows an empty state with a link to import data when there is no data', () => {
      renderDash(null);
      expect(screen.getByText(/No data loaded/i)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('empty-state-action'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/profile');
    });
    it('shows busy skeleton tiles while loading', () => {
      const { container } = renderDash(null, { loading: true });
      expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(screen.getAllByTestId('skeleton-card')).toHaveLength(4);
      expect(screen.getByTestId('dashboard-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('tile-month')).not.toBeInTheDocument();
    });
    it('shows the error state with a retry that refetches', () => {
      const fetchData = vi.fn();
      renderDash(null, { error: 'boom', fetchData });
      fireEvent.click(screen.getByTestId('error-state-retry'));
      expect(fetchData).toHaveBeenCalled();
    });
  });

  describe('header', () => {
    it('greets by hour with the nickname and shows the locale date', () => {
      const { unmount } = renderDash();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Good morning, Sam');
      expect(screen.getByTestId('dashboard-date')).toHaveTextContent(new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' }).format(NOW));
      unmount();
      at(14);
      const second = renderDash();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Good afternoon, Sam');
      second.unmount();
      at(21);
      renderDash();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Good evening, Sam');
    });
    it('falls back to the user name and omits the comma when no name is set', () => {
      const d = baseData();
      d.settings.nickname = '';
      d.settings.userName = 'Alex';
      const { unmount } = renderDash(d);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Good morning, Alex');
      unmount();
      d.settings.userName = '';
      renderDash(d);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good morning');
    });
    it('has no PDF button (export lives on the Expenses page)', () => {
      renderDash();
      expect(screen.queryByTestId('dashboard-pdf')).toBeNull();
      expect(screen.queryByRole('button', { name: /pdf/i })).toBeNull();
      expect(downloadPdf).not.toHaveBeenCalled();
    });
  });

  describe('layout', () => {
    it('renders the greeting first, then Next 7 days, then This month, Steps, To-Do in the Today grid, the all-clear row and Goals below', () => {
      const { container } = renderDash();
      const order = Array.from(container.querySelectorAll('section[aria-labelledby="pp-ov-today-label"] .pp-ov-grid > [data-testid]')).map((n) => n.getAttribute('data-testid'));
      expect(order).toEqual(['tile-month', 'tile-steps', 'tile-todo']);
      const all = Array.from(container.querySelectorAll('[data-testid="tile-todo"],[data-testid="all-clear"],[data-testid="tile-goals"]')).map((n) => n.getAttribute('data-testid'));
      expect(all).toEqual(['tile-todo', 'all-clear', 'tile-goals']);
      const page = container.querySelector('[data-testid="dashboard-page"]')!;
      expect(page.firstElementChild!.tagName).toBe('HEADER');
      expect(page.firstElementChild).toHaveTextContent(/Good (morning|afternoon|evening)/);
      expect(page.children[1]).toContainElement(screen.getByTestId('tile-week'));
      expect(screen.getByRole('heading', { level: 2, name: 'Today' })).toBeInTheDocument();
    });
    it('Next 7 days: lists events and legacy appointments of the coming week, soonest first, with a link to the calendar', () => {
      const d = baseData();
      d.events = [
        { id: 'e1', title: 'Sofie birthday', kind: 'important', date: '2020-05-17', repeat: 'yearly', remindDays: [] },
        { id: 'e2', title: 'Next month thing', kind: 'important', date: '2031-06-20', repeat: 'none', remindDays: [] },
      ];
      d.todos = [todoRow('a', { name: 'Dentist', status: 'yet to start', isAppointment: true, appointmentDate: '2031-05-15', appointmentTime: '14:30' })];
      renderDash(d);
      const tile = screen.getByTestId('tile-week');
      expect(tile).toHaveTextContent('Next 7 days');
      expect(tile).toHaveTextContent('2 items');
      expect(tile.textContent!.indexOf('Dentist')).toBeLessThan(tile.textContent!.indexOf('Sofie birthday'));
      expect(tile).toHaveTextContent('2:30 PM');
      expect(tile).toHaveTextContent('In 2 days');
      expect(tile).not.toHaveTextContent('Next month thing');
      fireEvent.click(tile);
      expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=calendar');
    });
    it('Next 7 days: shows a later date once its reminder is active, and +N more beyond three', () => {
      const d = baseData();
      d.events = [
        { id: 'tax', title: 'House tax', kind: 'important', date: '2031-06-10', repeat: 'none', remindDays: [30] },
        ...[16, 17, 18, 19].map((day) => ({ id: `x${day}`, title: `Thing ${day}`, kind: 'important' as const, date: `2031-05-${day}`, repeat: 'none' as const, remindDays: [] })),
      ];
      renderDash(d);
      expect(screen.getByTestId('tile-week')).toHaveTextContent('5 items');
      expect(screen.getByTestId('tile-week')).toHaveTextContent('+2 more');
    });
    it('Next 7 days: calm empty state with an add shortcut', () => {
      renderDash();
      expect(screen.getByTestId('tile-week')).toHaveTextContent('Nothing in the next 7 days');
      fireEvent.click(screen.getByTestId('week-empty-add'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=calendar&add=1');
    });
    it('puts the greeting first, then Next 7 days, then the attention section above the other tiles', () => {
      const d = baseData();
      d.todos = [overdueTodo('t1', 10)];
      const { container } = renderDash(d);
      const sections = Array.from(container.querySelectorAll('section'));
      expect(container.querySelector('header')!.compareDocumentPosition(sections[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(sections[0]).toContainElement(screen.getByTestId('tile-week'));
      expect(sections[1]).toContainElement(screen.getByTestId('tile-month'));
      expect(sections[2]).toContainElement(screen.getByTestId('attn-todo-overdue'));
      expect(sections[3]).toContainElement(screen.getByTestId('tile-goals'));
      expect(screen.getByRole('heading', { level: 2, name: 'Needs attention' })).toBeInTheDocument();
    });
    it('archived completed items never change the to-do counts or the attention rows', () => {
      const plain = baseData();
      plain.todos = [overdueTodo('t1', 10), todoRow('act1')];
      const first = renderDash(plain);
      const attn = screen.getByTestId('attn-todo-overdue').textContent;
      const tile = screen.getByTestId('tile-todo').textContent;
      first.unmount();
      const withArchive = baseData();
      withArchive.todos = [
        ...plain.todos,
        todoRow('arch1', { status: 'done', archivedAt: new Date(2031, 3, 1).toISOString(), isAppointment: true, appointmentDate: new Date(2031, 3, 1).toISOString() }),
        todoRow('arch2', { status: 'done', completedAt: new Date(2031, 3, 1).toISOString(), archivedAt: new Date(2031, 3, 2).toISOString() }),
      ];
      renderDash(withArchive);
      expect(screen.getByTestId('attn-todo-overdue').textContent).toBe(attn);
      expect(screen.getByTestId('tile-todo').textContent).toBe(tile);
    });
    it('has no finance detail left on the dashboard', () => {
      renderDash();
      ['hero-summary', 'spend-overview', 'half-gauge', 'tile-money', 'tile-loan', 'tile-fitness', 'tile-notes', 'savings-sparkline']
        .forEach((id) => expect(screen.queryByTestId(id)).not.toBeInTheDocument());
    });
    it('opens the quick-add sheet from the header and routes to the chosen add form', () => {
      renderDash();
      fireEvent.click(screen.getByTestId('dashboard-quick-add'));
      fireEvent.click(screen.getByTestId('quick-add-expense'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/expenses?add=1');
    });
  });

  describe('attention rows and all-clear', () => {
    it('shows "All clear" when nothing needs attention', () => {
      renderDash();
      expect(screen.getByTestId('all-clear')).toHaveTextContent('All clear');
      expect(screen.getByTestId('all-clear')).toHaveTextContent('Nothing needs your attention right now.');
      expect(screen.queryByRole('heading', { level: 2, name: 'Needs attention' })).not.toBeInTheDocument();
    });

    it('lists overdue to-dos then an upcoming EMI, with the oldest overdue name as the sub-line', () => {
      const d = baseData();
      d.todos = [overdueTodo('t1', 10, 'Old'), overdueTodo('t2', 12, 'Newer'), overdueTodo('t3', 11, 'Mid')];
      d.emiSchedule = [emiEntry('Apr 2031', true, 4000), emiEntry(MONTH, false)];
      const { container } = renderDash(d);
      const rows = Array.from(container.querySelectorAll('.pp-ov-attnlist > button')).map((b) => b.getAttribute('data-testid'));
      expect(rows).toEqual(['attn-todo-overdue', 'attn-emi-soon']);
      expect(screen.getByTestId('attn-todo-overdue')).toHaveTextContent('3 overdue to-dos');
      expect(screen.getByTestId('attn-todo-overdue')).toHaveTextContent('Old +2');
      expect(screen.getByTestId('attn-todo-overdue')).toHaveClass('pp-tone-bad');
      expect(screen.getByTestId('attn-emi-soon')).toHaveTextContent('EMI due in 3 days');
      expect(screen.getByTestId('attn-emi-soon')).toHaveClass('pp-tone-warn');
      expect(screen.queryByTestId('all-clear')).not.toBeInTheDocument();
    });

    it('builds no EMI attention row when the Loans module is off (the data is kept)', () => {
      const d = baseData();
      d.settings.modules = { loans: false };
      d.emiSchedule = [emiEntry('Apr 2031', true, 4000), emiEntry(MONTH, false)];
      renderDash(d);
      expect(screen.queryByTestId('attn-emi-soon')).not.toBeInTheDocument();
      expect(screen.queryByTestId('attn-emi-overdue')).not.toBeInTheDocument();
      expect(d.emiSchedule).toHaveLength(2);
    });

    it('shows only the todo name when exactly one is overdue', () => {
      const d = baseData();
      d.todos = [overdueTodo('t1', 10, 'Old')];
      renderDash(d);
      expect(screen.getByTestId('attn-todo-overdue')).toHaveTextContent('1 overdue to-dosOld');
      expect(screen.getByTestId('attn-todo-overdue')).not.toHaveTextContent('+');
    });

    it('puts an overdue unpaid EMI first, with the day count', () => {
      const d = baseData();
      d.todos = [overdueTodo('t1', 10)];
      d.emiSchedule = [emiEntry('Apr 2031', false)];
      const { container } = renderDash(d);
      const rows = Array.from(container.querySelectorAll('.pp-ov-attnlist > button')).map((b) => b.getAttribute('data-testid'));
      expect(rows).toEqual(['attn-emi-overdue', 'attn-todo-overdue']);
      expect(screen.getByTestId('attn-emi-overdue')).toHaveTextContent('EMI overdue by 27 days');
      expect(screen.getByTestId('attn-emi-overdue')).toHaveClass('pp-tone-bad');
    });

    it('says "EMI due today" in the bad tone on the due day', () => {
      const d = baseData();
      d.homeLoan.loanStartDate = new Date(2030, 0, 15).toISOString();
      d.emiSchedule = [emiEntry(MONTH, false)];
      renderDash(d);
      expect(screen.getByTestId('attn-emi-soon')).toHaveTextContent('EMI due today');
      expect(screen.getByTestId('attn-emi-soon')).toHaveClass('pp-tone-bad');
    });

    it('does not flag an EMI more than 7 days away', () => {
      const d = baseData();
      d.homeLoan.loanStartDate = new Date(2030, 0, 28).toISOString();
      d.emiSchedule = [emiEntry(MONTH, false)];
      renderDash(d);
      expect(screen.queryByTestId('attn-emi-soon')).not.toBeInTheDocument();
      expect(screen.getByTestId('all-clear')).toBeInTheDocument();
    });

    it.each([
      ['attn-todo-overdue', '/planner?tab=appointments'],
      ['attn-emi-soon', '/loans'],
    ])('row %s opens %s', (id, route) => {
      const d = baseData();
      d.todos = [overdueTodo('t1', 10)];
      d.emiSchedule = [emiEntry(MONTH, false)];
      renderDash(d);
      fireEvent.click(screen.getByTestId(id));
      expect(screen.getByTestId('loc')).toHaveTextContent(route);
    });

    it('overdue EMI row opens /loans', () => {
      const d = baseData();
      d.emiSchedule = [emiEntry('Apr 2031', false)];
      renderDash(d);
      fireEvent.click(screen.getByTestId('attn-emi-overdue'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/loans');
    });

    it('an over-plan month counts as attention (no all-clear) without adding a row', () => {
      const d = baseData();
      d.actualExpenses = [{ name: 'Rent', planned: 1200, actual: 1500, month: MONTH }];
      renderDash(d);
      expect(screen.queryByTestId('all-clear')).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 2, name: 'Needs attention' })).not.toBeInTheDocument();
    });
  });

  describe('This month tile', () => {
    const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(NOW);
    it('within plan: ok tone, named "Spending" with the month underneath, basis chip, pouch and three figures', () => {
      renderDash();
      const tile = screen.getByTestId('tile-month');
      expect(tile).toHaveClass('pp-tone-ok');
      expect(tile).not.toHaveClass('pp-ov-tile--hero');
      expect(within(tile).getByText('Spending')).toBeInTheDocument();
      expect(within(tile).getByText(monthLabel)).toHaveClass('pp-ov-month__period');
      expect(tile).toHaveTextContent('Based on actuals');
      expect(within(tile).getByTestId('month-left')).toHaveTextContent('LeftC300');
      expect(within(tile).getByTestId('month-planned-fig')).toHaveTextContent('PlannedC1200');
      expect(within(tile).getByTestId('month-spent-fig')).toHaveTextContent('SpentC900');
      expect(within(tile).queryByTestId('month-legend')).toBeNull();
      expect(tile).not.toHaveTextContent('Left to save');
      expect(within(tile).getByTestId('month-bag')).toHaveAttribute('data-state', 'under');
      expect(within(tile).getByTestId('month-pouch')).toHaveAttribute('aria-label', 'Money bag: within plan');
      expect(within(tile).getByTestId('pouch-planned')).toBeInTheDocument();
      expect(within(tile).getByTestId('pouch-spent')).toBeInTheDocument();
      expect(tile).not.toHaveAttribute('data-attn');
      expect(tile).toHaveAttribute('aria-label', `Spending: ${monthLabel}, Within plan, Planned C1200, Spent C900, Left C300. Open Expenses`);
    });

    it('the pouch sits left of three figures in Left, Planned, Spent order, each with a 16px-class value', () => {
      renderDash();
      const tile = screen.getByTestId('tile-month');
      const figs = Array.from(tile.querySelectorAll('.pp-ov-month__fig')).map((el) => el.getAttribute('data-testid'));
      expect(figs).toEqual(['month-left', 'month-planned-fig', 'month-spent-fig']);
      const row = within(tile).getByTestId('month-bag').parentElement;
      expect(row).toHaveClass('pp-ov-month__row');
      expect(row?.querySelector('.pp-ov-month__figs')).not.toBeNull();
      expect(within(tile).getByTestId('month-spent-fig').querySelector('.pp-ov-month__dot--spent')).not.toBeNull();
    });

    it('over plan: bad tone, promoted, "Over by" the overspend, no wave, coins or motion', () => {
      const d = baseData();
      d.actualExpenses = [{ name: 'Rent', planned: 1200, actual: 1500, month: MONTH }];
      renderDash(d);
      const tile = screen.getByTestId('tile-month');
      expect(tile).toHaveClass('pp-tone-bad');
      expect(tile).toHaveAttribute('data-attn', 'true');
      expect(within(tile).getByTestId('month-left')).toHaveTextContent('Over byC300');
      expect(within(tile).getByTestId('month-left')).toHaveClass('pp-ov-month__fig--over');
      expect(within(tile).getByTestId('month-spent-fig')).toHaveTextContent('SpentC1500');
      expect(within(tile).getByTestId('month-bag')).toHaveAttribute('data-state', 'over');
      expect(within(tile).queryByTestId('bag-wave')).toBeNull();
      expect(tile.querySelector('.pp-wave, .pp-bag__coins')).toBeNull();
      expect(tile).toHaveAttribute('aria-label', `Needs attention: Spending: ${monthLabel}, Over plan, Planned C1200, Spent C1500, Over by C300. Open Expenses`);
    });

    it('nothing entered yet: the full plan is left and the basis says plan', () => {
      const d = baseData();
      d.actualExpenses = [];
      renderDash(d);
      const tile = screen.getByTestId('tile-month');
      expect(tile).toHaveClass('pp-tone-ok');
      expect(tile).toHaveTextContent('Based on plan');
      expect(within(tile).getByTestId('month-left')).toHaveTextContent('LeftC1200');
      expect(within(tile).queryByTestId('pouch-spent')).toBeNull();
    });

    it('no plan: neutral, compact, with a hint and no legend', () => {
      const d = baseData();
      d.expenses = [];
      d.actualExpenses = [];
      renderDash(d);
      const tile = screen.getByTestId('tile-month');
      expect(tile).toHaveClass('pp-tone-neutral');
      expect(tile).toHaveTextContent('No plan yet');
      expect(tile).toHaveTextContent('Add planned expenses');
      expect(within(tile).queryByTestId('month-left')).toBeNull();
      expect(within(tile).queryByTestId('month-planned-fig')).toBeNull();
      expect(within(tile).queryByTestId('month-spent-fig')).toBeNull();
      expect(within(tile).getByTestId('month-bag')).toHaveAttribute('data-state', 'none');
      expect(tile.parentElement).toHaveAttribute('data-month', 'none');
    });

    it('has no budget-limit concept: limits are ignored and "No budget set" never shows', () => {
      const d = baseData();
      d.budgetLimits = [];
      renderDash(d);
      expect(screen.getByTestId('tile-month')).toHaveClass('pp-tone-ok');
      expect(screen.queryByText(/No budget set/)).toBeNull();
      expect(screen.queryByTestId('tile-budget')).toBeNull();
    });

    it('only counts the current month ("MMMM YYYY")', () => {
      const d = baseData();
      d.actualExpenses = [{ name: 'Rent', planned: 1200, actual: 5000, month: 'April 2031' }];
      renderDash(d);
      expect(within(screen.getByTestId('tile-month')).getByTestId('month-left')).toHaveTextContent('LeftC1200');
      expect(screen.getByTestId('tile-month')).toHaveClass('pp-tone-ok');
    });

    it('hides every amount while privacy mode is on, in the tile and in its spoken label', () => {
      privacy.masked = true;
      renderDash();
      const tile = screen.getByTestId('tile-month');
      expect(within(tile).getByTestId('month-left')).not.toHaveTextContent('C300');
      expect(within(tile).getByTestId('month-left')).toHaveTextContent('••••');
      expect(within(tile).getByTestId('month-planned-fig')).toHaveTextContent('••••');
      expect(within(tile).getByTestId('month-spent-fig')).toHaveTextContent('••••');
      expect(within(tile).getByTestId('month-spent-fig')).not.toHaveTextContent('C900');
      expect(tile.getAttribute('aria-label')).not.toMatch(/C\d/);
    });

    it('opens /expenses', () => {
      renderDash();
      fireEvent.click(screen.getByTestId('tile-month'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/expenses');
    });
  });

  describe('Steps tile', () => {
    it('no steps today: "No steps yet", a ring at zero and a "Start a walk" button (tile is a group)', () => {
      renderDash();
      const tile = screen.getByTestId('tile-steps');
      expect(tile).toHaveAttribute('role', 'group');
      expect(tile).toHaveTextContent('No steps yet');
      expect(tile).toHaveTextContent('0%');
      expect(within(tile).getByTestId('mini-ring')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('steps-start-walk'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/fitness?sheet=steps');
    });

    it('sessions on other days do not count as today', () => {
      const d = baseData();
      d.walkSessions = [walk('w0', 14, 9000), walk('w1', 16, 9000)];
      renderDash(d);
      expect(screen.getByTestId('tile-steps')).toHaveTextContent('No steps yet');
    });

    it('uses the effective-dated step goal for today, not the base stepsPerDay', () => {
      const d = baseData();
      d.walkSessions = [walk('w1', 15, 2000)];
      d.settings = { ...d.settings, fitness: { ...(d.settings as any).fitness, targets: { stepsPerDay: 10000, stepsPerDayHistory: [{ from: '2031-05', amount: 8000 }] } } } as typeof d.settings;
      renderDash(d);
      expect(screen.getByTestId('tile-steps')).toHaveTextContent('of 8,000 steps');
    });

    it('shows today steps (HealthKit wins over counted), the goal and the percent; the tile opens /fitness', () => {
      const d = baseData();
      d.walkSessions = [walk('w1', 15, 2000, 2500), walk('w0', 14, 9000)];
      renderDash(d);
      const tile = screen.getByTestId('tile-steps');
      expect(tile.tagName).toBe('BUTTON');
      expect(tile).toHaveTextContent('2,500');
      expect(tile).toHaveTextContent('of 10,000 steps');
      expect(tile).toHaveTextContent('25%');
      expect(tile).not.toHaveTextContent('Goal reached');
      expect(tile).toHaveClass('pp-tone-accent');
      expect(tile).toHaveAttribute('aria-label', 'Steps: 2,500, of 10,000 steps. Open Steps');
      expect(screen.queryByTestId('steps-start-walk')).not.toBeInTheDocument();
      fireEvent.click(tile);
      expect(screen.getByTestId('loc')).toHaveTextContent('/fitness');
    });

    it('adds up several sessions today', () => {
      const d = baseData();
      d.walkSessions = [walk('w1', 15, 2000), walk('w2', 15, 1500)];
      renderDash(d);
      expect(screen.getByTestId('tile-steps')).toHaveTextContent('3,500');
    });

    it('reaching the goal turns the tile ok and shows a "Goal reached" chip at 100%', () => {
      const d = baseData();
      d.walkSessions = [walk('w1', 15, 12500)];
      renderDash(d);
      const tile = screen.getByTestId('tile-steps');
      expect(tile).toHaveClass('pp-tone-ok');
      expect(tile).toHaveTextContent('Goal reached');
      expect(tile).toHaveTextContent('100%');
      expect(tile.querySelector('.pp-ring')).toHaveClass('is-reached');
      expect(tile).toHaveAttribute('aria-label', expect.stringContaining('Goal reached'));
    });

    it('formats step counts in the settings locale', () => {
      const d = baseData();
      d.settings.locale = 'nl';
      d.walkSessions = [walk('w1', 15, 12345)];
      renderDash(d);
      expect(screen.getByTestId('tile-steps')).toHaveTextContent((12345).toLocaleString('nl'));
    });

    it('fills the ring to the share of the goal after mount', async () => {
      const d = baseData();
      d.walkSessions = [walk('w1', 15, 5000)];
      renderDash(d);
      const fill = () => screen.getByTestId('tile-steps').querySelector('.pp-ov-ring__fill') as SVGCircleElement;
      const c = 2 * Math.PI * 16;
      await waitFor(() => expect(Number(fill().getAttribute('stroke-dashoffset'))).toBeCloseTo(c * 0.5));
    });
  });

  describe('To-Do tile', () => {
    it('empty: calm "Nothing in action" state with an add button that opens the add form', () => {
      renderDash();
      const tile = screen.getByTestId('tile-todo');
      expect(tile).toHaveAttribute('role', 'group');
      expect(tile).toHaveClass('pp-tone-ok');
      expect(tile).toHaveTextContent('Nothing in action');
      expect(tile).toHaveTextContent('Enjoy the calm, or plan something');
      expect(tile.querySelector('.pp-ov-todoitem')).toBeNull();
      fireEvent.click(screen.getByTestId('todo-empty-add'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=tasks&add=1');
    });

    it('open tasks that are neither in progress nor due today stay out of the list', () => {
      const d = baseData();
      d.todos = [todoRow('t1', { status: 'yet to start' }), todoRow('t2', { status: 'blocked' }), todoRow('t3', { status: 'done' })];
      renderDash(d);
      expect(screen.getByTestId('tile-todo')).toHaveTextContent('Nothing in action');
    });

    it('lists in-progress tasks and today appointments, appointments first with their time, and opens the Planner tasks tab', () => {
      const d = baseData();
      d.todos = [
        todoRow('t1', { name: 'Write report', priority: 'high' }),
        todoRow('t2', { name: 'Dentist', status: 'yet to start', priority: 'low', isAppointment: true, appointmentDate: new Date(2031, 4, 15, 14).toISOString(), appointmentTime: '14:30' }),
        todoRow('t3', { name: 'Done thing', status: 'done' }),
      ];
      renderDash(d);
      const tile = screen.getByTestId('tile-todo');
      expect(tile.tagName).toBe('BUTTON');
      expect(tile).toHaveClass('pp-tone-accent');
      expect(tile).toHaveTextContent('2 in action');
      const items = Array.from(tile.querySelectorAll('.pp-ov-todoitem'));
      expect(items.map((i) => i.querySelector('.pp-ov-ellipsis')?.textContent)).toEqual(['Dentist', 'Write report']);
      expect(items[0].querySelector('small')?.textContent).toMatch(/2:30\s?PM/);
      expect(items[1].querySelector('small')).toBeNull();
      expect(items[1]).toHaveAttribute('data-priority', 'high');
      expect(tile).not.toHaveTextContent('Done thing');
      expect(tile).toHaveAttribute('aria-label', 'To-Do: 2 in action, Dentist, Write report. Open To-Do');
      fireEvent.click(tile);
      expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=tasks');
    });

    it('shows at most three items and "+N more"', () => {
      const d = baseData();
      d.todos = ['a', 'b', 'c', 'd', 'e'].map((n) => todoRow(n, { name: `Task ${n}` }));
      renderDash(d);
      const tile = screen.getByTestId('tile-todo');
      expect(tile).toHaveTextContent('5 in action');
      expect(tile.querySelectorAll('.pp-ov-todoitem')).toHaveLength(3);
      expect(tile).toHaveTextContent('+2 more');
    });

    it('overdue appointments live in the attention row, not in the list', () => {
      const d = baseData();
      d.todos = [overdueTodo('t1', 10, 'Old')];
      renderDash(d);
      const tile = screen.getByTestId('tile-todo');
      expect(tile).toHaveTextContent('Nothing in action');
      expect(tile).not.toHaveTextContent('Old');
    });
  });

  describe('Goals tile', () => {
    it('on track: ok tone, hint and one vessel per open goal with its percent', () => {
      renderDash();
      const tile = screen.getByTestId('tile-goals');
      expect(tile).toHaveClass('pp-tone-ok', 'pp-ov-tile--wide');
      expect(tile).toHaveAttribute('role', 'group');
      expect(tile).toHaveTextContent('On track');
      expect(tile).toHaveTextContent('All goals on plan');
      const v = screen.getByTestId('goal-vessel-goal1');
      expect(v).toHaveTextContent('New Car');
      expect(v).toHaveTextContent('25%');
      expect(v).toHaveAttribute('aria-label', 'New Car: 25%. Open Savings Goals');
      expect(within(v).getByTestId('vessel').querySelector('svg')).toHaveAttribute('height', '88');
      expect(within(v).queryByText('Behind plan')).not.toBeInTheDocument();
      expect(tile).not.toHaveAttribute('data-attn');
      fireEvent.click(v);
      expect(screen.getByTestId('loc')).toHaveTextContent('/savings');
    });

    it('"View all" opens /savings', () => {
      renderDash();
      fireEvent.click(screen.getByTestId('goals-view-all'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/savings');
    });

    it('behind plan: warn tone, promoted, chip with the goal name and a "Behind plan" chip on its vessel', () => {
      const d = baseData();
      d.savingsGoals[0].monthlyPlan = [{ month: '2031-04-01', amount: 300 }]; // planned before this month, nothing saved
      renderDash(d);
      const tile = screen.getByTestId('tile-goals');
      expect(tile).toHaveClass('pp-tone-warn');
      expect(tile).toHaveAttribute('data-attn', 'true');
      expect(tile).toHaveTextContent('Needs attention');
      expect(within(screen.getByTestId('goal-vessel-goal1')).getByText('Behind plan')).toBeInTheDocument();
      expect(tile).toHaveAttribute('aria-label', 'Needs attention: Goals: Needs attention, New Car. Open Savings Goals');
      expect(screen.queryByTestId('all-clear')).not.toBeInTheDocument();
    });

    it('behind plan: names two goals and counts the rest, and shows at most four vessels', () => {
      const d = baseData();
      const mk = (id: string, priority: number) => ({ ...d.savingsGoals[0], id, title: `Goal ${id}`, priority, monthlyPlan: [{ month: '2031-04-01', amount: 100 }], actualPlan: [] });
      d.savingsGoals = [mk('g1', 1), mk('g2', 2), mk('g3', 3), mk('g4', 4), mk('g5', 5)];
      renderDash(d);
      const tile = screen.getByTestId('tile-goals');
      const head = within(tile).getAllByTestId('chip').filter((c) => !c.closest('.pp-ov-vessel')).map((c) => c.textContent);
      expect(head).toEqual(['Goal g1', 'Goal g2', '+3']);
      expect(tile.querySelectorAll('[data-testid^="goal-vessel-"]')).toHaveLength(4);
      expect(screen.queryByTestId('goal-vessel-g5')).not.toBeInTheDocument();
    });

    it('does not show achieved goals as vessels', () => {
      const d = baseData();
      d.savingsGoals.push({ ...d.savingsGoals[0], id: 'g2', title: 'Done one', isAchieved: true });
      renderDash(d);
      expect(screen.queryByTestId('goal-vessel-g2')).not.toBeInTheDocument();
      expect(screen.getByTestId('goal-vessel-goal1')).toBeInTheDocument();
    });

    it('no goals: neutral tone, hint and an add button that opens the add form', () => {
      const d = baseData();
      d.savingsGoals = [];
      renderDash(d);
      const tile = screen.getByTestId('tile-goals');
      expect(tile).toHaveClass('pp-tone-neutral');
      expect(tile).toHaveTextContent('Add a goal');
      expect(tile).toHaveTextContent('Pick something to save for and watch it fill up');
      expect(tile.querySelector('[data-testid^="goal-vessel-"]')).toBeNull();
      fireEvent.click(screen.getByTestId('goal-empty-add'));
      expect(screen.getByTestId('loc')).toHaveTextContent('/savings?add=1');
    });

    it('all goals reached: celebratory empty state without an add button', () => {
      const d = baseData();
      d.savingsGoals[0].isAchieved = true;
      renderDash(d);
      const tile = screen.getByTestId('tile-goals');
      expect(tile).toHaveTextContent('All goals reached');
      expect(screen.queryByTestId('goal-empty-add')).not.toBeInTheDocument();
      expect(tile.querySelector('[data-testid^="goal-vessel-"]')).toBeNull();
    });
  });

  it('uses the interface language when the settings have no locale', () => {
    const d = baseData();
    delete d.settings.locale;
    renderDash(d);
    expect(screen.getByTestId('dashboard-date')).toBeInTheDocument();
  });
});
