import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { useEffect, useState } from 'react';
import '../../i18n';
import type { AppData, Goal } from '../../types';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../hooks/useResponsive', () => ({ useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1200 }) }));

import { useAppData } from '../../context/AppContext';
import AreaGoals from './AreaGoals';

const TODAY = new Date(2031, 4, 15);
let current: AppData;
const bump = { fn: () => undefined as void };
const updateData = vi.fn(async (patch: Partial<AppData>) => { current = { ...current, ...patch }; bump.fn(); });

function Harness({ area, today = TODAY }: { area: 'fitness' | 'personal'; today?: Date }) {
  const [, set] = useState(0);
  useEffect(() => { bump.fn = () => set((n) => n + 1); }, []);
  return <App><AreaGoals area={area} locale="en" today={today} /></App>;
}

const start = (over: Partial<AppData> = {}) => {
  current = { todos: [], goals: [], savingsGoals: [], fitnessEntries: [], settings: { baseCurrencyCode: 'EUR', displayCurrency: 'EUR', eurToInrRate: 1 }, ...over } as unknown as AppData;
  vi.mocked(useAppData).mockImplementation(() => ({ data: current, updateData, loading: false, error: null, fetchData: vi.fn() }) as never);
};
const goals = () => current.goals as Goal[];
const personal = (over: Partial<Goal> = {}): Goal => ({ id: 'p1', title: 'Learn Dutch', area: 'personal', category: 'Growth', isAchieved: false, createdAt: TODAY.toISOString(), ...over });

describe('AreaGoals', () => {
  beforeEach(() => { vi.clearAllMocks(); start(); });

  it('shows an empty state per area and opens the add sheet from it', async () => {
    const user = userEvent.setup();
    render(<Harness area="fitness" />);
    expect(screen.getByText('No fitness goals yet')).toBeInTheDocument();
    await user.click(screen.getByTestId('empty-state-action'));
    expect(screen.getByTestId('goal-form-sheet')).toBeInTheDocument();
  });

  it('adds a personal goal with its own category and groups by it', async () => {
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('empty-state-action'));
    await user.type(screen.getByTestId('goal-form-name'), 'Learn Dutch');
    await user.type(within(screen.getByTestId('goal-form-category')).getByRole('combobox'), 'Growth');
    await user.click(screen.getByTestId('goal-form-save'));
    await waitFor(() => expect(goals()).toHaveLength(1));
    expect(goals()[0]).toMatchObject({ title: 'Learn Dutch', area: 'personal', category: 'Growth', style: 'milestone', horizon: 'this-year', isAchieved: false });
    expect(screen.getByTestId('goal-group-cat-Growth')).toBeInTheDocument();
    expect(screen.getByTestId(`goal-card-${goals()[0].id}`)).toHaveTextContent('Learn Dutch');
  });

  it('asks for a name, and for a date on a long-term goal, before saving', async () => {
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('empty-state-action'));
    await user.click(screen.getByTestId('goal-form-save'));
    expect(screen.getByTestId('goal-form-error')).toHaveTextContent('Enter a name.');
    await user.type(screen.getByTestId('goal-form-name'), 'House');
    await user.click(screen.getByTestId('goal-horizon-long-term'));
    await user.click(screen.getByTestId('goal-form-save'));
    expect(screen.getByTestId('goal-form-error')).toHaveTextContent('target date');
    expect(updateData).not.toHaveBeenCalled();
  });

  it('a measured fitness goal needs a target value and saves its unit, start and checkpoints data', async () => {
    const user = userEvent.setup();
    render(<Harness area="fitness" />);
    await user.click(screen.getByTestId('empty-state-action'));
    await user.type(screen.getByTestId('goal-form-name'), 'Weight');
    await user.click(screen.getByTestId('goal-form-save'));
    expect(screen.getByTestId('goal-form-error')).toHaveTextContent('value you want to reach');
    await user.type(screen.getByTestId('goal-form-start'), '90');
    await user.type(screen.getByTestId('goal-form-target'), '80');
    await user.click(screen.getByTestId('goal-form-save'));
    await waitFor(() => expect(goals()).toHaveLength(1));
    expect(goals()[0]).toMatchObject({ area: 'fitness', style: 'measured', metric: 'weight', unit: 'kg', startValue: 90, targetValue: 80, currentValue: 90 });
  });

  it('the weight goal reads the latest weight from the body measurements', async () => {
    start({ goals: [{ id: 'w', title: 'Weight', area: 'fitness', isAchieved: false, style: 'measured', metric: 'weight', unit: 'kg', startValue: 90, targetValue: 80 }] as Goal[], fitnessEntries: [{ id: 'e', person: 'a', date: '2031-05-01', weight: 85 }] as never });
    render(<Harness area="fitness" />);
    expect(within(screen.getByTestId('goal-card-w')).getByText('50%')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId('goal-card-w'));
    expect(screen.getByTestId('goal-progress-line')).toHaveTextContent('85 kg of 80 kg');
    expect(screen.queryByTestId('goal-update')).toBeNull();
  });

  it('updates a measured value from the detail', async () => {
    start({ goals: [{ id: 'r', title: '10K', area: 'fitness', isAchieved: false, style: 'measured', metric: 'run', unit: 'km', startValue: 0, targetValue: 10, currentValue: 2 }] as Goal[] });
    const user = userEvent.setup();
    render(<Harness area="fitness" />);
    await user.click(screen.getByTestId('goal-card-r'));
    const input = within(screen.getByTestId('goal-update-input').closest('.ant-input-number') as HTMLElement).getByRole('spinbutton');
    await user.clear(input);
    await user.type(input, '6');
    await user.click(screen.getByTestId('goal-update-save'));
    await waitFor(() => expect(goals()[0].currentValue).toBe(6));
    expect(screen.getByTestId('goal-progress')).toHaveTextContent('60%');
  });

  it('logs and un-logs a habit for today with the week count', async () => {
    start({ goals: [{ id: 'h', title: 'Stretch', area: 'fitness', isAchieved: false, style: 'habit', habitPerWeek: 2, habitLog: ['2031-05-14'] }] as Goal[] });
    const user = userEvent.setup();
    render(<Harness area="fitness" />);
    await user.click(screen.getByTestId('goal-card-h'));
    expect(screen.getByTestId('goal-habit')).toHaveTextContent('1 of 2 this week');
    await user.click(screen.getByTestId('goal-habit-log'));
    await waitFor(() => expect(goals()[0].habitLog).toEqual(['2031-05-14', '2031-05-15']));
    expect(screen.getByTestId('goal-progress')).toHaveTextContent('100%');
    await user.click(screen.getByTestId('goal-habit-log'));
    await waitFor(() => expect(goals()[0].habitLog).toEqual(['2031-05-14']));
  });

  it('builds a plan: add a step, tick it, progress follows, edit and delete it', async () => {
    start({ goals: [personal()] });
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('goal-card-p1'));
    expect(screen.getByTestId('plan-summary')).toHaveTextContent('No steps yet');
    await user.click(screen.getByTestId('plan-add-step'));
    await user.click(screen.getByTestId('step-save'));
    expect(screen.getByTestId('step-error')).toHaveTextContent('Enter a title.');
    await user.type(screen.getByTestId('step-title'), 'Finish A1 basics');
    await user.click(screen.getByTestId('step-save'));
    await waitFor(() => expect(goals()[0].steps).toHaveLength(1));
    expect(goals()[0].steps?.[0]).toMatchObject({ title: 'Finish A1 basics', kind: 'step', ym: '2031-05' });
    expect(screen.getByTestId('plan-summary')).toHaveTextContent('0 of 1 steps done');

    const id = goals()[0].steps![0].id;
    await user.click(screen.getByTestId(`plan-tick-${id}`));
    await waitFor(() => expect(goals()[0].steps?.[0].done).toBe(true));
    expect(screen.getByTestId('goal-progress')).toHaveTextContent('100%');

    await user.click(screen.getByTestId(`plan-open-${id}`));
    const title = screen.getByTestId('step-title');
    await user.clear(title);
    await user.type(title, 'Finish A2');
    await user.click(screen.getByTestId('step-save'));
    await waitFor(() => expect(goals()[0].steps?.[0].title).toBe('Finish A2'));

    await user.click(screen.getByTestId(`plan-open-${id}`));
    await user.click(screen.getByTestId('step-delete'));
    await waitFor(() => expect(goals()[0].steps).toEqual([]));
  });

  it('a task step creates a linked to-do; finishing the to-do ticks the step', async () => {
    start({ goals: [personal()] });
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('goal-card-p1'));
    await user.click(screen.getByTestId('plan-add-step'));
    await user.type(screen.getByTestId('step-title'), 'Buy a book');
    await user.click(screen.getByTestId('step-kind-task'));
    expect(screen.getByText('This also creates a to-do linked to the goal.')).toBeInTheDocument();
    await user.click(screen.getByTestId('step-save'));
    await waitFor(() => expect(current.todos).toHaveLength(1));
    expect(current.todos[0]).toMatchObject({ name: 'Buy a book', goalId: 'p1', status: 'yet to start' });
    expect(screen.getByTestId('goal-linked')).toHaveTextContent('Buy a book');
    await updateData({ todos: current.todos.map((t) => ({ ...t, status: 'done' as const })) });
    await waitFor(() => expect(screen.getByTestId('goal-progress')).toHaveTextContent('100%'));
  });

  it('a target step keeps its value, and amount steps are locked for non-money goals', async () => {
    start({ goals: [{ id: 'r', title: '10K', area: 'fitness', isAchieved: false, style: 'measured', metric: 'run', unit: 'km', startValue: 0, targetValue: 10, currentValue: 4 }] as Goal[] });
    const user = userEvent.setup();
    render(<Harness area="fitness" />);
    await user.click(screen.getByTestId('goal-card-r'));
    await user.click(screen.getByTestId('plan-add-step'));
    expect(screen.getByTestId('step-kind-amount')).toBeDisabled();
    await user.type(screen.getByTestId('step-title'), 'Run 3 km');
    await user.click(screen.getByTestId('step-kind-target'));
    await user.click(screen.getByTestId('step-save'));
    expect(screen.getByTestId('step-error')).toHaveTextContent('value to reach');
    await user.type(screen.getByTestId('step-value'), '3');
    await user.click(screen.getByTestId('step-save'));
    await waitFor(() => expect(goals()[0].steps?.[0]).toMatchObject({ kind: 'target', value: 3 }));
    expect(screen.getByTestId(`plan-step-${goals()[0].steps![0].id}`)).toHaveTextContent('3 km');
    // Measured 4 km already reaches the 3 km target, so it ticks itself.
    expect(screen.getByTestId('plan-summary')).toHaveTextContent('1 of 1 steps done');
  });

  it('builds steps from the monthly habit template with a live preview', async () => {
    start({ goals: [personal()] });
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('goal-card-p1'));
    await user.click(screen.getByTestId('plan-template-open'));
    expect(screen.getByTestId('template-create')).toBeDisabled();
    await user.type(screen.getByTestId('template-title'), 'Two lessons a week');
    expect(screen.getByTestId('template-preview')).toHaveTextContent('Preview: 12 steps');
    await user.click(screen.getByTestId('template-create'));
    await waitFor(() => expect(goals()[0].steps).toHaveLength(12));
    expect(goals()[0].steps?.[0]).toMatchObject({ title: 'Two lessons a week', ym: '2031-05' });
    await user.click(screen.getByTestId('plan-view-roadmap'));
    expect(screen.getByTestId('plan-roadmap')).toBeInTheDocument();
    await user.click(screen.getByTestId('plan-show-all'));
    expect(screen.getByTestId('plan-roadmap').querySelectorAll('li.gl-road__month')).toHaveLength(12);
  });

  it('switches between the list and the timeline', async () => {
    start({ goals: [personal({ startDate: '2031-02-01', targetDate: '2033-06-30', horizon: 'long-term' })] });
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('goals-view-timeline'));
    expect(screen.getByTestId('goal-timeline-row-p1')).toBeInTheDocument();
    expect(screen.getByTestId('goal-timeline-view')).toBeInTheDocument();
    await user.click(screen.getByTestId('goals-view-list'));
    expect(screen.getByTestId('goal-card-p1')).toBeInTheDocument();
  });

  it('long-term goals get their own group on the fitness list', () => {
    start({ goals: [{ id: 'a', title: 'A', area: 'fitness', isAchieved: false }, { id: 'b', title: 'B', area: 'fitness', isAchieved: false, horizon: 'long-term', targetDate: '2034-05-01' }] as Goal[] });
    render(<Harness area="fitness" />);
    expect(screen.getByTestId('goal-group-this-year')).toHaveTextContent('A');
    expect(screen.getByTestId('goal-group-long-term')).toHaveTextContent('B');
    expect(screen.getByTestId('goal-card-b')).toHaveTextContent('year 1 of 3');
  });

  it('edits and deletes a goal, unlinking its to-dos', async () => {
    start({ goals: [personal()], todos: [{ id: 't', name: 'Read', priority: 'low', status: 'yet to start', isAppointment: false, goalId: 'p1' }] as never });
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('goal-card-p1'));
    await user.click(screen.getByTestId('goal-detail-edit'));
    const name = screen.getByTestId('goal-form-name');
    await user.clear(name);
    await user.type(name, 'Learn French');
    await user.click(screen.getByTestId('goal-form-save'));
    await waitFor(() => expect(goals()[0].title).toBe('Learn French'));
    await user.click(screen.getByTestId('goal-card-p1'));
    await user.click(screen.getByTestId('goal-detail-edit'));
    await user.click(screen.getByTestId('goal-form-delete'));
    const confirm = await screen.findAllByRole('button', { name: 'Delete' });
    await user.click(confirm[confirm.length - 1]);
    await waitFor(() => expect(goals()).toEqual([]));
    expect(current.todos[0].goalId).toBeUndefined();
  });

  it('marks a goal achieved and reopens it', async () => {
    start({ goals: [personal()] });
    const user = userEvent.setup();
    render(<Harness area="personal" />);
    await user.click(screen.getByTestId('goal-card-p1'));
    await user.click(screen.getByTestId('goal-detail-achieve'));
    await waitFor(() => expect(goals()[0].isAchieved).toBe(true));
    expect(screen.getByTestId('goal-progress')).toHaveTextContent('100%');
    await user.click(screen.getByTestId('goal-detail-achieve'));
    await waitFor(() => expect(goals()[0].isAchieved).toBe(false));
  });

  describe('year-end review', () => {
    const NOV = new Date(2031, 10, 20);
    it('applies achieved, carry over and drop, then shows the history', async () => {
      start({ goals: [personal({ id: 'a', title: 'Alpha' }), personal({ id: 'b', title: 'Beta' }), personal({ id: 'c', title: 'Gamma' })] });
      const user = userEvent.setup();
      render(<Harness area="personal" today={NOV} />);
      expect(screen.getByTestId('goals-review-personal')).toHaveTextContent('(3)');
      await user.click(screen.getByTestId('goals-review-personal'));
      await user.click(screen.getByTestId('review-a-achieved'));
      await user.click(screen.getByTestId('review-c-dropped'));
      await user.click(screen.getByTestId('review-apply'));
      await waitFor(() => expect(goals().find((g) => g.id === 'a')?.isAchieved).toBe(true));
      expect(goals().find((g) => g.id === 'b')?.reviews?.[0]).toMatchObject({ year: 2031, outcome: 'carried' });
      expect(goals().find((g) => g.id === 'c')?.droppedAt).toBeDefined();
      expect(screen.queryByTestId('goal-card-c')).toBeNull();

      await user.click(screen.getByTestId('goals-review-personal'));
      expect(screen.getByTestId('review-empty')).toBeInTheDocument();
      await user.click(screen.getByTestId('history-tab'));
      const rows = within(screen.getByTestId('history-list')).getAllByRole('listitem');
      expect(rows.map((r) => r.textContent)).toEqual(['2031AlphaAchieved', '2031BetaCarry over', '2031GammaDrop']);
    });

    it('shows an empty history before any review', async () => {
      start({ goals: [personal()] });
      const user = userEvent.setup();
      render(<Harness area="personal" />);
      await user.click(screen.getByTestId('goals-review-personal'));
      await user.click(screen.getByTestId('history-tab'));
      expect(screen.getByTestId('history-empty')).toBeInTheDocument();
    });
  });
});
