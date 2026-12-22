import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import ForgotPinScreen from './ForgotPinScreen';

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

const requestOtp = vi.fn();
const verifyOtp = vi.fn();
const resetPin = vi.fn();
const canVerifyDeviceOwner = vi.fn();
const verifyDeviceOwnerForReset = vi.fn();
const eraseAllData = vi.fn();
let isLocalAuth = true;
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    requestOtp, verifyOtp, resetPin, isLocalAuth, canVerifyDeviceOwner, verifyDeviceOwnerForReset, eraseAllData,
    biometricAvailable: false, biometricEnabled: false, biometricLogin: vi.fn(), getBiometricType: vi.fn().mockResolvedValue('Biometric'),
  }),
}));

const onSuccess = vi.fn();
const onCancel = vi.fn();
const setup = () => render(<MemoryRouter><App><ForgotPinScreen onSuccess={onSuccess} onCancel={onCancel} /></App></MemoryRouter>);
const activeStep = () => [1, 2, 3].filter((n) => screen.getByTestId(`forgot-step-${n}`).getAttribute('data-active') === 'true');

beforeEach(() => { vi.clearAllMocks(); isLocalAuth = true; canVerifyDeviceOwner.mockResolvedValue(true); verifyDeviceOwnerForReset.mockResolvedValue(true); eraseAllData.mockResolvedValue(true); requestOtp.mockResolvedValue({ success: true }); verifyOtp.mockResolvedValue({ success: true, userName: 'Asha' }); resetPin.mockResolvedValue({ success: true }); });

describe('ForgotPinScreen', () => {
  it('starts on step 1 with step dots and validates the email', async () => {
    setup();
    expect(activeStep()).toEqual([1]);
    expect(screen.getByTestId('forgot-steps')).toHaveAccessibleName('Step 1 of 3');
    fireEvent.change(screen.getByTestId('forgot-email'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(requestOtp).not.toHaveBeenCalled();
  });

  it('moves to the code step, then to the new PIN step', async () => {
    setup();
    fireEvent.change(screen.getByTestId('forgot-email'), { target: { value: 'Me@Example.com' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    await waitFor(() => expect(requestOtp).toHaveBeenCalledWith('me@example.com'));
    expect(await screen.findByText(/Sent to Me@Example\.com/)).toBeInTheDocument();
    expect(activeStep()).toEqual([2]);

    fireEvent.change(screen.getByTestId('forgot-otp'), { target: { value: '12ab34' } });
    expect(screen.getByTestId('auth-continue')).toBeDisabled(); // non-digits are stripped, so fewer than 6 remain
    fireEvent.change(screen.getByTestId('forgot-otp'), { target: { value: '123456' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    await waitFor(() => expect(verifyOtp).toHaveBeenCalledWith('me@example.com', '123456'));
    expect(await screen.findByText('Welcome back, Asha!')).toBeInTheDocument();
  });

  it('shows server errors for a failed send and a bad code', async () => {
    requestOtp.mockResolvedValueOnce({ success: false, error: 'Rate limited' });
    setup();
    fireEvent.change(screen.getByTestId('forgot-email'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    expect(await screen.findByText('Rate limited')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('auth-continue'));
    await screen.findByTestId('forgot-otp');
    verifyOtp.mockResolvedValueOnce({ success: false });
    fireEvent.change(screen.getByTestId('forgot-otp'), { target: { value: '123456' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    expect(await screen.findByText('Invalid or expired code.')).toBeInTheDocument();
  });

  it('change email returns to step 1; back to login calls onCancel', async () => {
    setup();
    fireEvent.click(screen.getByTestId('forgot-back'));
    expect(onCancel).toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('forgot-email'), { target: { value: 'me@example.com' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    await screen.findByTestId('forgot-otp');
    fireEvent.click(screen.getByTestId('forgot-back'));
    expect(await screen.findByTestId('forgot-email')).toBeInTheDocument();
  });

  it('web: there is no "no recovery email" shortcut, only a hint about the server', () => {
    isLocalAuth = false;
    setup();
    expect(screen.queryByTestId('forgot-local')).toBeNull();
    expect(screen.getByTestId('forgot-web-hint')).toBeInTheDocument();
  });

  // Behaviour changed on purpose (C2): the phone no longer lets anyone pick a new PIN without proof of ownership.
  it('phone: no recovery email needs the device owner check before a new PIN can be chosen', async () => {
    setup();
    fireEvent.click(screen.getByTestId('forgot-local'));
    fireEvent.click(await screen.findByTestId('forgot-device-verify'));
    await waitFor(() => expect(verifyDeviceOwnerForReset).toHaveBeenCalled());
    expect(await screen.findByText('Reset PIN')).toBeInTheDocument();
    for (const d of ['1', '2', '3', '4']) fireEvent.click(screen.getByTestId(`pin-key-${d}`));
    fireEvent.click(screen.getByTestId('pin-key-ok'));
    for (const d of ['1', '2', '3', '4']) fireEvent.click(await screen.findByTestId(`pin-key-${d}`));
    await waitFor(() => expect(resetPin).toHaveBeenCalledWith('1234'));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });

  it('phone: a failed device check shows an error and never reaches the new PIN screen', async () => {
    verifyDeviceOwnerForReset.mockResolvedValue(false);
    setup();
    fireEvent.click(screen.getByTestId('forgot-local'));
    fireEvent.click(await screen.findByTestId('forgot-device-verify'));
    expect(await screen.findByText('Verification failed. Your PIN was not changed.')).toBeInTheDocument();
    expect(screen.queryByText('Reset PIN')).toBeNull();
    expect(resetPin).not.toHaveBeenCalled();
  });

  it('phone without passcode or biometrics: only erase is offered, after a warning and confirmation', async () => {
    canVerifyDeviceOwner.mockResolvedValue(false);
    setup();
    fireEvent.click(screen.getByTestId('forgot-local'));
    expect(await screen.findByText(/cannot be verified/)).toBeInTheDocument();
    expect(screen.queryByTestId('forgot-device-verify')).toBeNull();
    fireEvent.click(screen.getByTestId('forgot-erase'));
    expect(await screen.findByText(/permanently deletes everything/)).toBeInTheDocument();
    expect(eraseAllData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, erase everything' }));
    await waitFor(() => expect(eraseAllData).toHaveBeenCalled());
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });

  it('phone: back from the recovery choice returns to login', async () => {
    setup();
    fireEvent.click(screen.getByTestId('forgot-local'));
    fireEvent.click(await screen.findByTestId('forgot-back'));
    expect(onCancel).toHaveBeenCalled();
  });
});
