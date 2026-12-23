import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '../../i18n';
import { SlimBar, GlassHeader } from '../ui';
import HistoryStrip from './HistoryStrip';
import ExpensesHero from './ExpensesHero';
import CategoryList from './CategoryList';
import IncomePanel from './IncomePanel';
import { resolveGroups, dueDayResolver } from '../../utils/expenseGroups';
import { buildMonthSeries, summarize, buildMonthRows, sortByOverspend } from '../../utils/expensesView';

const fmt = (n: number) => `$${Math.round(n)}`;
const today = new Date(2026, 11, 20);
const months = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1));
const expenses = [{ name: 'Rent', amounts: { default: 1000 }, source: 'salary' as const }, { name: 'Food', amounts: { default: 200 }, source: 'salary' as const }];
const actuals = [
  { name: 'Rent', planned: 1000, actual: 1100, month: 'December 2026' },
  { name: 'Food', planned: 200, actual: 150, month: 'December 2026' },
];

describe('SlimBar', () => {
  it('splits an overspend into an ok part and a bad part and exposes the label', () => {
    const { container } = render(<SlimBar planned={100} actual={130} label="Food: 130 / 100" />);
    expect(screen.getByRole('img', { name: 'Food: 130 / 100' })).toBeInTheDocument();
    expect(container.querySelector('[data-part=ok]')).toBeTruthy();
    expect(container.querySelector('[data-part=bad]')).toBeTruthy();
  });
  it('has no bad part within plan and is dashed when pending', () => {
    const { container, rerender } = render(<SlimBar planned={100} actual={80} label="a" />);
    expect(container.querySelector('[data-part=bad]')).toBeNull();
    rerender(<SlimBar planned={100} actual={null} label="a" />);
    expect(container.querySelector('.pp-slimbar')).toHaveClass('is-pending');
    expect(container.querySelector('[data-part=ok]')).toBeNull();
  });
});

describe('GlassHeader', () => {
  it('renders title, pill and actions and the stuck class', () => {
    render(<GlassHeader title="Expenses" pill={<span>pill</span>} actions={<button type="button">go</button>} stuck testId="h" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument();
    expect(screen.getByTestId('h')).toHaveClass('pp-gh', 'is-stuck');
    expect(screen.getByText('pill')).toBeInTheDocument();
    expect(screen.getByText('go')).toBeInTheDocument();
  });
});

describe('HistoryStrip', () => {
  const rows = [
    ...actuals,
    { name: 'Rent', planned: 1000, actual: 900, month: 'November 2026' },
    { name: 'Food', planned: 200, actual: 100, month: 'November 2026' },
    { name: 'Rent', planned: 1000, actual: 1000, month: 'October 2026' },
    { name: 'Food', planned: 200, actual: 200, month: 'October 2026' },
  ];
  const points = buildMonthSeries(expenses, rows, months, today);
  const strip = (over: Partial<React.ComponentProps<typeof HistoryStrip>> = {}) =>
    render(<HistoryStrip points={points} selectedIso="2026-12" locale="en" format={fmt} onSelect={() => {}} {...over} />);

  it('marks the selected month, selects on click and moves focus with arrows only', () => {
    const onSelect = vi.fn();
    strip({ onSelect });
    expect(screen.getByTestId('strip-month-2026-12')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('strip-month-2026-11')).not.toHaveAttribute('aria-current');
    expect(screen.getByTestId('strip-month-2026-12')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('strip-month-2026-11')).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(screen.getByTestId('strip-month-2026-12'), { key: 'ArrowLeft' });
    expect(screen.getByTestId('strip-month-2026-11')).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('strip-month-2026-11'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ iso: '2026-11' }));
  });

  it('badges each month Over, Under or On plan in words with the difference, and dims months without data', () => {
    strip();
    const dec = screen.getByTestId('strip-month-2026-12');
    expect(dec).toHaveAttribute('data-status', 'over');
    expect(dec).toHaveTextContent('Over');
    expect(dec).toHaveTextContent('$50');
    expect(dec.getAttribute('aria-label')).toBe('December 2026: spent $1250 against a plan of $1200, over plan by $50');
    const nov = screen.getByTestId('strip-month-2026-11');
    expect(nov).toHaveAttribute('data-status', 'under');
    expect(nov).toHaveTextContent('Under');
    expect(nov.getAttribute('aria-label')).toMatch(/under plan by \$200/);
    const oct = screen.getByTestId('strip-month-2026-10');
    expect(oct).toHaveAttribute('data-status', 'on');
    expect(oct).toHaveTextContent('On plan');
    const may = screen.getByTestId('strip-month-2026-05');
    expect(may).toHaveAttribute('data-status', 'nodata');
    expect(may).toHaveClass('is-nodata');
    expect(may.getAttribute('aria-label')).toMatch(/no spending entered/);
    expect(may).not.toHaveTextContent('Over');
  });

  it('summarises the counted months and the average spent in the header', () => {
    strip();
    expect(screen.getByTestId('history-summary')).toHaveTextContent('1 of 3 tracked months over plan');
    expect(screen.getByTestId('history-average')).toHaveTextContent('Average spent $1150');
  });

  it('says so when nothing is entered', () => {
    strip({ points: buildMonthSeries(expenses, [], months, today) });
    expect(screen.getByTestId('history-summary')).toHaveTextContent('No spending entered yet');
    expect(screen.queryByTestId('history-average')).toBeNull();
  });
});

describe('ExpensesHero', () => {
  const base = { monthLabel: 'December 2026', income: 3000, incomeList: [{ name: 'Job', salary: 2800, benefits: [{ type: 'Food', amount: 200 }] }], planned: 1200, actual: 1250, hasActuals: true, diff: 50, spent: 1250, format: fmt, onAddIncome: vi.fn(), onEditIncome: vi.fn() };
  it('shows left, income, planned, actual and the over-plan words', () => {
    render(<ExpensesHero {...base} />);
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('$1750');
    expect(screen.getByTestId('hero-income')).toHaveTextContent('$3000');
    expect(screen.getByTestId('expenses-stat-planned')).toHaveTextContent('$1200');
    expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('$1250');
    expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Over plan by $50');
    expect(screen.getByText('Based on actuals')).toBeInTheDocument();
  });
  it('plan-only month: basis chip, dash for actual and the planned-only pill', () => {
    render(<ExpensesHero {...base} hasActuals={false} actual={0} diff={null} spent={1200} />);
    expect(screen.getByText('Based on plan (no actuals yet)')).toBeInTheDocument();
    expect(screen.getByTestId('expenses-stat-actual')).toHaveTextContent('–');
    expect(screen.getByTestId('expenses-stat-diff')).toHaveTextContent('Planned only');
  });
  it('says "Short by" when spent exceeds income', () => {
    render(<ExpensesHero {...base} spent={3500} />);
    expect(screen.getByText('Short by')).toBeInTheDocument();
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('$500');
  });
  it('without income shows the prompt and the add button', () => {
    const onAddIncome = vi.fn();
    render(<ExpensesHero {...base} income={0} incomeList={[]} onAddIncome={onAddIncome} />);
    expect(screen.getByText('Add income to see what is left')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('income-empty-add'));
    expect(onAddIncome).toHaveBeenCalled();
    expect(screen.getByTestId('hero-income')).toHaveTextContent('–');
  });
  it('income toggle expands the panel and rows edit/add', () => {
    const onEditIncome = vi.fn();
    render(<ExpensesHero {...base} onEditIncome={onEditIncome} />);
    const toggle = screen.getByTestId('income-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('income-panel')).toHaveAttribute('data-open', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('income-panel')).toHaveAttribute('data-open', 'true');
    fireEvent.click(screen.getByTestId('income-row-0'));
    expect(onEditIncome).toHaveBeenCalledWith(0);
  });
});

describe('IncomePanel', () => {
  it('lists income minus funded per source, flagging an overspent one', () => {
    const lines = [
      { key: 'salary', income: 3000, funded: 1000, left: 2000 },
      { key: 'benefit:food', benefit: 'Food', income: 200, funded: 250, left: -50 },
      { key: 'benefit:unused', benefit: 'Unused', income: 0, funded: 0, left: 0 },
    ];
    render(<IncomePanel open income={[{ name: 'Job', salary: 3000, benefits: [{ type: 'Food', amount: 200 }] }]} format={fmt} onEdit={() => {}} onAdd={() => {}} sourceLines={lines} />);
    expect(screen.getByTestId('source-left-salary')).toHaveTextContent('$2000');
    expect(screen.getByTestId('source-line-benefit:food')).toHaveClass('is-over');
    expect(screen.getByTestId('source-line-benefit:food')).toHaveTextContent('$250 used of $200');
    expect(screen.queryByTestId('source-line-benefit:unused')).toBeNull();
  });

  it('shows the empty line and the add row when there are no sources', () => {
    const onAdd = vi.fn();
    render(<IncomePanel open income={[]} format={fmt} onEdit={() => {}} onAdd={onAdd} />);
    expect(screen.getByText('No income sources added')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('income-add'));
    expect(onAdd).toHaveBeenCalled();
  });
});

describe('CategoryList', () => {
  beforeEach(() => { sessionStorage.clear(); });
  const allRows = buildMonthRows([...expenses, { name: 'Temple', amounts: { default: 1 }, source: 'salary' }], actuals, 'December 2026');
  const groups = resolveGroups(null);
  const nameToGroup = { Rent: 'monthly', Food: 'monthly', Temple: 'support' };
  const dueDay = dueDayResolver(groups, 10);
  // 20 Dec 2026 is after the due day (10): an item with nothing entered is Overdue.
  const statusCtx = { today, monthDate: new Date(2026, 11, 1), dueDay };
  const props = {
    rows: sortByOverspend(allRows), monthHasActuals: true, monthIsFuture: false,
    monthLabel: 'December 2026', format: fmt, onEdit: vi.fn(), onAdd: vi.fn(),
    groups, nameToGroup, statusCtx,
  };
  it('groups rows, opens the groups that need attention and shows over/under/overdue words', () => {
    const onEdit = vi.fn();
    render(<CategoryList {...props} onEdit={onEdit} />);
    // monthly holds the overspend, support holds the overdue Temple: both open by default; worst first
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('group-toggle-support')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('group-monthly')).toHaveAttribute('data-status', 'over');
    expect(screen.getByTestId('group-support')).toHaveAttribute('data-status', 'overdue');
    const rows = within(screen.getByTestId('group-monthly')).getAllByTestId(/^expense-card-/);
    expect(rows.map((b) => b.getAttribute('data-testid'))).toEqual(['expense-card-Rent', 'expense-card-Food']);
    expect(screen.getByTestId('expense-card-Rent')).toHaveAttribute('data-status', 'over');
    expect(screen.getByTestId('expense-card-Rent')).toHaveTextContent('Over by $100');
    expect(screen.getByTestId('expense-card-Food')).toHaveAttribute('data-status', 'onTrack');
    expect(screen.getByTestId('expense-card-Food')).toHaveTextContent('Under by $50');
    expect(screen.getByTestId('expense-card-Temple')).toHaveAttribute('data-status', 'overdue');
    expect(screen.getByTestId('expense-card-Temple')).toHaveTextContent('Overdue');
    fireEvent.click(screen.getByTestId('expense-card-Food'));
    expect(onEdit).toHaveBeenCalledWith('Food');
  });
  it('keeps a group without problems collapsed until toggled, and lists names without a group under Other', () => {
    const rows = buildMonthRows(expenses, [{ name: 'Rent', planned: 1000, actual: 900, month: 'December 2026' }, { name: 'Food', planned: 200, actual: 200, month: 'December 2026' }], 'December 2026');
    render(<CategoryList {...props} rows={rows} totalRows={rows.length} nameToGroup={{ Rent: 'monthly' }} />);
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('group-toggle-other')).toHaveAttribute('aria-expanded', 'false');
    expect(within(screen.getByTestId('group-other')).getByTestId('expense-card-Food')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('group-toggle-monthly'));
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByTestId('group-toggle-monthly'));
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'false');
  });
  it('opens the group named by initialOpenId, and a single group opens by itself', () => {
    const rows = buildMonthRows(expenses, [{ name: 'Rent', planned: 1000, actual: 900, month: 'December 2026' }, { name: 'Food', planned: 200, actual: 200, month: 'December 2026' }], 'December 2026');
    const { rerender } = render(<CategoryList {...props} rows={rows} totalRows={2} nameToGroup={{ Rent: 'monthly' }} initialOpenId="other" />);
    expect(screen.getByTestId('group-toggle-other')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'false');
    rerender(<CategoryList {...props} rows={rows} totalRows={2} nameToGroup={{ Rent: 'monthly', Food: 'monthly' }} />);
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'true');
  });
  it('expand/collapse all flips every group, changes its label and is remembered for the session', () => {
    const rows = buildMonthRows(expenses, [{ name: 'Rent', planned: 1000, actual: 900, month: 'December 2026' }, { name: 'Food', planned: 200, actual: 200, month: 'December 2026' }], 'December 2026');
    const p = { ...props, rows, totalRows: 2, nameToGroup: { Rent: 'monthly' } };
    const { unmount } = render(<CategoryList {...p} />);
    const toggle = screen.getByTestId('groups-toggle-all');
    expect(toggle).toHaveTextContent('Expand all');
    fireEvent.click(toggle);
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('group-toggle-other')).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Collapse all');
    unmount();
    render(<CategoryList {...p} />);
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByTestId('groups-toggle-all'));
    expect(screen.getByTestId('group-toggle-monthly')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('group-toggle-other')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('groups-toggle-all')).toHaveTextContent('Expand all');
  });
  it('shows no toggle-all for a single group', () => {
    render(<CategoryList {...props} nameToGroup={{ Rent: 'monthly', Food: 'monthly', Temple: 'monthly' }} />);
    expect(screen.queryByTestId('groups-toggle-all')).toBeNull();
  });
  it('paid-as-planned ticks: per row, per group (indeterminate when partial), outside the row button', () => {
    const onToggleCovered = vi.fn();
    const onToggleGroupCovered = vi.fn();
    const rows = buildMonthRows(expenses, [{ name: 'Rent', planned: 1000, actual: 1000, month: 'December 2026', coveredAsPlanned: true }], 'December 2026');
    render(<CategoryList {...props} rows={rows} totalRows={2} nameToGroup={{ Rent: 'monthly', Food: 'monthly' }} onToggleCovered={onToggleCovered} onToggleGroupCovered={onToggleGroupCovered} />);
    const rent = screen.getByTestId('expense-covered-Rent') as HTMLInputElement;
    const food = screen.getByTestId('expense-covered-Food') as HTMLInputElement;
    expect(rent.checked).toBe(true);
    expect(food.checked).toBe(false);
    expect(rent.closest('button')).toBeNull();
    expect(screen.getByTestId('expense-card-Rent')).toHaveAttribute('data-status', 'onTrack');
    fireEvent.click(food);
    expect(onToggleCovered).toHaveBeenCalledWith('Food', true);
    fireEvent.click(rent);
    expect(onToggleCovered).toHaveBeenCalledWith('Rent', false);
    const grp = screen.getByTestId('group-covered-monthly') as HTMLInputElement;
    expect(grp.checked).toBe(false);
    expect(grp.indeterminate).toBe(true);
    expect(grp).toHaveAttribute('aria-checked', 'mixed');
    fireEvent.click(grp);
    expect(onToggleGroupCovered).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ name: 'Rent' }), expect.objectContaining({ name: 'Food' })]), true);
  });
  it('a fully covered group is checked and unticking asks to uncover', () => {
    const onToggleGroupCovered = vi.fn();
    const all = [{ name: 'Rent', planned: 1000, actual: 1000, month: 'December 2026', coveredAsPlanned: true }, { name: 'Food', planned: 200, actual: 200, month: 'December 2026', coveredAsPlanned: true }];
    const rows = buildMonthRows(expenses, all, 'December 2026');
    render(<CategoryList {...props} rows={rows} totalRows={2} nameToGroup={{ Rent: 'monthly', Food: 'monthly' }} onToggleGroupCovered={onToggleGroupCovered} />);
    const grp = screen.getByTestId('group-covered-monthly') as HTMLInputElement;
    expect(grp.checked).toBe(true);
    expect(grp.indeterminate).toBe(false);
    fireEvent.click(grp);
    expect(onToggleGroupCovered).toHaveBeenCalledWith(expect.any(Array), false);
  });
  it('the attention filter keeps only groups and rows that are over or overdue', () => {
    render(<CategoryList {...props} nameToGroup={{ Rent: 'monthly', Food: 'monthly', Temple: 'support' }} />);
    const chip = screen.getByTestId('attention-filter');
    expect(chip).toHaveTextContent('Needs attention (2)');
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('expense-card-Food')).toBeInTheDocument();
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('expense-card-Food')).toBeNull();
    expect(screen.getByTestId('expense-card-Rent')).toBeInTheDocument();
    expect(screen.getByTestId('expense-card-Temple')).toBeInTheDocument();
    fireEvent.click(chip);
    expect(screen.getByTestId('expense-card-Food')).toBeInTheDocument();
  });
  it('has no attention chip when nothing is over or overdue', () => {
    const rows = buildMonthRows(expenses, [{ name: 'Rent', planned: 1000, actual: 900, month: 'December 2026' }, { name: 'Food', planned: 200, actual: 200, month: 'December 2026' }], 'December 2026');
    render(<CategoryList {...props} rows={rows} totalRows={2} />);
    expect(screen.queryByTestId('attention-filter')).toBeNull();
  });
  it('shows Not entered (past due day not reached) and Planned (future month) for rows without actuals', () => {
    const early = { ...statusCtx, today: new Date(2026, 11, 5) };
    const { rerender } = render(<CategoryList {...props} statusCtx={early} nameToGroup={{ Rent: 'monthly', Food: 'monthly', Temple: 'support' }} initialOpenId="support" />);
    expect(screen.getByTestId('expense-card-Temple')).toHaveAttribute('data-status', 'notEntered');
    expect(screen.getByTestId('expense-card-Temple')).toHaveTextContent('Not entered');
    rerender(<CategoryList {...props} statusCtx={early} monthIsFuture initialOpenId="support" />);
    expect(screen.getByTestId('expense-card-Temple')).toHaveTextContent('Planned');
  });
  it('shows the Organise banner only with ungrouped expenses and opens it', () => {
    const onOrganise = vi.fn();
    const { rerender } = render(<CategoryList {...props} organiseCount={0} onOrganise={onOrganise} />);
    expect(screen.queryByTestId('organise-banner')).toBeNull();
    rerender(<CategoryList {...props} organiseCount={3} onOrganise={onOrganise} />);
    expect(screen.getByTestId('organise-banner')).toHaveTextContent('3 expenses have no group');
    fireEvent.click(screen.getByTestId('organise-open'));
    expect(onOrganise).toHaveBeenCalled();
  });
  it('has no region tabs or region total, and shows the empty state without rows', () => {
    const onAdd = vi.fn();
    render(<CategoryList {...props} rows={[]} onAdd={onAdd} />);
    expect(screen.queryByTestId('expenses-region-tabs')).toBeNull();
    expect(screen.queryByTestId('expenses-region-total')).toBeNull();
    fireEvent.click(screen.getByTestId('empty-state-action'));
    expect(onAdd).toHaveBeenCalled();
  });
  it('shows the future / no-actuals hints', () => {
    const { rerender } = render(<CategoryList {...props} monthHasActuals={false} />);
    expect(screen.getByTestId('expenses-list-hint')).toHaveTextContent('No actuals entered for December 2026 yet');
    rerender(<CategoryList {...props} monthHasActuals={false} monthIsFuture />);
    expect(screen.getByTestId('expenses-list-hint')).toHaveTextContent('Future month: plan only.');
  });
});
