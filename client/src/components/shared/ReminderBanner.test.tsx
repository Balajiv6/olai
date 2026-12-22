import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import '../../i18n';

vi.mock('../../hooks/useFitnessLog', () => ({
  useFitnessLog: vi.fn(),
  useFitnessPrefs: vi.fn(),
}));

import { useFitnessLog, useFitnessPrefs } from '../../hooks/useFitnessLog';
import { emitReminder } from '../../services/ReminderService';
import ReminderBanner from './ReminderBanner';

const setDay = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useFitnessLog).mockReturnValue({ log: {}, setDay } as never);
  vi.mocked(useFitnessPrefs).mockReturnValue({ prefs: { glassMl: 300 }, setPrefs: vi.fn() } as never);
});

describe('ReminderBanner', () => {
  it('renders nothing until a reminder arrives, then shows it as a polite status', () => {
    render(<ReminderBanner />);
    expect(screen.queryByTestId('reminder-banner')).toBeNull();
    act(() => emitReminder({ kind: 'stand', title: 'Time to stand', body: 'Walk for two minutes', key: 'k1' }));
    const banner = screen.getByTestId('reminder-banner');
    expect(banner).toHaveAttribute('role', 'status');
    expect(banner).toHaveTextContent('Time to stand');
    expect(banner).toHaveTextContent('Walk for two minutes');
  });

  it('Later dismisses without logging anything', () => {
    render(<ReminderBanner />);
    act(() => emitReminder({ kind: 'water', title: 'Water', body: 'Drink', key: 'k' }));
    fireEvent.click(screen.getByTestId('reminder-later'));
    expect(screen.queryByTestId('reminder-banner')).toBeNull();
    expect(setDay).not.toHaveBeenCalled();
  });

  it('Done on a water reminder adds one glass of the configured size to today', () => {
    render(<ReminderBanner />);
    act(() => emitReminder({ kind: 'water', title: 'Water', body: 'Drink', key: 'k' }));
    fireEvent.click(screen.getByTestId('reminder-done'));
    expect(setDay).toHaveBeenCalledTimes(1);
    const [key, patch] = setDay.mock.calls[0];
    expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(patch({ waterMl: 500 })).toEqual({ waterMl: 800 });
    expect(patch({})).toEqual({ waterMl: 300 });
    expect(screen.queryByTestId('reminder-banner')).toBeNull();
  });

  it('Done on other reminders only dismisses', () => {
    render(<ReminderBanner />);
    act(() => emitReminder({ kind: 'walk', title: 'Walk', body: 'Steps', key: 'k' }));
    fireEvent.click(screen.getByTestId('reminder-done'));
    expect(setDay).not.toHaveBeenCalled();
    expect(screen.queryByTestId('reminder-banner')).toBeNull();
  });

  it('a missed-reminders summary has a Close button and no Done', () => {
    render(<ReminderBanner />);
    act(() => emitReminder({ missed: 3 }));
    expect(screen.getByTestId('reminder-banner')).toHaveTextContent('3 reminders missed');
    expect(screen.queryByTestId('reminder-done')).toBeNull();
    fireEvent.click(screen.getByTestId('reminder-later'));
    expect(screen.queryByTestId('reminder-banner')).toBeNull();
  });

  it('stops listening when unmounted', () => {
    const { unmount } = render(<ReminderBanner />);
    unmount();
    expect(() => act(() => emitReminder({ kind: 'stand', title: 't', body: 'b', key: 'k' }))).not.toThrow();
  });
});
