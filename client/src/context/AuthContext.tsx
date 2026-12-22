import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { APP_NAME } from '../brand/brand';
import type { AuthService } from '../services/DataService';
import { createAuthService } from '../services/DataService';
import { BiometricService } from '../services/BiometricService';
import { Preferences } from '@capacitor/preferences';

const BIOMETRIC_ENABLED_KEY = 'biometric_enabled';

/**
 * Display name for the greeting. The web server only reveals names to a logged-in session, so it is not asked
 * before login. The on-device service (it can restore a session itself) is always asked: the data never leaves the phone.
 */
async function loadDisplayName(service: AuthService, authenticated: boolean): Promise<string | null> {
  if (!service.getUserName) return null;
  if (!authenticated && !service.establishSession) return null;
  return service.getUserName();
}

interface UserInfo {
  name: string;
  role: 'admin' | 'user';
}

interface AuthState {
  isAuthenticated: boolean;
  isSetup: boolean;
  loading: boolean;
  currentUser: UserInfo | null;
  storedUserName: string | null;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
}

interface AuthContextType extends AuthState {
  isAdmin: boolean;
  login: (pin: string, userName?: string) => Promise<{ success: boolean; error?: string }>;
  setup: (pin: string, userName?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  verifyPin: (pin: string) => Promise<boolean>;
  changePin: (currentPin: string, newPin: string) => Promise<{ success: boolean; error?: string }>;
  resetPin: (newPin: string) => Promise<{ success: boolean; error?: string }>;
  /** True on the phone app, where PIN recovery relies on the device owner check instead of a server. */
  isLocalAuth: boolean;
  canVerifyDeviceOwner: () => Promise<boolean>;
  verifyDeviceOwnerForReset: (reason: string) => Promise<boolean>;
  eraseAllData: () => Promise<boolean>;
  biometricLogin: () => Promise<{ success: boolean; error?: string }>;
  toggleBiometric: (enabled: boolean) => Promise<void>;
  getBiometricType: () => Promise<string>;
  getRecoveryEmailStatus: () => Promise<{ hasEmail: boolean; maskedEmail?: string }>;
  requestOtp: (email: string) => Promise<{ success: boolean; error?: string }>;
  verifyOtp: (email: string, otp: string) => Promise<{ success: boolean; userName?: string; error?: string }>;
  updateRecoveryEmail: (pin: string, email: string) => Promise<{ success: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    isSetup: false,
    loading: true,
    currentUser: null,
    storedUserName: null,
    biometricAvailable: false,
    biometricEnabled: false,
  });
  const serviceRef = useRef<AuthService | null>(null);
  const initializingRef = useRef(false);

  // Initialize auth service on mount
  useEffect(() => {
    const init = async () => {
      if (initializingRef.current) return;
      initializingRef.current = true;

      try {
        const service = await createAuthService();
        serviceRef.current = service;
        await service.initialize();

        const [isSetup, isAuthenticated, currentUser] = await Promise.all([
          service.isSetup(),
          service.isAuthenticated(),
          service.getCurrentUser(),
        ]);

        // Fetch stored user name for login screen (no auth required)
        const storedUserName = await loadDisplayName(service, isAuthenticated);

        // Check biometric availability
        const biometricAvailable = await BiometricService.isAvailable();

        // Load persisted biometric preference
        let biometricEnabled = false;
        if (biometricAvailable) {
          const { value } = await Preferences.get({ key: BIOMETRIC_ENABLED_KEY });
          biometricEnabled = value === 'true';
        }

        setState({
          isSetup,
          isAuthenticated,
          loading: false,
          currentUser,
          storedUserName,
          biometricAvailable,
          biometricEnabled,
        });
      } catch (err) {
        console.error('Failed to initialize auth service:', err);
        setState(prev => ({ ...prev, isSetup: true, loading: false }));
      }
    };

    init();
  }, []);

  const checkAuth = useCallback(async () => {
    if (!serviceRef.current) return;

    try {
      const [isSetup, isAuthenticated, currentUser] = await Promise.all([
        serviceRef.current.isSetup(),
        serviceRef.current.isAuthenticated(),
        serviceRef.current.getCurrentUser(),
      ]);

      const storedUserName = await loadDisplayName(serviceRef.current, isAuthenticated);

      setState(prev => ({
        ...prev,
        isSetup,
        isAuthenticated,
        loading: false,
        currentUser,
        storedUserName,
      }));
    } catch {
      setState(prev => ({ ...prev, isSetup: true, loading: false }));
    }
  }, []);

  const login = useCallback(async (pin: string, userName?: string) => {
    if (!serviceRef.current) {
      return { success: false, error: 'Auth service not initialized.' };
    }

    const result = await serviceRef.current.login(pin, userName);

    if (result.success) {
      const user = await serviceRef.current.getCurrentUser();
      const storedUserName = serviceRef.current.getUserName ? await serviceRef.current.getUserName() : null;
      setState(prev => ({ ...prev, isAuthenticated: true, currentUser: user, storedUserName: storedUserName ?? prev.storedUserName }));
    }
    return result;
  }, []);

  const setup = useCallback(async (pin: string, userName?: string) => {
    if (!serviceRef.current) {
      return { success: false, error: 'Auth service not initialized.' };
    }

    const result = await serviceRef.current.setup(pin, userName);
    if (result.success) {
      const user = await serviceRef.current.getCurrentUser();
      const storedUserName = userName || null;
      setState(prev => ({ ...prev, isAuthenticated: true, isSetup: true, currentUser: user, storedUserName }));
    }
    return result;
  }, []);

  const logout = useCallback(async () => {
    if (serviceRef.current) {
      await serviceRef.current.logout();
    }
    // The web login screen must not show a name once the session is closed (the phone keeps it, it is local).
    const keepName = !!serviceRef.current?.establishSession;
    setState(prev => ({ ...prev, isAuthenticated: false, currentUser: null, storedUserName: keepName ? prev.storedUserName : null }));
  }, []);

  const verifyPin = useCallback(async (pin: string) => {
    if (!serviceRef.current) return false;
    return serviceRef.current.verifyPin(pin);
  }, []);

  const changePin = useCallback(async (currentPin: string, newPin: string) => {
    if (!serviceRef.current?.changePin) return { success: false, error: 'Not supported.' };
    return serviceRef.current.changePin(currentPin, newPin);
  }, []);

  const resetPin = useCallback(async (newPin: string) => {
    if (!serviceRef.current?.resetPin) return { success: false, error: 'Not supported.' };
    const result = await serviceRef.current.resetPin(newPin);
    if (result.success) {
      const user = await serviceRef.current.getCurrentUser();
      setState(prev => ({ ...prev, isAuthenticated: true, currentUser: user }));
    }
    return result;
  }, []);

  const isLocalAuth = !!serviceRef.current?.verifyDeviceOwnerForReset;

  const canVerifyDeviceOwner = useCallback(async () => {
    if (!serviceRef.current?.canVerifyDeviceOwner) return false;
    return serviceRef.current.canVerifyDeviceOwner();
  }, []);

  const verifyDeviceOwnerForReset = useCallback(async (reason: string) => {
    if (!serviceRef.current?.verifyDeviceOwnerForReset) return false;
    return serviceRef.current.verifyDeviceOwnerForReset(reason);
  }, []);

  const eraseAllData = useCallback(async () => {
    if (!serviceRef.current?.eraseAllData) return false;
    await serviceRef.current.eraseAllData();
    setState(prev => ({ ...prev, isAuthenticated: false, currentUser: null, storedUserName: null }));
    return true;
  }, []);

  const biometricLogin = useCallback(async () => {
    if (!serviceRef.current) {
      return { success: false, error: 'Auth service not initialized.' };
    }

    if (!state.biometricAvailable) {
      return { success: false, error: 'Biometric authentication not available on this device.' };
    }

    if (!state.biometricEnabled) {
      return { success: false, error: 'Biometric authentication is not enabled. Enable it in Settings.' };
    }

    try {
      // Authenticate using biometric
      const biometricType = await BiometricService.getBiometricName();
      const authenticated = await BiometricService.authenticate(
        `Use ${biometricType} to access ${APP_NAME}`
      );

      if (!authenticated) {
        return { success: false, error: 'Biometric authentication failed.' };
      }

      // If biometric succeeds, get stored credentials
      const credentials = await BiometricService.getCredentials();
      if (!credentials?.username) {
        return { success: false, error: 'No stored credentials found. Please login with PIN first.' };
      }

      // The OS check passed: restore the session (on the phone this sets the current user, otherwise the
      // data would load for the "default" user and look empty, with no name).
      if (serviceRef.current.establishSession) {
        const established = await serviceRef.current.establishSession(credentials.username);
        if (!established) return { success: false, error: 'No user found. Please login with PIN first.' };
      }
      const user = await serviceRef.current.getCurrentUser();
      const storedUserName = serviceRef.current.getUserName ? await serviceRef.current.getUserName() : null;
      setState(prev => ({ ...prev, isAuthenticated: true, currentUser: user, storedUserName: storedUserName ?? prev.storedUserName }));
      
      return { success: true };
    } catch (error) {
      console.error('Biometric login error:', error);
      return { success: false, error: 'Biometric authentication failed. Please use PIN.' };
    }
  }, [state.biometricAvailable, state.biometricEnabled]);

  const toggleBiometric = useCallback(async (enabled: boolean) => {
    if (!state.biometricAvailable) {
      console.warn('Cannot toggle biometric - not available on this device');
      return;
    }

    try {
      if (enabled) {
        // When enabling, authenticate first and store credentials
        const biometricType = await BiometricService.getBiometricName();
        const authenticated = await BiometricService.authenticate(
          `Enable ${biometricType} for ${APP_NAME}`
        );

        if (!authenticated) {
          throw new Error('Biometric authentication required to enable');
        }

        // Store a token for future authentication
        const userName = state.storedUserName || state.currentUser?.name || 'user';
        await BiometricService.setCredentials(userName, 'biometric-token');
      } else {
        // When disabling, just clear the stored credentials
        await BiometricService.deleteCredentials();
      }

      await Preferences.set({ key: BIOMETRIC_ENABLED_KEY, value: String(enabled) });
      setState(prev => ({ ...prev, biometricEnabled: enabled }));
    } catch (error) {
      console.error('Failed to toggle biometric:', error);
      throw error;
    }
  }, [state.biometricAvailable, state.storedUserName, state.currentUser]);

  const getBiometricType = useCallback(async () => {
    return BiometricService.getBiometricName();
  }, []);

  const getRecoveryEmailStatus = useCallback(async () => {
    if (!serviceRef.current?.getRecoveryEmailStatus) return { hasEmail: false };
    return serviceRef.current.getRecoveryEmailStatus();
  }, []);

  const requestOtp = useCallback(async (email: string) => {
    if (!serviceRef.current?.requestOtp) return { success: false, error: 'Not supported.' };
    return serviceRef.current.requestOtp(email);
  }, []);

  const verifyOtp = useCallback(async (email: string, otp: string) => {
    if (!serviceRef.current?.verifyOtp) return { success: false, error: 'Not supported.' };
    return serviceRef.current.verifyOtp(email, otp);
  }, []);

  const updateRecoveryEmail = useCallback(async (pin: string, email: string) => {
    if (!serviceRef.current?.updateRecoveryEmail) return { success: false, error: 'Not supported.' };
    return serviceRef.current.updateRecoveryEmail(pin, email);
  }, []);

  const isAdmin = state.currentUser?.role === 'admin';

  return (
    <AuthContext.Provider value={{ 
      ...state, 
      isAdmin, 
      login, 
      setup, 
      logout, 
      checkAuth, 
      verifyPin, 
      changePin,
      resetPin,
      isLocalAuth,
      canVerifyDeviceOwner,
      verifyDeviceOwnerForReset,
      eraseAllData,
      biometricLogin,
      toggleBiometric,
      getBiometricType,
      getRecoveryEmailStatus,
      requestOtp,
      verifyOtp,
      updateRecoveryEmail,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
