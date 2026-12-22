import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import '../i18n';
import i18n from '../i18n';
import type { AppData, CalendarEvent } from '../types';

vi.mock('../context/AppContext', () => ({ useAppData: vi.fn() }));
const native = vi.hoisted(() => ({ on: false }));
const privacy = vi.hoisted(() => ({ hide: false }));
vi.mock('../context/PrivacyContext', () => ({ usePrivacy: () => ({ prefs: { hideAmounts: privacy.hide } }) }));
vi.mock('../services/ReminderService', () => ({ default: { isNative: () => native.on, syncEvents: vi.fn().mockResolvedValue(undefined) } }));

import { useAppData } from '../context/AppContext';
import ReminderService from '../services/ReminderService';
import { reminderBody, useCalendarSync } from './useCalendarSync';

const NOW = new Date(2031, 4, 15, 8, 0, 0);
const tax: CalendarEvent = { id: 'tax', title: 'Pay tax', kind: 'important', date: '2031-05-20', repeat: 'none', remindDays: [7], needsAction: true };
const dentist: CalendarEvent = { id: 'd', title: 'Dentist', kind: 'appointment', date: '2031-05-16', time: '10:00', repeat: 'none', remindDays: [0, 1] };
const updateData = vi.fn().mockResolvedValue(undefined);
const setData = (events: CalendarEvent[], todos: unknown[] = [], extra: { isDemo?: boolean; locale?: string } = {}) => vi.mocked(useAppData).mockReturnValue({ data: { events, todos, settings: { locale: extra.locale ?? 'en' } } as unknown as AppData, updateData, isDemo: extra.isDemo } as never);

beforeEach(() => {
  vi.clearAllMocks();
  native.on = false;
  privacy.hide = false;
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('useCalendarSync: linked to-dos', () => {
  it('creates the to-do of a needs-action event once its reminder is due, only once', () => {
    setData([tax]);
    const { rerender } = renderHook(() => useCalendarSync(0));
    expect(updateData).toHaveBeenCalledTimes(1);
    const todos = (updateData.mock.calls[0][0] as { todos: { name: string; eventId: string; dueDate: string }[] }).todos;
    expect(todos).toHaveLength(1);
    expect(todos[0]).toMatchObject({ name: 'Pay tax', eventId: 'tax', dueDate: '2031-05-20' });
    rerender();
    expect(updateData).toHaveBeenCalledTimes(1);
  });

  it('stamps the event with the occurrence that got its to-do', () => {
    setData([tax]);
    renderHook(() => useCalendarSync(0));
    const patch = updateData.mock.calls[0][0] as { events: CalendarEvent[] };
    expect(patch.events[0]).toMatchObject({ id: 'tax', actionDate: '2031-05-20' });
  });

  it('does not recreate a deleted linked to-do when the event is stamped', () => {
    setData([{ ...tax, actionDate: '2031-05-20' }], []);
    renderHook(() => useCalendarSync(0));
    expect(updateData).not.toHaveBeenCalled();
  });

  it('retries after a failed write instead of remembering the key', async () => {
    updateData.mockRejectedValueOnce(new Error('disk full'));
    setData([tax]);
    const { rerender } = renderHook(() => useCalendarSync(0));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(updateData).toHaveBeenCalledTimes(1);
    setData([tax], [], {});
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    rerender();
    expect(updateData).toHaveBeenCalledTimes(2);
  });

  it('does nothing without a due needs-action event, or when the to-do already exists', () => {
    setData([{ ...tax, date: '2031-09-01' }, dentist]);
    renderHook(() => useCalendarSync(0));
    expect(updateData).not.toHaveBeenCalled();
    setData([tax], [{ id: 't', name: 'x', eventId: 'tax', dueDate: '2031-05-20', status: 'yet to start' }]);
    renderHook(() => useCalendarSync(0));
    expect(updateData).not.toHaveBeenCalled();
  });

  it('does nothing while data is loading', () => {
    vi.mocked(useAppData).mockReturnValue({ data: null, updateData } as never);
    renderHook(() => useCalendarSync(0));
    expect(updateData).not.toHaveBeenCalled();
  });

  it('checks again when the app becomes visible', () => {
    setData([{ ...tax, date: '2031-05-30' }]);
    renderHook(() => useCalendarSync(0));
    expect(updateData).not.toHaveBeenCalled();
    vi.setSystemTime(new Date(2031, 4, 25, 8, 0, 0));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(updateData).toHaveBeenCalledTimes(1);
  });
});

describe('useCalendarSync: native notifications', () => {
  it('does not schedule on the web', () => {
    setData([dentist]);
    renderHook(() => useCalendarSync(0));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(ReminderService.syncEvents).not.toHaveBeenCalled();
  });

  it('schedules the rolling window with readable text, after a short debounce', () => {
    native.on = true;
    setData([dentist]);
    renderHook(() => useCalendarSync(0));
    expect(ReminderService.syncEvents).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(700); });
    expect(ReminderService.syncEvents).toHaveBeenCalledTimes(1);
    const sent = vi.mocked(ReminderService.syncEvents).mock.calls[0][0];
    expect(sent.map((n) => [n.title, n.body, n.at.getTime()])).toEqual([
      ['Dentist', 'Tomorrow at 10:00 AM', new Date(2031, 4, 15, 10, 0).getTime()],
      ['Dentist', 'Today at 10:00 AM', new Date(2031, 4, 16, 10, 0).getTime()],
    ]);
  });

  it('does not touch notifications while demo mode is on', () => {
    native.on = true;
    setData([dentist], [], { isDemo: true });
    renderHook(() => useCalendarSync(0));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(ReminderService.syncEvents).not.toHaveBeenCalled();
  });

  it('re-syncs when the data locale changes', () => {
    native.on = true;
    setData([dentist], [], { locale: 'en' });
    const { rerender } = renderHook(() => useCalendarSync(0));
    act(() => { vi.advanceTimersByTime(700); });
    expect(ReminderService.syncEvents).toHaveBeenCalledTimes(1);
    setData([dentist], [], { locale: 'fr' });
    rerender();
    act(() => { vi.advanceTimersByTime(700); });
    expect(ReminderService.syncEvents).toHaveBeenCalledTimes(2);
  });

  it('uses a generic title when the privacy preference hides details', () => {
    native.on = true;
    privacy.hide = true;
    setData([dentist]);
    renderHook(() => useCalendarSync(0));
    act(() => { vi.advanceTimersByTime(700); });
    const sent = vi.mocked(ReminderService.syncEvents).mock.calls[0][0];
    expect(sent.every((n) => n.title === 'Calendar reminder')).toBe(true);
    expect(JSON.stringify(sent)).not.toContain('Dentist');
  });

  it('with no events it still syncs, so stale notifications are cancelled', () => {
    native.on = true;
    setData([]);
    renderHook(() => useCalendarSync(5));
    act(() => { vi.advanceTimersByTime(700); });
    expect(ReminderService.syncEvents).toHaveBeenCalledWith([]);
  });
});

describe('reminderBody', () => {
  const t = i18n.t.bind(i18n);
  it('words the day offset and adds the time when there is one', () => {
    expect(reminderBody({ daysBefore: 0 }, t, 'en')).toBe('Today');
    expect(reminderBody({ daysBefore: 1 }, t, 'en')).toBe('Tomorrow');
    expect(reminderBody({ daysBefore: 30 }, t, 'en')).toBe('In 30 days');
    expect(reminderBody({ daysBefore: 7, time: '14:30' }, t, 'en-GB')).toBe('In 7 days at 14:30');
  });
});
