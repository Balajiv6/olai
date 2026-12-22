import { describe, it, expect, vi, beforeEach } from 'vitest';

const native = vi.hoisted(() => ({
  setCredentials: vi.fn(),
  getCredentials: vi.fn(),
  deleteCredentials: vi.fn(),
}));
vi.mock('capacitor-native-biometric', () => ({ NativeBiometric: native, BiometryType: {} }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));

import BiometricService from './BiometricService';

describe('BiometricService keychain service name', () => {
  beforeEach(() => {
    native.setCredentials.mockReset().mockResolvedValue(undefined);
    native.getCredentials.mockReset();
    native.deleteCredentials.mockReset().mockResolvedValue(undefined);
  });

  it('stores under the olai service', async () => {
    await BiometricService.setCredentials('Asha', 'tok');
    expect(native.setCredentials).toHaveBeenCalledWith({ username: 'Asha', password: 'tok', server: 'olai.app' });
  });

  it('migrates credentials from the legacy service on first read', async () => {
    native.getCredentials.mockImplementation(async ({ server }: { server: string }) => {
      if (server === 'pocketpilot.app') return { username: 'Asha', password: 'tok' };
      throw new Error('missing');
    });
    const result = await BiometricService.getCredentials();
    expect(result).toEqual({ username: 'Asha', password: 'tok' });
    expect(native.setCredentials).toHaveBeenCalledWith({ username: 'Asha', password: 'tok', server: 'olai.app' });
    expect(native.deleteCredentials).toHaveBeenCalledWith({ server: 'pocketpilot.app' });
  });

  it('returns null when neither service has credentials', async () => {
    native.getCredentials.mockRejectedValue(new Error('missing'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await BiometricService.getCredentials()).toBeNull();
  });

  it('delete clears both services', async () => {
    expect(await BiometricService.deleteCredentials()).toBe(true);
    expect(native.deleteCredentials).toHaveBeenCalledWith({ server: 'olai.app' });
    expect(native.deleteCredentials).toHaveBeenCalledWith({ server: 'pocketpilot.app' });
  });
});
