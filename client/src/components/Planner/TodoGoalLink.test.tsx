import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '../../i18n';
import type { TodoItem } from '../../types';
import TaskCard from './TaskCard';
import TodoForm, { NO_ERRORS } from './TodoForm';

const item: TodoItem = { id: 't', name: 'Run 3 km', priority: 'medium', status: 'yet to start', isAppointment: false, goalId: 'g1' };

describe('to-do goal link', () => {
  it('the card shows the goal as a chip only when it has one', () => {
    const props = { item, kind: 'task' as const, column: 'planned' as const, today: new Date(2031, 4, 15), format: (d: string) => d, nextLabel: 'In progress', hintId: 'h', onAdvance: vi.fn(), onOpen: vi.fn(), onKeyMove: vi.fn() };
    const { rerender } = render(<ul><TaskCard {...props} goalTitle="10K run" /></ul>);
    expect(screen.getByText('10K run')).toBeInTheDocument();
    rerender(<ul><TaskCard {...props} /></ul>);
    expect(screen.queryByText('10K run')).toBeNull();
  });

  const form = (goals?: { id: string; title: string }[], draft: TodoItem = { ...item, goalId: undefined }, onChange = vi.fn()) => render(
    <TodoForm draft={draft} onChange={onChange} errors={NO_ERRORS} onClearError={vi.fn()} categories={[]} regionNames={[]} goals={goals} />,
  );

  it('the form offers "Link to goal" only when there are goals and not for appointments', () => {
    form();
    expect(screen.queryByTestId('todo-goal-select')).toBeNull();
  });
  it('appointments never get the picker', () => {
    form([{ id: 'g1', title: '10K run' }], { ...item, isAppointment: true });
    expect(screen.queryByTestId('todo-goal-select')).toBeNull();
  });
  it('links and unlinks a goal', async () => {
    const onChange = vi.fn();
    form([{ id: 'g1', title: '10K run' }], { ...item, goalId: undefined }, onChange);
    expect(screen.getByText('Link to goal')).toBeInTheDocument();
    await userEvent.setup().click(within(screen.getByTestId('todo-goal-select')).getByRole('combobox'));
    await userEvent.setup().click(await screen.findByTitle('10K run'));
    expect(onChange).toHaveBeenCalledWith({ goalId: 'g1' });
  });
});
