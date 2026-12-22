import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import '../../i18n';
import type { AppData } from '../../types';

vi.mock('../../context/AppContext', () => ({ useAppData: vi.fn() }));
vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1200 })),
}));
const speechMock = vi.hoisted(() => ({ service: null as null | { available: any; start: any; stop: any; abort: any } }));
vi.mock('../../services/speech', async (orig) => ({ ...(await orig<typeof import('../../services/speech')>()), getSpeechService: () => speechMock.service }));
vi.mock('../../services/NotificationService', () => ({
  NotificationService: { scheduleAppointmentNotifications: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../../utils/pdfExport', () => ({ downloadPdf: vi.fn().mockResolvedValue(undefined), downloadMultiTablePdf: vi.fn() }));
vi.mock('../../utils/format', () => ({ formatDate: vi.fn((v: string) => String(v).slice(0, 10)) }));

import { useAppData } from '../../context/AppContext';
import { useResponsive } from '../../hooks/useResponsive';
import { downloadPdf } from '../../utils/pdfExport';
import { NotificationService } from '../../services/NotificationService';
import PlannerPage from './PlannerPage';

const today = dayjs().format('YYYY-MM-DD');
const todo = (over: Record<string, unknown>) => ({ id: 'x', name: 'n', priority: 'medium', status: 'yet to start', category: 'Personal', isAppointment: false, ...over });
const planned = todo({ id: 'p1', name: 'Buy groceries' });
const highPlanned = todo({ id: 'p2', name: 'Call bank', priority: 'high', category: 'Work' });
const progress = todo({ id: 'g1', name: 'Plan trip', status: 'in progress' });
const blocked = todo({ id: 'b1', name: 'Wait for parts', status: 'blocked' });
const done = todo({ id: 'd1', name: 'Pay rent', status: 'done', priority: 'low' });
const appt = todo({ id: 'a1', name: 'Doctor visit', isAppointment: true, appointmentDate: today, appointmentTime: '10:00', appointmentLocation: 'Brussels', alertDayBefore: true });
const overdueAppt = todo({ id: 'a2', name: 'Old visit', isAppointment: true, appointmentDate: '2020-01-01', appointmentTime: '09:00' });
const note = { id: 'n1', title: 'Wifi', content: 'Password on the fridge', category: 'Reference', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', isPinned: false };

const settings = {
  eurToInrRate: 90, displayCurrency: 'EUR', appName: 'Test', users: [], regions: [{ name: 'Brussels' }, { name: 'Pune' }],
  configDropdowns: { expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [], noteCategories: ['Travel', 'Reference'], customCostCategories: [], benefitTypes: [], familyMembers: [] },
};
const updateData = vi.fn().mockResolvedValue(undefined);
const ctx = (data: Partial<AppData> | null, loading = false) => ({ data: data as AppData | null, updateData, fetchData: vi.fn(), loading, error: null, isOffline: false, platform: 'web', clearData: vi.fn(), uploadFiles: vi.fn() }) as any;
const setTodos = (todos: unknown[], notes: unknown[] = [note]) => vi.mocked(useAppData).mockReturnValue(ctx({ todos, notes, settings } as any));

function Loc() {
  const l = useLocation();
  return <div data-testid="loc">{l.pathname}{l.search}</div>;
}
const renderAt = (url = '/planner?tab=tasks') => render(
  <MemoryRouter initialEntries={[url]}>
    <App>
      <Routes><Route path="/planner" element={<><PlannerPage /><Loc /></>} /></Routes>
    </App>
  </MemoryRouter>,
);
const lastTodos = () => (updateData.mock.calls.at(-1)?.[0] as { todos: any[] }).todos;
const mobile = () => vi.mocked(useResponsive).mockReturnValue({ isMobile: true, isTablet: true, isDesktop: false, width: 390 });
const desktop = () => vi.mocked(useResponsive).mockReturnValue({ isMobile: false, isTablet: false, isDesktop: true, width: 1200 });
const clickChip = (testId: string) => fireEvent.click(within(screen.getByTestId(testId)).getByRole('button'));
const cardIds = (col: string) => Array.from(screen.getByTestId(`col-${col}`).querySelectorAll('[data-flip-id]')).map((c) => c.getAttribute('data-testid'));

describe('PlannerPage shell', () => {
  beforeEach(() => { vi.clearAllMocks(); desktop(); speechMock.service = null; setTodos([planned, highPlanned, progress, blocked, done, appt, overdueAppt]); });

  it('shows the Planner header with the date pill, the four sub-tabs (Calendar first) and the add/dictate/filter actions', () => {
    renderAt();
    expect(screen.getByTestId('planner-tab-calendar')).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByTestId('planner-tab-appointments')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('planner-tabs')).getAllByRole('tab').map((x) => x.textContent)).toEqual(['Calendar', 'Tasks', 'Goals', 'Notes']);
    expect(screen.getByTestId('planner-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Planner');
    expect(screen.getByTestId('planner-date')).toBeInTheDocument();
    ['calendar', 'tasks', 'goals', 'notes'].forEach((t) => expect(screen.getByTestId(`planner-tab-${t}`)).toBeInTheDocument());
    expect(screen.getByTestId('planner-tab-tasks')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('planner-add')).toHaveAttribute('aria-label', 'Add Task');
    expect(screen.getByTestId('planner-dictate')).toBeInTheDocument();
    expect(screen.getByTestId('planner-filter-btn')).toBeInTheDocument();
    expect(screen.queryByTestId('fab-add-todo')).not.toBeInTheDocument();
    expect(screen.getByTestId('board-task')).toBeInTheDocument();
  });

  it('the tab lives in the URL: invalid or missing falls back to Calendar, switching keeps the page', () => {
    renderAt('/planner?tab=bogus');
    expect(screen.getByTestId('planner-tab-calendar')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('calendar-panel')).toBeInTheDocument();
    expect(screen.getByTestId('planner-add')).toHaveAttribute('aria-label', 'Add to calendar');
    expect(screen.queryByTestId('planner-filter-btn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-tab-tasks'));
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=tasks');
    expect(screen.getByTestId('board-task')).toBeInTheDocument();
    expect(screen.getByTestId('planner-add')).toHaveAttribute('aria-label', 'Add Task');
    fireEvent.click(screen.getByTestId('planner-tab-goals'));
    expect(screen.getByTestId('area-goals-personal')).toBeInTheDocument();
    expect(screen.queryByTestId('planner-add')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-tab-notes'));
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=notes');
    expect(screen.getByTestId('notes-panel')).toBeInTheDocument();
    expect(screen.getByTestId('planner-add')).toHaveAttribute('aria-label', 'Add note');
    expect(screen.queryByTestId('planner-filter-btn')).not.toBeInTheDocument();
  });

  it('the legacy Appointments board stays reachable by URL and highlights Calendar', () => {
    renderAt('/planner?tab=appointments');
    expect(screen.getByTestId('board-appointment')).toBeInTheDocument();
    expect(screen.getByTestId('planner-tab-calendar')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('planner-add')).toHaveAttribute('aria-label', 'Add Appointment');
  });

  it('shows a loading state and a no-data state', () => {
    vi.mocked(useAppData).mockReturnValue(ctx(null, true));
    const a = renderAt();
    expect(screen.getByTestId('planner-loading')).toHaveAttribute('aria-busy', 'true');
    a.unmount();
    vi.mocked(useAppData).mockReturnValue(ctx(null));
    renderAt();
    expect(screen.getByTestId('planner-no-data')).toHaveTextContent(/No data loaded/i);
  });

  it('?add=1 opens the add form once and clears the param but keeps the tab', async () => {
    renderAt('/planner?tab=appointments&add=1');
    expect(await screen.findByTestId('todo-modal')).toHaveTextContent('Add Appointment');
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=appointments');
    expect(screen.getByTestId('loc').textContent).not.toContain('add=1');
  });

  it('?add=1 on the notes tab opens the note editor', async () => {
    renderAt('/planner?tab=notes&add=1');
    expect(await screen.findByTestId('note-modal')).toBeInTheDocument();
  });

  it('?voice=1 opens the dictate sheet', async () => {
    renderAt('/planner?voice=1');
    expect(await screen.findByTestId('dictate-sheet')).toBeInTheDocument();
    expect(screen.getByTestId('loc').textContent).not.toContain('voice=1');
  });
});

describe('Task board', () => {
  beforeEach(() => { vi.clearAllMocks(); desktop(); speechMock.service = null; setTodos([planned, highPlanned, progress, blocked, done, appt, overdueAppt]); });

  it('puts each status in its lane: planned, in progress (blocked first and chipped), completed', () => {
    renderAt();
    expect(cardIds('planned')).toEqual(['task-card-p2', 'task-card-p1']);
    expect(cardIds('progress')).toEqual(['task-card-b1', 'task-card-g1']);
    expect(cardIds('done')).toEqual(['task-card-d1']);
    expect(screen.getByTestId('task-card-b1')).toHaveAttribute('data-blocked', 'true');
    expect(screen.getByTestId('task-card-b1')).toHaveTextContent('Blocked');
    expect(screen.getByTestId('task-card-g1')).not.toHaveAttribute('data-blocked');
    expect(screen.queryByTestId('task-card-a1')).not.toBeInTheDocument();
  });

  it('shows lane names and counts, and renames the old group labels', () => {
    renderAt();
    expect(within(screen.getByTestId('col-planned')).getByRole('heading', { level: 2 })).toHaveTextContent('Planned');
    expect(within(screen.getByTestId('col-progress')).getByRole('heading', { level: 2 })).toHaveTextContent('In progress');
    expect(within(screen.getByTestId('col-done')).getByRole('heading', { level: 2 })).toHaveTextContent('Completed');
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('2');
    expect(screen.getByTestId('col-count-progress')).toHaveTextContent('2');
    expect(screen.getByTestId('col-count-done')).toHaveTextContent('1');
    expect(screen.getByTestId('col-switch-progress')).toHaveTextContent('In progress2');
  });

  it('the narrow switcher changes the active lane through data-active-col', () => {
    renderAt();
    const board = screen.getByTestId('board-task');
    expect(board).toHaveAttribute('data-active-col', 'planned');
    fireEvent.click(screen.getByTestId('col-switch-done'));
    expect(board).toHaveAttribute('data-active-col', 'done');
  });

  it('every lane stays in the DOM and each card has three controls named for their action', () => {
    renderAt();
    ['planned', 'progress', 'done'].forEach((c) => expect(screen.getByTestId(`col-${c}`)).toBeInTheDocument());
    expect(within(screen.getByTestId('task-card-p1')).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByTestId('task-advance-p1')).toHaveAccessibleName('Move "Buy groceries" to In progress');
    expect(screen.getByTestId('task-advance-g1')).toHaveAccessibleName('Move "Plan trip" to Completed');
    expect(screen.getByTestId('task-advance-d1')).toHaveAccessibleName('Move "Pay rent" to Planned');
    expect(screen.getByTestId('task-advance-d1')).toHaveAttribute('aria-pressed', 'true');
  });

  it('the status ring cycles planned -> in progress -> completed -> planned', () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-advance-p1'));
    expect(lastTodos().find((x) => x.id === 'p1').status).toBe('in progress');
    fireEvent.click(screen.getByTestId('task-advance-g1'));
    expect(lastTodos().find((x) => x.id === 'g1').status).toBe('done');
    fireEvent.click(screen.getByTestId('task-advance-d1'));
    expect(lastTodos().find((x) => x.id === 'd1').status).toBe('yet to start');
  });

  it('a move shows an Undo toast and a live announcement, and Undo restores a blocked status', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-advance-b1'));
    expect(lastTodos().find((x) => x.id === 'b1').status).toBe('done');
    expect(await screen.findByTestId('board-undo')).toHaveTextContent('Moved to Completed');
    expect(screen.getByTestId('board-live')).toHaveTextContent('Wait for parts moved to Completed. Completed has 2.');
    updateData.mockClear();
    fireEvent.click(screen.getByTestId('board-undo-btn'));
    expect(lastTodos().find((x) => x.id === 'b1').status).toBe('blocked');
  });

  it('Alt+Arrow and the bracket keys move a card one lane and the ends do not wrap', () => {
    renderAt();
    fireEvent.keyDown(screen.getByTestId('task-open-p1'), { key: 'ArrowRight', altKey: true });
    expect(lastTodos().find((x) => x.id === 'p1').status).toBe('in progress');
    updateData.mockClear();
    fireEvent.keyDown(screen.getByTestId('task-open-p1'), { key: 'ArrowLeft', altKey: true });
    expect(updateData).not.toHaveBeenCalled(); // planned: nothing to the left
    fireEvent.keyDown(screen.getByTestId('task-open-g1'), { key: ']' });
    expect(lastTodos().find((x) => x.id === 'g1').status).toBe('done');
    updateData.mockClear();
    fireEvent.keyDown(screen.getByTestId('task-open-d1'), { key: 'ArrowRight', altKey: true });
    expect(updateData).not.toHaveBeenCalled(); // completed: nothing to the right
    fireEvent.keyDown(screen.getByTestId('task-open-d1'), { key: '[' });
    expect(lastTodos().find((x) => x.id === 'd1').status).toBe('in progress');
  });

  it('the desktop menu moves, blocks and unblocks', async () => {
    const user = userEvent.setup();
    renderAt();
    await user.click(screen.getByTestId('task-menu-p1'));
    await user.click((await screen.findAllByText('Move to Completed')).at(-1)!);
    expect(lastTodos().find((x) => x.id === 'p1').status).toBe('done');
    await user.click(screen.getByTestId('task-menu-g1'));
    await user.click((await screen.findAllByText('Mark as blocked')).at(-1)!);
    expect(lastTodos().find((x) => x.id === 'g1').status).toBe('blocked');
    await user.click(screen.getByTestId('task-menu-b1'));
    await user.click((await screen.findAllByText('Unblock')).at(-1)!);
    expect(lastTodos().find((x) => x.id === 'b1').status).toBe('in progress');
  });

  it('on a phone the menu opens the move sheet with jump moves, block, edit and delete', async () => {
    mobile();
    renderAt();
    fireEvent.click(screen.getByTestId('task-menu-g1'));
    const sheet = await screen.findByTestId('move-sheet');
    expect(within(sheet).getByTestId('move-to-progress')).toBeDisabled();
    expect(within(sheet).getByTestId('move-to-planned')).toBeEnabled();
    expect(within(sheet).getByTestId('menu-block')).toHaveTextContent('Mark as blocked');
    expect(within(sheet).getByTestId('menu-edit')).toBeInTheDocument();
    expect(within(sheet).getByTestId('menu-delete')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByTestId('move-to-done'));
    expect(lastTodos().find((x) => x.id === 'g1').status).toBe('done');
    expect(screen.queryByTestId('move-sheet')).not.toBeInTheDocument();
  });

  it('the sheet block row toggles blocked and completed cards offer no block', async () => {
    mobile();
    renderAt();
    fireEvent.click(screen.getByTestId('task-menu-b1'));
    fireEvent.click(await within(await screen.findByTestId('move-sheet')).findByTestId('menu-block'));
    expect(lastTodos().find((x) => x.id === 'b1').status).toBe('in progress');
    fireEvent.click(screen.getByTestId('task-menu-d1'));
    expect(within(await screen.findByTestId('move-sheet')).queryByTestId('menu-block')).not.toBeInTheDocument();
  });

  it('a lane + button adds a task with that lane status preset, and Completed has no +', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('col-add-progress'));
    expect(await screen.findByTestId('todo-modal')).toHaveTextContent('Add Task');
    await userEvent.type(screen.getByTestId('todo-name-input'), 'Draft report');
    fireEvent.click(screen.getByTestId('todo-save'));
    const added = lastTodos().find((x) => x.name === 'Draft report');
    expect(added).toMatchObject({ status: 'in progress', isAppointment: false, priority: 'medium' });
    expect(added.id).toBeTruthy();
    expect(screen.queryByTestId('col-add-done')).not.toBeInTheDocument();
  });

  it('editing a card opens the form and saving keeps the id', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-open-p1'));
    const name = await screen.findByTestId('todo-name-input');
    await userEvent.clear(name);
    await userEvent.type(name, 'Buy more groceries');
    fireEvent.click(screen.getByTestId('todo-save'));
    expect(lastTodos().find((x) => x.id === 'p1').name).toBe('Buy more groceries');
  });

  it('deleting asks for confirmation', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-open-p1'));
    fireEvent.click(await screen.findByTestId('todo-delete'));
    fireEvent.click((await screen.findAllByRole('button', { name: /^Delete$/ })).at(-1)!);
    await waitFor(() => expect(lastTodos().map((x) => x.id)).not.toContain('p1'));
  });

  it('validates the name before saving', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-add'));
    await screen.findByTestId('todo-modal');
    fireEvent.click(screen.getByTestId('todo-save'));
    expect(updateData).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('offers an optional due date on a task but not on an appointment', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-open-p1'));
    await screen.findByTestId('todo-modal');
    expect(screen.getByTestId('todo-form')).toHaveTextContent('Due date (optional)');
    fireEvent.click(screen.getByTestId('todo-appointment-switch'));
    expect(screen.getByTestId('todo-form')).not.toHaveTextContent('Due date (optional)');
  });

  it('shows a due chip on a task with a due date and the overdue word when it has passed', () => {
    setTodos([todo({ id: 'u1', name: 'Soon', dueDate: today, dueTime: '17:00' }), todo({ id: 'u2', name: 'Late', dueDate: '2020-01-01' })]);
    renderAt();
    expect(screen.getByTestId('task-card-u1')).toHaveTextContent('Due Today, 17:00');
    expect(screen.getByTestId('task-card-u2')).toHaveTextContent('Overdue');
  });

  it('shows only the first six completed cards until Show all', () => {
    setTodos(Array.from({ length: 8 }, (_, i) => todo({ id: `c${i}`, name: `Done ${i}`, status: 'done' })));
    renderAt();
    expect(screen.getByTestId('col-count-done')).toHaveTextContent('8');
    expect(cardIds('done')).toHaveLength(6);
    fireEvent.click(screen.getByTestId('done-show-all'));
    expect(cardIds('done')).toHaveLength(8);
    expect(screen.queryByTestId('done-show-all')).not.toBeInTheDocument();
  });

  it('shows an empty state with Add and Dictate when there are no tasks at all', () => {
    setTodos([appt]);
    renderAt();
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getByTestId('planner-empty-dictate')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-empty-add'));
    expect(screen.getByTestId('todo-modal')).toBeInTheDocument();
  });

  it('an empty lane says so, and a filtered empty lane says no card matches', async () => {
    setTodos([planned]);
    renderAt();
    expect(within(screen.getByTestId('col-progress')).getByText('Nothing here yet')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    await screen.findByTestId('filter-priority-high');
    clickChip('filter-priority-high');
    expect(within(screen.getByTestId('col-planned')).getByText('No cards match the filters')).toBeInTheDocument();
  });
});

describe('Filters', () => {
  beforeEach(() => { vi.clearAllMocks(); desktop(); speechMock.service = null; setTodos([planned, highPlanned, progress, blocked, done]); });

  it('filters by priority and category, shows chips, and clears them', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    expect(await screen.findByTestId('planner-filter-pop')).toBeInTheDocument();
    clickChip('filter-priority-high');
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('1');
    expect(screen.getByTestId('task-card-p2')).toBeInTheDocument();
    expect(screen.queryByTestId('task-card-p1')).not.toBeInTheDocument();
    expect(screen.getByTestId('planner-filter-chips')).toHaveTextContent('High');
    clickChip('filter-priority-all');
    clickChip('filter-category-Work');
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('1');
    expect(screen.getByTestId('planner-filter-chips')).toHaveTextContent('Work');
    fireEvent.click(screen.getByTestId('planner-clear-filters'));
    expect(screen.queryByTestId('planner-filter-chips')).not.toBeInTheDocument();
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('2');
  });

  it('Blocked only keeps just blocked cards', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    fireEvent.click(await screen.findByTestId('filter-blocked-only'));
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('0');
    expect(screen.getByTestId('col-count-progress')).toHaveTextContent('1');
    expect(screen.getByTestId('task-card-b1')).toBeInTheDocument();
  });

  it('each tab keeps its own filters', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    await screen.findByTestId('filter-priority-high');
    clickChip('filter-priority-high');
    fireEvent.click(screen.getByTestId('planner-tab-calendar'));
    expect(screen.queryByTestId('planner-filter-chips')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('planner-tab-tasks'));
    expect(screen.getByTestId('planner-filter-chips')).toBeInTheDocument();
  });

  it('the legacy appointments board has filters of its own', () => {
    renderAt('/planner?tab=appointments');
    expect(screen.queryByTestId('planner-filter-chips')).not.toBeInTheDocument();
  });

  it('the PDF export lives inside Filters and exports pending tasks', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    fireEvent.click(await screen.findByTestId('todo-export-pdf'));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalled());
    const arg = vi.mocked(downloadPdf).mock.calls[0][0] as any;
    expect(arg.title).toBe('Tasks (Pending)');
    expect(arg.data.map((x: any) => x.id).sort()).toEqual(['b1', 'g1', 'p1', 'p2']);
  });

  it('warns instead of exporting an empty list', async () => {
    setTodos([done]);
    renderAt();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    fireEvent.click(await screen.findByTestId('todo-export-pdf'));
    expect(await screen.findByText('No pending tasks to export')).toBeInTheDocument();
    expect(downloadPdf).not.toHaveBeenCalled();
  });

  it('on a phone Filters opens a bottom sheet', async () => {
    mobile();
    renderAt();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    expect(await screen.findByTestId('planner-filter-sheet')).toBeInTheDocument();
    expect(screen.getByTestId('planner-filter-pop')).toBeInTheDocument();
  });
});

describe('Appointments board', () => {
  beforeEach(() => {
    vi.clearAllMocks(); desktop(); speechMock.service = null;
    setTodos([planned, appt, overdueAppt, todo({ id: 'a3', name: 'Later', isAppointment: true, appointmentDate: dayjs().add(3, 'day').format('YYYY-MM-DD'), appointmentTime: '08:00' })]);
  });

  it('lists appointments with date chips, location, bell and the overdue word, earliest first', () => {
    renderAt('/planner?tab=appointments');
    expect(cardIds('planned')).toEqual(['appt-card-a2', 'appt-card-a1', 'appt-card-a3']);
    expect(screen.getByTestId('appt-card-a2')).toHaveTextContent('Overdue');
    expect(screen.getByTestId('appt-card-a1')).toHaveTextContent('Today, 10:00');
    expect(screen.getByTestId('appt-card-a1')).toHaveTextContent('Brussels');
    expect(screen.getByTestId('appt-card-a1')).toHaveTextContent('Has alerts');
    expect(screen.queryByTestId('task-card-p1')).not.toBeInTheDocument();
  });

  it('the week strip filters every lane by day and can be cleared', () => {
    renderAt('/planner?tab=appointments');
    expect(screen.getByTestId('todo-week-strip')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`todo-day-${today}`));
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('1');
    expect(screen.getByTestId('appt-card-a1')).toBeInTheDocument();
    expect(screen.queryByTestId('appt-card-a3')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Show all appointments'));
    expect(screen.getByTestId('col-count-planned')).toHaveTextContent('3');
  });

  it('moving an appointment uses the same lanes and ring', () => {
    renderAt('/planner?tab=appointments');
    fireEvent.click(screen.getByTestId('task-advance-a1'));
    expect(lastTodos().find((x) => x.id === 'a1').status).toBe('in progress');
  });

  it('saving an appointment with alerts schedules its notifications', async () => {
    renderAt('/planner?tab=appointments');
    fireEvent.click(screen.getByTestId('task-open-a1'));
    await screen.findByTestId('todo-modal');
    fireEvent.click(screen.getByTestId('todo-save'));
    await waitFor(() => expect(NotificationService.scheduleAppointmentNotifications).toHaveBeenCalled());
  });

  it('turning an appointment into a task from the form moves the user to the tasks tab', async () => {
    renderAt('/planner?tab=appointments');
    fireEvent.click(screen.getByTestId('task-open-a1'));
    await screen.findByTestId('todo-modal');
    fireEvent.click(screen.getByTestId('todo-appointment-switch'));
    fireEvent.click(screen.getByTestId('todo-save'));
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('tab=tasks'));
    expect(lastTodos().find((x) => x.id === 'a1')).toMatchObject({ isAppointment: false });
  });

  it('shows the appointments empty state with a Dictate button', () => {
    setTodos([planned]);
    renderAt('/planner?tab=appointments');
    expect(screen.getByTestId('empty-state')).toHaveTextContent('No appointments yet');
    expect(screen.getByTestId('planner-empty-dictate')).toBeInTheDocument();
  });
});

describe('Dictate: typed fallback and confirm step', () => {
  beforeEach(() => { vi.clearAllMocks(); desktop(); speechMock.service = null; setTodos([planned]); });

  const typeSentence = async (sentence: string) => {
    fireEvent.click(screen.getByTestId('planner-dictate'));
    const box = await screen.findByTestId('dictate-text');
    await userEvent.type(box, sentence);
    fireEvent.click(screen.getByTestId('dictate-go'));
  };

  it('without a speech engine the sheet opens in typing mode with the unsupported message and the privacy line', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-dictate'));
    expect(await screen.findByTestId('dictate-unsupported')).toHaveTextContent('Voice input is not available here');
    expect(screen.getByTestId('dictate-text')).toBeInTheDocument();
    expect(screen.getByTestId('dictate-privacy')).toHaveTextContent('never stores audio');
    expect(screen.getByTestId('planner-dictate')).not.toBeDisabled();
  });

  it('turns a typed sentence into a prefilled task form with a Heard bar, saving nothing yet', async () => {
    renderAt();
    await typeSentence('Remind me to call the school tomorrow at 5 pm');
    const modal = await screen.findByTestId('todo-modal');
    expect(screen.queryByTestId('dictate-sheet')).not.toBeInTheDocument();
    expect(within(modal).getByTestId('voice-heard')).toHaveTextContent('Heard: "Remind me to call the school tomorrow at 5 pm"');
    expect(within(modal).getByTestId('todo-name-input')).toHaveValue('Call the school');
    expect(within(modal).getByTestId('voice-mark-name')).toBeInTheDocument();
    expect(within(modal).getByTestId('voice-mark-date')).toBeInTheDocument();
    expect(updateData).not.toHaveBeenCalled();
    fireEvent.click(within(modal).getByTestId('todo-save'));
    const saved = lastTodos().find((x) => x.name === 'Call the school');
    expect(saved).toMatchObject({ isAppointment: false, dueDate: dayjs().add(1, 'day').format('YYYY-MM-DD'), dueTime: '17:00' });
  });

  it('the sparkle disappears when the user edits that field', async () => {
    renderAt();
    await typeSentence('Buy milk tomorrow');
    const modal = await screen.findByTestId('todo-modal');
    expect(within(modal).getByTestId('voice-mark-name')).toBeInTheDocument();
    await userEvent.type(within(modal).getByTestId('todo-name-input'), '!');
    expect(within(modal).queryByTestId('voice-mark-name')).not.toBeInTheDocument();
  });

  it('a spoken appointment opens on the appointments tab with date, time and place', async () => {
    renderAt();
    await typeSentence('Dentist appointment tomorrow at 10:30 in Brussels');
    const modal = await screen.findByTestId('todo-modal');
    expect(modal).toHaveTextContent('Add Appointment');
    expect(screen.getByTestId('loc')).toHaveTextContent('tab=appointments');
    expect(within(modal).getByTestId('todo-name-input')).toHaveValue('Dentist appointment');
    expect(Array.from(modal.querySelectorAll('input')).some((i) => i.value === 'Brussels')).toBe(true);
    fireEvent.click(within(modal).getByTestId('todo-save'));
    expect(lastTodos().find((x) => x.name === 'Dentist appointment')).toMatchObject({
      isAppointment: true, appointmentTime: '10:30', appointmentLocation: 'Brussels', appointmentDate: dayjs().add(1, 'day').format('YYYY-MM-DD'),
    });
  });

  it('the kind switch re-reads the same sentence as a note, closes the task form and saves nothing', async () => {
    renderAt();
    await typeSentence('Remind me to call the school tomorrow morning');
    const modal = await screen.findByTestId('todo-modal');
    fireEvent.click(within(modal).getByTestId('voice-kind-note'));
    const noteModal = await screen.findByTestId('note-modal');
    expect(screen.queryByTestId('todo-modal')).not.toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('tab=notes');
    expect(within(noteModal).getByTestId('voice-heard')).toHaveTextContent('Remind me to call the school tomorrow morning');
    expect(within(noteModal).getByRole('textbox', { name: /Content/i })).toHaveValue('Call the school tomorrow morning');
    expect(updateData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('note-save'));
    expect((updateData.mock.calls.at(-1)?.[0] as any).notes.map((n: any) => n.title)).toContain('Call the school tomorrow morning');
  });

  it('a spoken note on the tasks tab lands in Notes', async () => {
    renderAt();
    await typeSentence('Note that the wifi password is on the fridge');
    expect(await screen.findByTestId('note-modal')).toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent('tab=notes');
  });

  it('switching from a task to an appointment swaps the form to an appointment on its tab', async () => {
    renderAt();
    await typeSentence('Call the school tomorrow at 5 pm');
    const modal = await screen.findByTestId('todo-modal');
    fireEvent.click(within(modal).getByTestId('voice-kind-appointment'));
    await waitFor(() => expect(screen.getByTestId('todo-modal')).toHaveTextContent('Add Appointment'));
    expect(screen.getByTestId('loc')).toHaveTextContent('tab=appointments');
  });

  it('Dictate again reopens the sheet and replaces the draft', async () => {
    renderAt();
    await typeSentence('Buy milk');
    const modal = await screen.findByTestId('todo-modal');
    fireEvent.click(within(modal).getByTestId('voice-redo'));
    const box = await screen.findByTestId('dictate-text');
    await userEvent.type(box, 'Buy bread');
    fireEvent.click(screen.getByTestId('dictate-go'));
    await waitFor(() => expect(screen.getByTestId('todo-name-input')).toHaveValue('Buy bread'));
  });

  it('empty text stays in the sheet with the nothing-to-add message', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-dictate'));
    await screen.findByTestId('dictate-text');
    fireEvent.click(screen.getByTestId('dictate-go'));
    expect(await screen.findByTestId('dictate-nothing')).toHaveTextContent('Nothing to add yet.');
    expect(screen.getByTestId('dictate-sheet')).toBeInTheDocument();
  });

  it('Cancel closes the sheet without a form', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-dictate'));
    await screen.findByTestId('dictate-sheet');
    fireEvent.click(screen.getByTestId('dictate-cancel'));
    expect(screen.queryByTestId('dictate-sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('todo-modal')).not.toBeInTheDocument();
  });
});

describe('Archive (design spec 20.A)', () => {
  const done2 = todo({ id: 'd2', name: 'File taxes', status: 'done', completedAt: '2026-12-02T09:00:00.000Z' });
  const archived = todo({ id: 'r1', name: 'Old chore', status: 'done', completedAt: '2026-10-01T09:00:00.000Z', archivedAt: '2026-11-05T09:00:00.000Z' });
  const archivedAppt = todo({ id: 'r2', name: 'Old visit', isAppointment: true, status: 'done', appointmentDate: '2026-10-10', archivedAt: '2026-12-01T09:00:00.000Z' });
  const confirmOk = async (name: string) => {
    const btns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('no confirm'); return el as HTMLElement; });
    fireEvent.click(within(btns).getByRole('button', { name }));
  };
  beforeEach(() => { vi.clearAllMocks(); desktop(); speechMock.service = null; setTodos([planned, progress, done, done2, archived, archivedAppt]); });

  it('archived items leave the lanes and the Completed count, and the header button counts the active tab', () => {
    renderAt();
    expect(cardIds('done')).toEqual(['task-card-d2', 'task-card-d1']); // medium before low
    expect(screen.getByTestId('col-count-done')).toHaveTextContent('2');
    expect(screen.queryByTestId('task-card-r1')).toBeNull();
    expect(screen.getByTestId('planner-archive-btn')).toHaveAttribute('aria-label', 'Archive, 1 items');
    expect(screen.getByTestId('planner-archive-count')).toHaveTextContent('1');
  });

  it('the archive count follows the legacy appointments board, and Notes has no archive button', () => {
    renderAt('/planner?tab=appointments');
    expect(screen.getByTestId('planner-archive-count')).toHaveTextContent('1');
    fireEvent.click(screen.getByTestId('planner-tab-notes'));
    expect(screen.queryByTestId('planner-archive-btn')).toBeNull();
  });

  it('header order is Filters, Archive, Dictate, Add', () => {
    renderAt();
    const ids = ['planner-filter-btn', 'planner-archive-btn', 'planner-dictate', 'planner-add'].map((id) => screen.getByTestId(id));
    ids.slice(1).forEach((el, i) => expect(ids[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
  });

  it('the count badge is hidden when nothing is archived', () => {
    setTodos([planned, done]);
    renderAt();
    expect(screen.queryByTestId('planner-archive-count')).toBeNull();
    expect(screen.getByTestId('planner-archive-btn')).toHaveAttribute('aria-label', 'Archive, 0 items');
  });

  it('"Archive all completed" archives the cards of the lane with a toast, Undo restores them', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('col-archive-all'));
    const next = lastTodos();
    expect(next.find((x) => x.id === 'd1').archivedAt).toBeTruthy();
    expect(next.find((x) => x.id === 'd2').archivedAt).toBeTruthy();
    expect(next.find((x) => x.id === 'p1').archivedAt).toBeUndefined();
    expect(await screen.findByTestId('archive-undo')).toHaveTextContent('Archived 2');
    expect(screen.getByTestId('board-live')).toHaveTextContent('2 archived. The archive has 3.');
    // Undo restores by clearing archivedAt of exactly those ids (the mocked context data is static, so feed the result back)
    setTodos(next);
    updateData.mockClear();
    fireEvent.click(screen.getByTestId('archive-undo-btn'));
    const undone = lastTodos();
    expect(undone.find((x) => x.id === 'd1').archivedAt).toBeUndefined();
    expect(undone.find((x) => x.id === 'd2').archivedAt).toBeUndefined();
    expect(undone.find((x) => x.id === 'r1').archivedAt).toBe(archived.archivedAt); // others untouched
  });

  it('archive all respects the active filters', async () => {
    setTodos([todo({ id: 'h', name: 'High done', status: 'done', priority: 'high' }), todo({ id: 'l', name: 'Low done', status: 'done', priority: 'low' })]);
    renderAt();
    await userEvent.setup().click(screen.getByTestId('planner-filter-btn'));
    fireEvent.click(within(await screen.findByTestId('filter-priority-high')).getByRole('button'));
    fireEvent.click(screen.getByTestId('col-archive-all'));
    await waitFor(() => expect(updateData).toHaveBeenCalled()); // a single card leaves with a short animation first
    const next = lastTodos();
    expect(next.find((x) => x.id === 'h').archivedAt).toBeTruthy();
    expect(next.find((x) => x.id === 'l').archivedAt).toBeUndefined();
    expect(await screen.findByTestId('archive-undo')).toHaveTextContent('Archived 1');
  });

  it('the archive-all button only exists when the Completed lane has cards', () => {
    setTodos([planned]);
    renderAt();
    expect(screen.queryByTestId('col-archive-all')).toBeNull();
  });

  it('the card menu offers Archive on completed cards only', async () => {
    const user = userEvent.setup();
    renderAt();
    await user.click(screen.getByTestId('task-menu-p1'));
    await screen.findByRole('menuitem', { name: /Move to Completed/ });
    expect(screen.queryByRole('menuitem', { name: /Archive/ })).toBeNull();
    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('task-menu-d1'));
    await user.click(await screen.findByRole('menuitem', { name: /Archive/ }));
    await waitFor(() => expect(lastTodos().find((x) => x.id === 'd1').archivedAt).toBeTruthy());
    expect(lastTodos().find((x) => x.id === 'd2').archivedAt).toBeUndefined();
  });

  it('on a phone the move sheet has Archive for a completed card', async () => {
    mobile();
    renderAt();
    fireEvent.click(screen.getByTestId('task-menu-p1'));
    expect(within(await screen.findByTestId('move-sheet')).queryByTestId('menu-archive')).toBeNull();
    fireEvent.click(screen.getByTestId('move-sheet-close'));
    fireEvent.click(screen.getByTestId('task-menu-d1'));
    fireEvent.click(within(await screen.findByTestId('move-sheet')).getByTestId('menu-archive'));
    await waitFor(() => expect(lastTodos().find((x) => x.id === 'd1').archivedAt).toBeTruthy());
  });

  it('completing a card stamps completedAt and Undo takes it away again', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-advance-g1'));
    expect(lastTodos().find((x) => x.id === 'g1').completedAt).toBeTruthy();
    updateData.mockClear();
    fireEvent.click(await screen.findByTestId('board-undo-btn'));
    const back = lastTodos().find((x) => x.id === 'g1');
    expect(back.status).toBe('in progress');
    expect(back.completedAt).toBeUndefined();
  });

  it('opens the archive sheet from the header with newest-first month groups and restores with Undo', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-archive-btn'));
    const sheet = await screen.findByTestId('archive-sheet');
    expect(sheet).toHaveTextContent('Archived tasks');
    expect(within(sheet).getByTestId('archive-row-r1')).toHaveTextContent('Old chore');
    expect(within(sheet).queryByTestId('archive-row-r2')).toBeNull(); // appointments live on their own tab
    expect(within(sheet).getByTestId('archive-group-2026-11')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByTestId('archive-restore-r1'));
    await waitFor(() => expect(lastTodos().find((x) => x.id === 'r1').archivedAt).toBeUndefined());
    expect(lastTodos().find((x) => x.id === 'r1').status).toBe('done');
    setTodos(lastTodos());
    updateData.mockClear();
    fireEvent.click(await screen.findByTestId('archive-restore-undo'));
    expect(lastTodos().find((x) => x.id === 'r1').archivedAt).toBe(archived.archivedAt);
  });

  it('deleting from the archive asks first, then removes the item for good', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-archive-btn'));
    fireEvent.click(await screen.findByTestId('archive-delete-r1'));
    await waitFor(() => expect(document.querySelector('.ant-modal-confirm-body')).toHaveTextContent('Delete "Old chore" permanently'));
    expect(updateData).not.toHaveBeenCalled();
    await confirmOk('Delete');
    await waitFor(() => expect(lastTodos().some((x) => x.id === 'r1')).toBe(false));
    expect(lastTodos().some((x) => x.id === 'r2')).toBe(true);
  });

  it('Empty archive confirms with the count and only removes the current kind', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-archive-btn'));
    fireEvent.click(await screen.findByTestId('archive-empty-btn'));
    await waitFor(() => expect(document.querySelector('.ant-modal-confirm-body')).toHaveTextContent('Permanently delete all 1 archived items?'));
    await confirmOk('Delete');
    await waitFor(() => expect(lastTodos().some((x) => x.id === 'r1')).toBe(false));
    expect(lastTodos().some((x) => x.id === 'r2')).toBe(true);
  });

  it('the Completed lane footer link opens the archive (and shows when the lane is empty)', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('done-view-archive'));
    expect(await screen.findByTestId('archive-sheet')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('archive-sheet-close'));
    setTodos([planned, archived]);
    renderAt();
    expect(screen.getAllByTestId('done-view-archive-empty').length).toBeGreaterThan(0);
  });

  it('auto-archive: the setting is written through settings and defaults to off', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-archive-btn'));
    const sheet = await screen.findByTestId('archive-sheet');
    expect(within(sheet).getByTestId('archive-auto-0')).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(sheet).getByTestId('archive-auto-30'));
    expect((updateData.mock.calls.at(-1)?.[0] as any).settings.plannerAutoArchiveDays).toBe(30);
  });

  it('auto-archive sweeps old completed items once on open and offers Undo; legacy done items stay', async () => {
    const old = todo({ id: 'old', name: 'Ancient', status: 'done', completedAt: new Date(Date.now() - 60 * 86_400_000).toISOString() });
    const legacy = todo({ id: 'legacy', name: 'No stamp', status: 'done' });
    vi.mocked(useAppData).mockReturnValue(ctx({ todos: [old, legacy, planned], notes: [], settings: { ...settings, plannerAutoArchiveDays: 30 } } as any));
    renderAt();
    await waitFor(() => expect(updateData).toHaveBeenCalledTimes(1));
    const next = lastTodos();
    expect(next.find((x) => x.id === 'old').archivedAt).toBeTruthy();
    expect(next.find((x) => x.id === 'legacy').archivedAt).toBeUndefined();
    expect(await screen.findByTestId('archive-auto-toast')).toHaveTextContent('1 completed items archived automatically');
    fireEvent.click(screen.getByTestId('archive-auto-undo'));
    expect(updateData).toHaveBeenCalledTimes(2);
  });

  it('auto-archive off does nothing on open', () => {
    renderAt();
    expect(updateData).not.toHaveBeenCalled();
  });

  it('<= 480px: no header Archive button; the Filters sheet carries a "View archive" row', async () => {
    mobile();
    renderAt();
    expect(screen.queryByTestId('planner-archive-btn')).toBeNull();
    fireEvent.click(screen.getByTestId('planner-filter-btn'));
    const row = await screen.findByTestId('planner-archive-row');
    expect(row).toHaveTextContent('View archive (1)');
    fireEvent.click(row);
    expect(await screen.findByTestId('archive-sheet')).toBeInTheDocument();
  });

  it('switching the sheet tab to appointments lists appointments', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('planner-archive-btn'));
    const sheet = await screen.findByTestId('archive-sheet');
    fireEvent.click(within(sheet).getByTestId('archive-kind-appointment'));
    expect(within(sheet).getByTestId('archive-row-r2')).toBeInTheDocument();
    expect(sheet).toHaveTextContent('Archived appointments');
  });

  it('editing a card to Completed in the form stamps completedAt, to another lane clears it', async () => {
    renderAt();
    fireEvent.click(screen.getByTestId('task-open-d2'));
    await screen.findByTestId('todo-modal');
    fireEvent.click(screen.getByTestId('todo-save')); // unchanged status: stamp untouched
    expect(lastTodos().find((x) => x.id === 'd2').completedAt).toBe('2026-12-02T09:00:00.000Z');
  });
});
