import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { App } from 'antd';
import '../../i18n';
import type { TodoItem } from '../../types';
import ArchiveSheet, { type ArchiveSheetProps } from './ArchiveSheet';

const item = (id: string, over: Partial<TodoItem> = {}): TodoItem => ({
  id, name: `Item ${id}`, priority: 'medium', status: 'done', isAppointment: false, category: 'Home',
  completedAt: '2026-12-03T09:00:00.000Z', archivedAt: '2026-12-20T09:00:00.000Z', ...over,
});

const base = (over: Partial<ArchiveSheetProps> = {}): ArchiveSheetProps => ({
  open: true, kind: 'task', onKindChange: vi.fn(), items: [item('a'), item('b', { archivedAt: '2026-11-02T09:00:00.000Z', completedAt: undefined, priority: 'high' })],
  counts: { task: 2, appointment: 1 }, locale: 'en', format: (d) => d.slice(0, 10), autoDays: 0, onAutoDaysChange: vi.fn(),
  onRestore: vi.fn(), onDelete: vi.fn(), onClose: vi.fn(), ...over,
});
const renderSheet = (props: ArchiveSheetProps) => render(<App><ArchiveSheet {...props} /></App>);
const confirmOk = async () => {
  const btns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('none'); return el as HTMLElement; });
  fireEvent.click(within(btns).getByRole('button', { name: 'Delete' }));
};

describe('ArchiveSheet', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('renders nothing when closed', () => {
    renderSheet(base({ open: false }));
    expect(screen.queryByTestId('archive-sheet')).toBeNull();
  });

  it('is a dialog titled by kind with the count line and month groups, newest first', () => {
    renderSheet(base());
    expect(screen.getByRole('dialog', { name: 'Archived tasks' })).toBeInTheDocument();
    expect(screen.getByTestId('archive-sub')).toHaveTextContent('2 items, newest first');
    const groups = screen.getAllByRole('heading', { level: 3 });
    expect(groups).toHaveLength(2);
    expect(screen.getByTestId('archive-group-2026-12')).toContainElement(screen.getByTestId('archive-row-a'));
    expect(screen.getByTestId('archive-group-2026-11')).toContainElement(screen.getByTestId('archive-row-b'));
  });

  it('rows show completed and archived dates only when known, and the High priority word', () => {
    renderSheet(base());
    expect(screen.getByTestId('archive-row-a')).toHaveTextContent('Completed 2026-12-03');
    expect(screen.getByTestId('archive-row-a')).toHaveTextContent('Archived 2026-12-20');
    expect(screen.getByTestId('archive-row-b')).not.toHaveTextContent('Completed');
    expect(screen.getByTestId('archive-row-b')).toHaveTextContent('High');
  });

  it('Restore and Delete are real buttons named after the item', () => {
    renderSheet(base());
    expect(screen.getByTestId('archive-restore-a')).toHaveAttribute('aria-label', 'Restore "Item a" to Completed');
    expect(screen.getByTestId('archive-delete-a')).toHaveAttribute('aria-label', 'Delete "Item a" permanently');
    expect(screen.getByTestId('archive-restore-a').tagName).toBe('BUTTON');
  });

  it('Restore calls onRestore with the id after the leave animation', async () => {
    const props = base();
    renderSheet(props);
    fireEvent.click(screen.getByTestId('archive-restore-a'));
    expect(screen.getByTestId('archive-row-a')).toHaveAttribute('data-leaving', 'true');
    await waitFor(() => expect(props.onRestore).toHaveBeenCalledWith(['a']));
  });

  it('Delete asks first and only then calls onDelete', async () => {
    const props = base();
    renderSheet(props);
    fireEvent.click(screen.getByTestId('archive-delete-a'));
    await waitFor(() => expect(document.querySelector('.ant-modal-confirm-body')).toHaveTextContent('Delete "Item a" permanently? This cannot be undone.'));
    expect(props.onDelete).not.toHaveBeenCalled();
    await confirmOk();
    await waitFor(() => expect(props.onDelete).toHaveBeenCalledWith(['a']));
  });

  it('Empty archive confirms with the count and deletes every listed id', async () => {
    const props = base();
    renderSheet(props);
    fireEvent.click(screen.getByTestId('archive-empty-btn'));
    await waitFor(() => expect(document.querySelector('.ant-modal-confirm-body')).toHaveTextContent('Permanently delete all 2 archived items?'));
    await confirmOk();
    await waitFor(() => expect(props.onDelete).toHaveBeenCalledWith(['a', 'b']));
  });

  it('empty state: explains, disables Empty archive, still offers the auto-archive setting', () => {
    renderSheet(base({ items: [], counts: { task: 0, appointment: 0 } }));
    expect(screen.getByText('Nothing archived yet')).toBeInTheDocument();
    expect(screen.getByTestId('archive-empty-btn')).toBeDisabled();
    expect(screen.getByTestId('archive-auto')).toBeInTheDocument();
  });

  it('tabs show counts and switch the kind; appointments get the date chip', () => {
    const props = base();
    const { rerender } = renderSheet(props);
    expect(screen.getByTestId('archive-kind-task')).toHaveTextContent('2');
    expect(screen.getByTestId('archive-kind-appointment')).toHaveTextContent('1');
    fireEvent.click(screen.getByTestId('archive-kind-appointment'));
    expect(props.onKindChange).toHaveBeenCalledWith('appointment');
    rerender(<App><ArchiveSheet {...props} kind="appointment" items={[item('z', { isAppointment: true, appointmentDate: '2026-10-10' })]} /></App>);
    expect(screen.getByRole('dialog', { name: 'Archived appointments' })).toBeInTheDocument();
    expect(screen.getByTestId('archive-row-z')).toHaveTextContent('2026-10-10');
  });

  it('search appears only above 8 items and filters by name or category', () => {
    renderSheet(base());
    expect(screen.queryByTestId('archive-search')).toBeNull();
  });
  it('search filters a long list', () => {
    const many = Array.from({ length: 9 }, (_, i) => item(`n${i}`, { name: i === 4 ? 'Tax return' : `Chore ${i}` }));
    renderSheet(base({ items: many }));
    const search = screen.getByRole('searchbox', { name: 'Search the archive' });
    expect(screen.getByTestId('archive-search')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'tax' } });
    expect(screen.getByTestId('archive-row-n4')).toBeInTheDocument();
    expect(screen.queryByTestId('archive-row-n3')).toBeNull();
    fireEvent.change(search, { target: { value: 'home' } }); // category
    expect(screen.getByTestId('archive-row-n3')).toBeInTheDocument();
  });

  it('auto-archive control shows the current setting and reports a change', () => {
    const props = base({ autoDays: 14 });
    renderSheet(props);
    expect(screen.getByTestId('archive-auto-14')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('archive-auto-0')).toHaveTextContent('Off');
    expect(screen.getByTestId('archive-auto-7')).toHaveTextContent('7 days');
    fireEvent.click(screen.getByTestId('archive-auto-90'));
    expect(props.onAutoDaysChange).toHaveBeenCalledWith(90);
    expect(screen.getByText(/Applies when you open the Planner/)).toBeInTheDocument();
  });

  it('Esc closes the sheet', () => {
    const props = base();
    renderSheet(props);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalled();
  });
});
