import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import '../i18n';

let native = false;
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native, getPlatform: () => (native ? 'ios' : 'web') } }));
const verifyPin = vi.fn();
let biometricEnabled = false;
vi.mock('./AuthContext', () => ({ useAuth: () => ({ verifyPin, biometricEnabled }) }));
const authenticateDeviceOwner = vi.fn();
vi.mock('../services/BiometricService', () => ({ BiometricService: { authenticateDeviceOwner: (...a: unknown[]) => authenticateDeviceOwner(...a) } }));

import { PrivacyProvider, usePrivacy, useMask } from './PrivacyContext';
import Amount from '../components/ui/Amount';
import { PRIVACY_STORAGE_KEY } from '../utils/privacy';

function Probe() {
  const { masked, toggleReveal, setPrefs, prefs } = usePrivacy();
  const { mask } = useMask();
  return (
    <div>
      <span data-testid="state">{masked ? 'masked' : 'visible'}</span>
      <span data-testid="masked-text">{mask('€1,200')}</span>
      <span data-testid="amount"><Amount>€1,200</Amount></span>
      <span data-testid="prefs">{prefs.hideAmounts ? 'hide' : 'show'}|{prefs.revealSeconds}|{String(prefs.demo)}</span>
      <button onClick={() => { void toggleReveal(); }}>eye</button>
      <button onClick={() => { void setPrefs({ hideAmounts: false }); }}>off</button>
      <button onClick={() => { void setPrefs({ revealSeconds: 30 }); }}>thirty</button>
      <button onClick={() => { void setPrefs({ demo: false }); }}>demoOff</button>
    </div>
  );
}
const setup = () => render(<PrivacyProvider><Probe /></PrivacyProvider>);

beforeEach(() => { localStorage.clear(); native = false; biometricEnabled = false; verifyPin.mockReset(); authenticateDeviceOwner.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

describe('PrivacyProvider', () => {
  it('masks every amount by default through useMask and <Amount>', () => {
    setup();
    expect(screen.getByTestId('state')).toHaveTextContent('masked');
    expect(screen.getByTestId('masked-text')).toHaveTextContent('••••');
    expect(screen.getByTestId('amount')).toHaveTextContent('••••');
    expect(screen.getByTestId('amount').textContent).not.toContain('1,200');
  });

  it('reveals directly on web and hides again on the next tap', async () => {
    setup();
    fireEvent.click(screen.getByText('eye'));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('visible'));
    expect(screen.getByTestId('amount')).toHaveTextContent('€1,200');
    fireEvent.click(screen.getByText('eye'));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('masked'));
  });

  it('hides again by itself after the default 60 seconds', async () => {
    vi.useFakeTimers();
    setup();
    fireEvent.click(screen.getByText('eye'));
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('state')).toHaveTextContent('visible');
    act(() => { vi.advanceTimersByTime(59_000); });
    expect(screen.getByTestId('state')).toHaveTextContent('visible');
    act(() => { vi.advanceTimersByTime(1_500); });
    expect(screen.getByTestId('state')).toHaveTextContent('masked');
  });

  it('uses the chosen duration and stores it', async () => {
    vi.useFakeTimers();
    setup();
    fireEvent.click(screen.getByText('thirty'));
    await act(async () => { await Promise.resolve(); });
    expect(JSON.parse(localStorage.getItem(PRIVACY_STORAGE_KEY)!).revealSeconds).toBe(30);
    fireEvent.click(screen.getByText('eye'));
    await act(async () => { await Promise.resolve(); });
    act(() => { vi.advanceTimersByTime(30_500); });
    expect(screen.getByTestId('state')).toHaveTextContent('masked');
  });

  it('hides when the app goes to the background', async () => {
    setup();
    fireEvent.click(screen.getByText('eye'));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('visible'));
    // Let the passive effect that registers the visibility listener flush before dispatching.
    await act(async () => { await Promise.resolve(); });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('masked'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('turning hide-amounts off is stored and unmasks permanently', async () => {
    setup();
    fireEvent.click(screen.getByText('off'));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('visible'));
    expect(screen.getByTestId('prefs')).toHaveTextContent('show|60|false');
    expect(JSON.parse(localStorage.getItem(PRIVACY_STORAGE_KEY)!).hideAmounts).toBe(false);
  });

  describe('on the phone', () => {
    beforeEach(() => { native = true; });

    it('Face ID success reveals without asking for the PIN', async () => {
      biometricEnabled = true;
      authenticateDeviceOwner.mockResolvedValue(true);
      setup();
      fireEvent.click(screen.getByText('eye'));
      await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('visible'));
      expect(screen.queryByTestId('privacy-pin-modal')).toBeNull();
    });

    it('without Face ID it asks for the PIN; a wrong PIN keeps amounts hidden, the right one reveals', async () => {
      setup();
      fireEvent.click(screen.getByText('eye'));
      fireEvent.change(await screen.findByTestId('privacy-pin-input'), { target: { value: '0000' } });
      verifyPin.mockResolvedValueOnce(false);
      fireEvent.click(screen.getByTestId('privacy-pin-submit'));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.getByTestId('state')).toHaveTextContent('masked');
      fireEvent.change(screen.getByTestId('privacy-pin-input'), { target: { value: '1234' } });
      verifyPin.mockResolvedValueOnce(true);
      fireEvent.click(screen.getByTestId('privacy-pin-submit'));
      await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('visible'));
    });

    it('a failed Face ID falls back to the PIN, and cancelling keeps amounts hidden', async () => {
      biometricEnabled = true;
      authenticateDeviceOwner.mockResolvedValue(false);
      setup();
      fireEvent.click(screen.getByText('eye'));
      await screen.findByTestId('privacy-pin-input');
      fireEvent.keyDown(screen.getByTestId('privacy-pin-modal'), { key: 'Escape' });
      await waitFor(() => expect(screen.queryByTestId('privacy-pin-input')).toBeNull());
      expect(screen.getByTestId('state')).toHaveTextContent('masked');
    });

    it('leaving demo mode needs the re-check; a wrong PIN keeps demo on, the right one turns it off', async () => {
      localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify({ hideAmounts: true, revealSeconds: 60, demo: true }));
      setup();
      expect(screen.getByTestId('prefs')).toHaveTextContent('true');
      fireEvent.click(screen.getByText('demoOff'));
      fireEvent.change(await screen.findByTestId('privacy-pin-input'), { target: { value: '0000' } });
      verifyPin.mockResolvedValueOnce(false);
      fireEvent.click(screen.getByTestId('privacy-pin-submit'));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.getByTestId('prefs')).toHaveTextContent('true');
      fireEvent.change(screen.getByTestId('privacy-pin-input'), { target: { value: '1234' } });
      verifyPin.mockResolvedValueOnce(true);
      fireEvent.click(screen.getByTestId('privacy-pin-submit'));
      await waitFor(() => expect(screen.getByTestId('prefs')).toHaveTextContent('false'));
    });

    it('turning hide-amounts off needs the same re-check', async () => {
      setup();
      fireEvent.click(screen.getByText('off'));
      await screen.findByTestId('privacy-pin-input');
      expect(screen.getByTestId('prefs')).toHaveTextContent('hide');
    });
  });
});

describe('without a provider', () => {
  it('shows amounts unmasked so isolated components and tests render real values', () => {
    render(<Probe />);
    expect(screen.getByTestId('state')).toHaveTextContent('visible');
    expect(screen.getByTestId('amount')).toHaveTextContent('€1,200');
  });
});
