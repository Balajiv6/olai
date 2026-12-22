import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import AppLockGuard from './AppLockGuard';
import { setAutoLockMinutes } from '../../utils/autoLock';

const logout = vi.fn();
let isAuthenticated = true;
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated, logout }) }));

let native = false;
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native } }));

const setVisibility = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2030, 0, 1, 12, 0, 0));
  localStorage.clear();
  isAuthenticated = true;
  native = false;
});
afterEach(() => { vi.useRealTimers(); setVisibility('visible'); });

describe('AppLockGuard', () => {
  it('shows the privacy shield while hidden and removes it when visible again', () => {
    render(<AppLockGuard />);
    expect(screen.queryByTestId('privacy-shield')).toBeNull();
    setVisibility('hidden');
    expect(screen.getByTestId('privacy-shield')).toBeInTheDocument();
    setVisibility('visible');
    expect(screen.queryByTestId('privacy-shield')).toBeNull();
  });

  it('keeps the session when the app was away for less than the default minute', () => {
    render(<AppLockGuard />);
    setVisibility('hidden');
    vi.advanceTimersByTime(30_000);
    setVisibility('visible');
    expect(logout).not.toHaveBeenCalled();
  });

  it('locks after the default 1 minute in the background', () => {
    render(<AppLockGuard />);
    setVisibility('hidden');
    vi.advanceTimersByTime(61_000);
    setVisibility('visible');
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('honours the configured delay and locks immediately when set to 0', () => {
    setAutoLockMinutes(5);
    const { unmount } = render(<AppLockGuard />);
    setVisibility('hidden');
    vi.advanceTimersByTime(4 * 60_000);
    setVisibility('visible');
    expect(logout).not.toHaveBeenCalled();
    unmount();

    setAutoLockMinutes(0);
    render(<AppLockGuard />);
    setVisibility('hidden');
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('does nothing to a session that is not signed in', () => {
    isAuthenticated = false;
    setAutoLockMinutes(0);
    render(<AppLockGuard />);
    setVisibility('hidden');
    vi.advanceTimersByTime(10 * 60_000);
    setVisibility('visible');
    expect(logout).not.toHaveBeenCalled();
  });

  it('on the phone, window blur covers the screen without starting the lock clock', () => {
    native = true;
    setAutoLockMinutes(0);
    render(<AppLockGuard />);
    act(() => { window.dispatchEvent(new Event('blur')); });
    expect(screen.getByTestId('privacy-shield')).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(screen.queryByTestId('privacy-shield')).toBeNull();
  });
});
