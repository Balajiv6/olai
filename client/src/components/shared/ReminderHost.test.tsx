import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '../../i18n';

const tapHandlers: ((x: { kind: string }) => void)[] = [];
const isNative = vi.fn(() => false);

vi.mock('../../services/ReminderService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/ReminderService')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      isNative: () => isNative(),
      onTap: (cb: (x: { kind: string }) => void) => { tapHandlers.push(cb); return () => { tapHandlers.splice(tapHandlers.indexOf(cb), 1); }; },
    },
  };
});
vi.mock('../../hooks/useReminderSync', () => ({
  useReminderPlan: vi.fn(() => ({ items: [{ id: 1 }], thinned: [], capped: 0, master: true })),
  useReminderSync: vi.fn(),
}));
vi.mock('../../hooks/useCalendarSync', () => ({ useCalendarSync: vi.fn() }));
vi.mock('../../hooks/useReminderEngine', () => ({ useReminderEngine: vi.fn() }));
vi.mock('./ReminderBanner', () => ({ default: () => <div data-testid="banner-stub" /> }));

import { useReminderEngine } from '../../hooks/useReminderEngine';
import { useCalendarSync } from '../../hooks/useCalendarSync';
import { useReminderPlan, useReminderSync } from '../../hooks/useReminderSync';
import ReminderHost from './ReminderHost';

function Loc() { const l = useLocation(); return <output data-testid="loc">{l.pathname}{l.search}</output>; }
const renderHost = () => render(<MemoryRouter initialEntries={['/dashboard']}><ReminderHost /><Loc /></MemoryRouter>);

beforeEach(() => { vi.clearAllMocks(); tapHandlers.length = 0; isNative.mockReturnValue(false); });

describe('ReminderHost', () => {
  it('on the web it runs the timer engine (when reminders are on) and not the native sync', () => {
    renderHost();
    expect(screen.getByTestId('banner-stub')).toBeInTheDocument();
    expect(useReminderSync).toHaveBeenCalledWith([{ id: 1 }], false);
    expect(useReminderEngine).toHaveBeenCalledWith([{ id: 1 }], true);
    expect(useCalendarSync).toHaveBeenCalledWith(0);
  });

  it('on a native app it syncs the schedule and leaves the engine off', () => {
    isNative.mockReturnValue(true);
    renderHost();
    expect(useReminderSync).toHaveBeenCalledWith([{ id: 1 }], true);
    expect(useReminderEngine).toHaveBeenCalledWith([{ id: 1 }], false);
    expect(useCalendarSync).toHaveBeenCalledWith(1); // the fitness reminders already use one pending slot
  });

  it('keeps the engine off when the master switch is off', () => {
    vi.mocked(useReminderPlan).mockReturnValueOnce({ items: [], thinned: [], capped: 0, master: false });
    renderHost();
    expect(useReminderEngine).toHaveBeenCalledWith([], false);
  });

  it('a tapped water reminder opens the Water sheet, any other opens Fitness', async () => {
    renderHost();
    expect(tapHandlers).toHaveLength(1);
    act(() => tapHandlers[0]({ kind: 'water' }));
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/fitness?sheet=water'));
    act(() => tapHandlers[0]({ kind: 'stand' }));
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/fitness'));
    act(() => tapHandlers[0]({ kind: 'calendar' }));
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/planner?tab=calendar'));
  });
});
