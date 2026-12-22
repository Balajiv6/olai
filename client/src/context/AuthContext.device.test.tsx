import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { Preferences } from '@capacitor/preferences';
import { AuthProvider, useAuth } from './AuthContext';
import type { AuthService } from '../services/DataService';

vi.mock('../services/DataService', () => ({ createAuthService: vi.fn() }));
vi.mock('../services/BiometricService', () => ({
  BiometricService: {
    isAvailable: vi.fn().mockResolvedValue(true),
    getBiometricName: vi.fn().mockResolvedValue('Face ID'),
    authenticate: vi.fn().mockResolvedValue(true),
    getCredentials: vi.fn().mockResolvedValue({ username: 'Asha Rao', password: 'biometric-token' }),
  },
}));
const { createAuthService } = await import('../services/DataService');

let auth: ReturnType<typeof useAuth>;
function Probe() { auth = useAuth(); return null; }

let svc: Partial<AuthService>;
beforeEach(async () => {
  vi.clearAllMocks();
  await Preferences.set({ key: 'biometric_enabled', value: 'true' });
  svc = {
    initialize: vi.fn().mockResolvedValue(undefined),
    isSetup: vi.fn().mockResolvedValue(true),
    isAuthenticated: vi.fn().mockResolvedValue(false),
    getCurrentUser: vi.fn().mockResolvedValue({ name: 'asha', role: 'admin' }),
    getUserName: vi.fn().mockResolvedValue('Asha Rao'),
    login: vi.fn().mockResolvedValue({ success: true }),
    establishSession: vi.fn().mockResolvedValue('asha'),
    canVerifyDeviceOwner: vi.fn().mockResolvedValue(true),
    verifyDeviceOwnerForReset: vi.fn().mockResolvedValue(true),
    eraseAllData: vi.fn().mockResolvedValue(undefined),
  };
  vi.mocked(createAuthService).mockResolvedValue(svc as AuthService);
});

async function mount() {
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(auth.loading).toBe(false));
}

describe('AuthContext on the phone', () => {
  it('Face ID login restores the session for the stored user and loads the name', async () => {
    await mount();
    let result: { success: boolean } | undefined;
    await act(async () => { result = await auth.biometricLogin(); });
    expect(result?.success).toBe(true);
    expect(svc.establishSession).toHaveBeenCalledWith('Asha Rao');
    expect(auth.isAuthenticated).toBe(true);
    expect(auth.currentUser?.name).toBe('asha');
    expect(auth.storedUserName).toBe('Asha Rao');
  });

  it('Face ID login fails cleanly when no user can be restored', async () => {
    (svc.establishSession as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await mount();
    let result: { success: boolean } | undefined;
    await act(async () => { result = await auth.biometricLogin(); });
    expect(result?.success).toBe(false);
    expect(auth.isAuthenticated).toBe(false);
  });

  it('PIN login refreshes the stored name after the session exists', async () => {
    (svc.getUserName as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null).mockResolvedValue('Asha Rao');
    await mount();
    expect(auth.storedUserName).toBeNull();
    await act(async () => { await auth.login('1234'); });
    expect(auth.storedUserName).toBe('Asha Rao');
  });

  it('exposes the device-owner check and erase, and signs out after erase', async () => {
    await mount();
    expect(auth.isLocalAuth).toBe(true);
    expect(await auth.canVerifyDeviceOwner()).toBe(true);
    expect(await auth.verifyDeviceOwnerForReset('why')).toBe(true);
    expect(svc.verifyDeviceOwnerForReset).toHaveBeenCalledWith('why');
    await act(async () => { expect(await auth.eraseAllData()).toBe(true); });
    expect(svc.eraseAllData).toHaveBeenCalled();
    expect(auth.isAuthenticated).toBe(false);
  });

  it('without device support (web) none of the device actions succeed', async () => {
    delete svc.canVerifyDeviceOwner;
    delete svc.verifyDeviceOwnerForReset;
    delete svc.eraseAllData;
    await mount();
    expect(auth.isLocalAuth).toBe(false);
    expect(await auth.canVerifyDeviceOwner()).toBe(false);
    expect(await auth.verifyDeviceOwnerForReset('why')).toBe(false);
    expect(await auth.eraseAllData()).toBe(false);
  });
});
