import { createRef } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react';
import { App } from 'antd';
import '../../../i18n';
import type { CalendarEvent, TodoItem } from '../../../types';

vi.mock('../../../hooks/useResponsive', () => ({ useResponsive: vi.fn() }));
import { useResponsive } from '../../../hooks/useResponsive';
import CalendarPanel, { type CalendarPanelProps } from './CalendarPanel';
import type { PanelHandle } from '../TaskBoard';

// Monday 21 December 2026, 08:00 local. The panel gets this as its injected clock.
const NOW = new Date(2026, 11, 21, 8, 0);
const ev = (o: Partial<CalendarEvent> & { id: string }): CalendarEvent => ({ title: o.id, kind: 'important', date: '2026-12-24', repeat: 'none', remindDays: [], ...o });
const dentist = ev({ id: 'dentist', title: 'Dentist', kind: 'appointment', date: '2026-12-21', time: '14:30', remindDays: [0] });
const birthday = ev({ id: 'bday', title: 'Sofie birthday', date: '2010-12-24', repeat: 'yearly' });
const tax = ev({ id: 'tax', title: 'House tax', date: '2020-01-02', repeat: 'yearly', remindDays: [30], needsAction: true });
const passport = ev({ id: 'pass', title: 'Passport expires', date: '2027-09-30' });

const onSave = vi.fn();
const onOpenLegacy = vi.fn();
const desktop = (on: boolean) => vi.mocked(useResponsive).mockReturnValue({ isMobile: !on, isTablet: !on, isDesktop: on, width: on ? 1200 : 390 });

function setup(props: Partial<CalendarPanelProps> = {}) {
  const ref = createRef<PanelHandle>();
  const utils = render(
    <App>
      <CalendarPanel ref={ref} events={[dentist, birthday, tax, passport]} todos={[]} locale="en" now={NOW} onSave={onSave} onOpenLegacy={onOpenLegacy} {...props} />
    </App>,
  );
  return { ref, ...utils };
}

beforeEach(() => { vi.clearAllMocks(); desktop(false); });

describe('Upcoming', () => {
  it('groups by today / week / month / later with the injected today', () => {
    setup();
    expect(within(screen.getByTestId('group-today')).getByText('Dentist')).toBeInTheDocument();
    expect(screen.getByTestId('group-today')).toHaveTextContent('Today');
    expect(within(screen.getByTestId('group-week')).getByText('Sofie birthday')).toBeInTheDocument();
    expect(within(screen.getByTestId('group-later')).getByText('House tax')).toBeInTheDocument();
    expect(within(screen.getByTestId('group-later')).getByText('Passport expires')).toBeInTheDocument();
    expect(screen.queryByTestId('group-month')).not.toBeInTheDocument();
  });

  it('shows a time chip, a repeat line and a needs-action chip', () => {
    setup();
    expect(screen.getByTestId('event-row-dentist')).toHaveTextContent('2:30 PM');
    expect(screen.getByTestId('event-row-bday')).toHaveTextContent('In 3 days');
    expect(screen.getByTestId('event-row-bday')).toHaveTextContent('Every year');
    expect(screen.getByTestId('event-row-tax')).toHaveTextContent('Needs action');
    expect(screen.getByTestId('event-row-pass')).toHaveTextContent('Important date');
  });

  it('shows a linked to-do chip once the to-do exists', () => {
    const todo = { id: 't', name: 'House tax', priority: 'medium', status: 'yet to start', isAppointment: false, eventId: 'tax', dueDate: '2027-01-02' } as TodoItem;
    setup({ todos: [todo] });
    expect(screen.getByTestId('event-row-tax')).toHaveTextContent('To-do');
  });

  it('shows the empty state with an add button that opens the sheet', () => {
    setup({ events: [] });
    expect(screen.getByTestId('empty-state')).toHaveTextContent('Nothing planned yet');
    fireEvent.click(screen.getByTestId('empty-state-action'));
    expect(screen.getByTestId('calendar-add-sheet')).toBeInTheDocument();
  });

  it('legacy appointments appear and open the appointments board instead of the form', () => {
    const legacy = { id: 'a1', name: 'Old visit', priority: 'medium', status: 'yet to start', isAppointment: true, appointmentDate: '2026-12-22', appointmentTime: '09:00' } as TodoItem;
    setup({ events: [], todos: [legacy] });
    fireEvent.click(screen.getByTestId('event-row-legacy:a1'));
    expect(onOpenLegacy).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('event-form')).not.toBeInTheDocument();
  });
});

describe('Month and Dates views', () => {
  it('month: dots on busy days, selecting a day lists it, navigation moves months', () => {
    setup();
    fireEvent.click(screen.getByTestId('cal-view-month'));
    expect(screen.getByTestId('month-title')).toHaveTextContent('December 2026');
    expect(screen.getByTestId('day-2026-12-21')).toHaveAttribute('aria-current', 'date');
    expect(screen.getByTestId('day-2026-12-24').querySelectorAll('.pp-cal-dots i')).toHaveLength(1);
    expect(screen.getByTestId('day-2026-12-22').querySelectorAll('.pp-cal-dots i')).toHaveLength(0);
    expect(within(screen.getByTestId('month-day-list')).getByText('Dentist')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('day-2026-12-24'));
    expect(screen.getByTestId('day-2026-12-24')).toHaveAttribute('aria-selected', 'true');
    expect(within(screen.getByTestId('month-day-list')).getByText('Sofie birthday')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('day-2026-12-25'));
    expect(screen.getByTestId('month-day-empty')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('month-next'));
    expect(screen.getByTestId('month-title')).toHaveTextContent('January 2027');
    fireEvent.click(screen.getByTestId('month-prev'));
    fireEvent.click(screen.getByTestId('month-prev'));
    expect(screen.getByTestId('month-title')).toHaveTextContent('November 2026');
  });

  it('dates: repeating by next occurrence, one-off important dates below, appointments excluded', () => {
    setup();
    fireEvent.click(screen.getByTestId('cal-view-dates'));
    const rep = within(screen.getByTestId('dates-repeating')).getAllByRole('button').map((b) => b.getAttribute('data-testid'));
    expect(rep).toEqual(['event-row-bday', 'event-row-tax']);
    expect(within(screen.getByTestId('dates-once')).getByText('Passport expires')).toBeInTheDocument();
    expect(screen.queryByText('Dentist')).not.toBeInTheDocument();
  });

  it('dates: empty state', () => {
    setup({ events: [] });
    fireEvent.click(screen.getByTestId('cal-view-dates'));
    expect(screen.getByTestId('empty-state')).toHaveTextContent('No important dates yet');
  });

  it('desktop shows Upcoming beside the month grid and has no separate Month view', () => {
    desktop(true);
    setup();
    expect(screen.queryByTestId('cal-view-month')).not.toBeInTheDocument();
    expect(screen.getByTestId('calendar-upcoming')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-month')).toBeInTheDocument();
  });
});

describe('Add and edit', () => {
  const open = (which: 'appointment' | 'important' | 'repeating') => {
    fireEvent.click(screen.getByTestId('empty-state-action'));
    fireEvent.click(screen.getByTestId(`add-${which}`));
  };
  const type = (v: string) => fireEvent.change(screen.getByTestId('event-title-input'), { target: { value: v } });

  it('openAdd (the header plus) opens the three-choice sheet; voice does nothing here', () => {
    const { ref } = setup();
    act(() => ref.current!.openFromVoice({} as never, ''));
    expect(screen.queryByTestId('calendar-add-sheet')).not.toBeInTheDocument();
    act(() => ref.current!.openAdd());
    const sheet = screen.getByTestId('calendar-add-sheet');
    ['appointment', 'important', 'repeating'].forEach((m) => expect(within(sheet).getByTestId(`add-${m}`)).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('add-appointment'));
    expect(screen.getByTestId('event-modal')).toHaveTextContent('New appointment');
  });

  it('a new appointment defaults to reminders on the day and 1 day before, and saves a trimmed event', async () => {
    setup({ events: [] });
    open('appointment');
    expect(screen.getByTestId('event-time')).toBeInTheDocument();
    expect(within(screen.getByTestId('event-remind-0')).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByTestId('event-remind-1')).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByTestId('event-remind-7')).getByRole('button')).toHaveAttribute('aria-pressed', 'false');
    type('  Dentist  ');
    fireEvent.click(screen.getByTestId('event-save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const saved = onSave.mock.calls[0][0].events[0] as CalendarEvent;
    expect(saved).toMatchObject({ title: 'Dentist', kind: 'appointment', date: '2026-12-21', repeat: 'none', remindDays: [0, 1] });
    expect(saved.id).toBeTruthy();
    expect(onSave.mock.calls[0][0].todos).toEqual([]);
  });

  it('requires a title', () => {
    setup({ events: [] });
    open('important');
    fireEvent.click(screen.getByTestId('event-save'));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a title');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByTestId('event-time')).not.toBeInTheDocument();
  });

  it('reminders are a multi-select', () => {
    setup({ events: [] });
    open('important');
    const chip = (d: number) => within(screen.getByTestId(`event-remind-${d}`)).getByRole('button');
    fireEvent.click(chip(30));
    fireEvent.click(chip(1));
    expect(chip(30)).toHaveAttribute('aria-pressed', 'true');
    expect(chip(1)).toHaveAttribute('aria-pressed', 'false');
    type('Passport');
    fireEvent.click(screen.getByTestId('event-save'));
    expect(onSave.mock.calls[0][0].events[0].remindDays).toEqual([30]);
  });

  it('a repeating date picks its cycle and, with "needs an action", creates the linked to-do when its reminder is already due', () => {
    setup({ events: [] });
    open('repeating');
    fireEvent.click(screen.getByTestId('event-repeat-monthly'));
    fireEvent.click(within(screen.getByTestId('event-remind-1')).getByRole('button')); // none left
    expect(screen.queryByTestId('event-action-preview')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('event-needs-action'));
    type('Pay rent');
    expect(screen.getByTestId('event-action-preview')).toHaveTextContent('To-do: Pay rent');
    fireEvent.click(screen.getByTestId('event-save'));
    const { events, todos } = onSave.mock.calls[0][0];
    expect(events[0]).toMatchObject({ repeat: 'monthly', needsAction: true, remindDays: [] });
    expect(todos).toHaveLength(1);
    expect(todos[0]).toMatchObject({ name: 'Pay rent', dueDate: '2026-12-21', eventId: events[0].id, isAppointment: false });
  });

  it('a needs-action date inside its reminder lead time creates the to-do straight away, due on the date', () => {
    setup({ events: [] });
    open('important');
    fireEvent.click(screen.getByTestId('event-needs-action'));
    type('Soon thing');
    fireEvent.click(screen.getByTestId('event-save'));
    expect(onSave.mock.calls[0][0].todos).toHaveLength(1);
    expect(onSave.mock.calls[0][0].todos[0]).toMatchObject({ name: 'Soon thing', dueDate: '2026-12-21' });
  });

  it('tapping a row edits the stored event: fields are prefilled and save replaces it', () => {
    setup();
    fireEvent.click(screen.getByTestId('event-row-dentist'));
    expect(screen.getByTestId('event-modal')).toHaveTextContent('Edit');
    expect(screen.getByTestId('event-title-input')).toHaveValue('Dentist');
    type('Dentist (moved)');
    fireEvent.click(screen.getByTestId('event-save'));
    const { events } = onSave.mock.calls[0][0];
    expect(events).toHaveLength(4);
    expect(events.find((e: CalendarEvent) => e.id === 'dentist')).toMatchObject({ title: 'Dentist (moved)', time: '14:30' });
  });

  it('turning "needs an action" off on edit removes the open linked to-do', () => {
    const linked = { id: 't', name: 'House tax', priority: 'medium', status: 'yet to start', isAppointment: false, eventId: 'tax', dueDate: '2027-01-02' } as TodoItem;
    setup({ todos: [linked] });
    fireEvent.click(screen.getByTestId('event-row-tax'));
    expect(screen.getByTestId('event-action-preview')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('event-needs-action'));
    fireEvent.click(screen.getByTestId('event-save'));
    expect(onSave.mock.calls[0][0].todos).toEqual([]);
    expect(onSave.mock.calls[0][0].events.find((e: CalendarEvent) => e.id === 'tax').needsAction).toBe(false);
  });

  it('delete asks first, then removes the event and its open to-do', async () => {
    const linked = { id: 't', name: 'House tax', priority: 'medium', status: 'yet to start', isAppointment: false, eventId: 'tax' } as TodoItem;
    const keep = { id: 'k', name: 'Other', priority: 'medium', status: 'yet to start', isAppointment: false } as TodoItem;
    setup({ todos: [linked, keep] });
    fireEvent.click(screen.getByTestId('event-row-tax'));
    fireEvent.click(screen.getByTestId('event-delete'));
    expect(onSave).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2));
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[1]);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const patch = onSave.mock.calls[0][0];
    expect(patch.events.map((e: CalendarEvent) => e.id)).toEqual(['dentist', 'bday', 'pass']);
    expect(patch.todos.map((x: TodoItem) => x.id)).toEqual(['k']);
  });
});
