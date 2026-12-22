import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import type { AuthService } from '../services/DataService';

// Mock the createAuthService function
vi.mock('../services/DataService', () => ({
  createAuthService: vi.fn(),
}));

const { createAuthService } = await import('../services/DataService');

describe('AuthContext', () => {
  let mockAuthService: Partial<AuthService>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthService = {
      initialize: vi.fn().mockResolvedValue(undefined),
      isSetup: vi.fn().mockResolvedValue(true),
      isAuthenticated: vi.fn().mockResolvedValue(false),
      getCurrentUser: vi.fn().mockResolvedValue(null),
      getUserName: vi.fn().mockResolvedValue(null),
      login: vi.fn().mockResolvedValue({ success: true }),
      setup: vi.fn().mockResolvedValue({ success: true }),
      logout: vi.fn().mockResolvedValue(undefined),
      verifyPin: vi.fn().mockResolvedValue(true),
      changePin: vi.fn().mockResolvedValue({ success: true }),
    };
    vi.mocked(createAuthService).mockResolvedValue(mockAuthService as AuthService);
  });

  function TestComponent() {
    const auth = useAuth();
    return (
      <div>
        <div data-testid="loading">{auth.loading ? 'Loading' : 'Ready'}</div>
        <div data-testid="authenticated">{auth.isAuthenticated ? 'Yes' : 'No'}</div>
        <div data-testid="setup">{auth.isSetup ? 'Yes' : 'No'}</div>
        <div data-testid="admin">{auth.isAdmin ? 'Yes' : 'No'}</div>
        <div data-testid="user">{auth.currentUser?.name || 'None'}</div>
        <button onClick={() => auth.login('1234', 'Asha')}>Login</button>
        <button onClick={() => auth.setup('1234', 'Asha')}>Setup</button>
        <button onClick={() => auth.logout()}>Logout</button>
        <button onClick={() => auth.checkAuth()}>Check</button>
      </div>
    );
  }

  it('initializes with loading state', () => {
    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    expect(screen.getByTestId('loading')).toHaveTextContent('Loading');
  });

  it('loads authentication state on mount', async () => {
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(true);
    mockAuthService.getCurrentUser = vi.fn().mockResolvedValue({ name: 'Asha', role: 'admin' });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    expect(screen.getByTestId('authenticated')).toHaveTextContent('Yes');
    expect(screen.getByTestId('user')).toHaveTextContent('Asha');
    expect(screen.getByTestId('admin')).toHaveTextContent('Yes');
  });

  it('handles login successfully', async () => {
    mockAuthService.login = vi.fn().mockResolvedValue({ success: true });
    mockAuthService.getCurrentUser = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ name: 'Asha', role: 'admin' });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Login').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('Yes');
      expect(screen.getByTestId('user')).toHaveTextContent('Asha');
    });

    expect(mockAuthService.login).toHaveBeenCalledWith('1234', 'Asha');
  });

  it('handles setup successfully', async () => {
    mockAuthService.isSetup = vi.fn().mockResolvedValue(false);
    mockAuthService.setup = vi.fn().mockResolvedValue({ success: true });
    mockAuthService.getCurrentUser = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ name: 'Asha', role: 'admin' });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    await act(async () => {
      screen.getByText('Setup').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('setup')).toHaveTextContent('Yes');
      expect(screen.getByTestId('authenticated')).toHaveTextContent('Yes');
    });

    expect(mockAuthService.setup).toHaveBeenCalledWith('1234', 'Asha');
  });

  it('handles logout', async () => {
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(true);
    mockAuthService.getCurrentUser = vi.fn().mockResolvedValue({ name: 'Asha', role: 'admin' });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('Yes');
    });

    await act(async () => {
      screen.getByText('Logout').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('No');
    });

    expect(mockAuthService.logout).toHaveBeenCalled();
  });

  it('handles checkAuth to refresh state', async () => {
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(false);

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    // Change mock to return authenticated
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(true);
    mockAuthService.getCurrentUser = vi.fn().mockResolvedValue({ name: 'Asha', role: 'user' });

    await act(async () => {
      screen.getByText('Check').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('authenticated')).toHaveTextContent('Yes');
      expect(screen.getByTestId('user')).toHaveTextContent('Asha');
    });
  });

  it('throws error when useAuth is used outside provider', () => {
    expect(() => render(<TestComponent />)).toThrow(/must be used within AuthProvider/);
  });

  it('handles service initialization failure gracefully', async () => {
    vi.mocked(createAuthService).mockRejectedValue(new Error('Init failed'));

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('Ready');
    });

    // Should still mark as setup despite error
    expect(screen.getByTestId('setup')).toHaveTextContent('Yes');
  });

  it('computes isAdmin correctly based on role', async () => {
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(true);
    mockAuthService.getCurrentUser = vi.fn().mockResolvedValue({ name: 'User', role: 'user' });

    render(
      <AuthProvider>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('admin')).toHaveTextContent('No');
    });

    // Re-render with admin user
    mockAuthService.getCurrentUser = vi.fn().mockResolvedValue({ name: 'Admin', role: 'admin' });

    await act(async () => {
      screen.getByText('Check').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('admin')).toHaveTextContent('Yes');
    });
  });

  it('does not ask the server for a name before login (web)', async () => {
    mockAuthService.getUserName = vi.fn().mockResolvedValue('Asha');
    render(<AuthProvider><TestComponent /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('Ready'));
    expect(mockAuthService.getUserName).not.toHaveBeenCalled();
  });

  it('clears the stored name on logout (web), so the login screen shows nothing personal', async () => {
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(true);
    mockAuthService.getUserName = vi.fn().mockResolvedValue('Asha');
    function Name() {
      const auth = useAuth();
      return <div><div data-testid="stored-name">{auth.storedUserName || 'None'}</div><button onClick={() => auth.logout()}>Out</button></div>;
    }
    render(<AuthProvider><Name /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('stored-name')).toHaveTextContent('Asha'));
    await act(async () => { screen.getByText('Out').click(); });
    expect(screen.getByTestId('stored-name')).toHaveTextContent('None');
  });

  // Changed on purpose: the name is only loaded once the session is authenticated (server no longer reveals it before login).
  it('loads storedUserName once authenticated', async () => {
    mockAuthService.isAuthenticated = vi.fn().mockResolvedValue(true);
    mockAuthService.getUserName = vi.fn().mockResolvedValue('Asha');

    let storedName = '';
    function DisplayUserName() {
      const auth = useAuth();
      storedName = auth.storedUserName || '';
      return <div data-testid="stored-name">{auth.storedUserName || 'None'}</div>;
    }

    render(
      <AuthProvider>
        <DisplayUserName />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('stored-name')).toHaveTextContent('Asha');
    });
  });
});
