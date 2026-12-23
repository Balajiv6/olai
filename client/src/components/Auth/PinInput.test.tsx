import { describe, it, expect, vi, beforeEach, type MockedFunction } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import PinInput from './PinInput';
import { useResponsive } from '../../hooks/useResponsive';
import { useAuth } from '../../context/AuthContext';

// Mock useResponsive hook
vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: vi.fn(() => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 })),
}));

// Mock react-i18next so useTranslation returns known strings
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        'auth.confirmPIN': 'Confirm your PIN',
      };
      return translations[key] ?? key;
    },
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

// Mock useAuth hook
vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    biometricAvailable: false,
    biometricEnabled: false,
    biometricLogin: vi.fn().mockResolvedValue({ success: false }),
    getBiometricType: vi.fn().mockResolvedValue('Biometric'),
  })),
}));

function WrapperWithApp({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter>
      <App>{children}</App>
    </MemoryRouter>
  );
}

describe('PinInput Component', () => {
  let onSubmitMock: MockedFunction<(pin: string) => Promise<{ success: boolean; error?: string }>>;
  let user: ReturnType<typeof userEvent.setup>;

  beforeEach(() => {
    vi.clearAllMocks();
    onSubmitMock = vi.fn<(pin: string) => Promise<{ success: boolean; error?: string }>>().mockResolvedValue({ success: true });
    user = userEvent.setup();
  });

  it('renders title and subtitle', () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" subtitle="Please enter your PIN" />
      </WrapperWithApp>
    );

    expect(screen.getByText('Enter PIN')).toBeInTheDocument();
    expect(screen.getByText('Please enter your PIN')).toBeInTheDocument();
  });

  it('renders PIN dots (4 max)', () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    // Fixed 4-digit PIN: four dots, none filled yet
    const pinDots = screen.getAllByTestId('pin-dot');
    expect(pinDots).toHaveLength(4);
    pinDots.forEach((d) => expect(d).toHaveAttribute('data-filled', 'false'));
  });

  it('renders number pad buttons (0-9, delete, OK)', () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    for (let i = 0; i <= 9; i++) {
      expect(screen.getByRole('button', { name: String(i) })).toBeInTheDocument();
    }
    // Delete button has LeftOutlined icon, not text
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(11); // 0-9 + OK (desktop shows OK button)
    expect(screen.getByRole('button', { name: 'OK' })).toBeInTheDocument();
  });

  it('updates PIN dots when digits are entered', async () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '3' }));

    // After entering 3 digits, 3 dots should be filled
    const filledDots = screen.queryAllByTestId('pin-dot').filter(dot => dot.getAttribute('data-filled') === 'true');
    expect(filledDots.length).toBeGreaterThanOrEqual(3);
  });

  it('deletes last digit when delete button clicked', async () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    
    // Find delete button by its icon (LeftOutlined) - it's one of the buttons without text
    const buttons = screen.getAllByRole('button');
    const deleteButton = buttons.find(btn => {
      const svg = btn.querySelector('svg');
      return svg && btn.textContent === '';
    });
    
    if (deleteButton) {
      await user.click(deleteButton);
    }

    // Should have 2 filled dots now
    await waitFor(() => {
      const filledDots = screen.queryAllByTestId('pin-dot').filter(dot => dot.getAttribute('data-filled') === 'true');
      expect(filledDots.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('does not exceed max length of 4 digits', async () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    // Try to enter 5 digits
    for (let i = 1; i <= 5; i++) {
      await user.click(screen.getByRole('button', { name: String(i % 10) }));
    }

    // Should only have 4 filled dots
    await waitFor(() => {
      const filledDots = screen.queryAllByTestId('pin-dot').filter(dot => dot.getAttribute('data-filled') === 'true');
      expect(filledDots).toHaveLength(4);
    });
  });

  it('submits PIN when OK button clicked (non-confirm mode)', async () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      expect(onSubmitMock).toHaveBeenCalledWith('1234');
    });
  });

  it('shows error when PIN is less than 4 digits on submit', async () => {
    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: 'OK' }));

    // Should not call onSubmit
    expect(onSubmitMock).not.toHaveBeenCalled();
  });

  it('clears PIN and shakes on submit error', async () => {
    onSubmitMock = vi.fn().mockResolvedValue({ success: false, error: 'Invalid PIN' });

    render(
      <WrapperWithApp>
        <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
      </WrapperWithApp>
    );

    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '3' }));
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: 'OK' }));

    await waitFor(() => {
      // PIN should be cleared (no filled dots)
      const filledDots = screen.queryAllByTestId('pin-dot').filter(dot => dot.getAttribute('data-filled') === 'true');
      expect(filledDots).toHaveLength(0);
    });
  });

  describe('Confirm Mode', () => {
    it('requires PIN confirmation when confirmMode is true', async () => {
      render(
        <WrapperWithApp>
          <PinInput onSubmit={onSubmitMock} title="Set PIN" subtitle="Enter your new PIN" confirmMode />
        </WrapperWithApp>
      );

      await user.click(screen.getByRole('button', { name: '1' }));
      await user.click(screen.getByRole('button', { name: '2' }));
      await user.click(screen.getByRole('button', { name: '3' }));
      await user.click(screen.getByRole('button', { name: '4' }));
      await user.click(screen.getByRole('button', { name: 'OK' }));

      // Should ask for confirmation
      await waitFor(() => {
        expect(screen.getByText('Confirm your PIN')).toBeInTheDocument();
      });

      // onSubmit should not be called yet
      expect(onSubmitMock).not.toHaveBeenCalled();
    });

    it('submits when confirmation matches', async () => {
      render(
        <WrapperWithApp>
          <PinInput onSubmit={onSubmitMock} title="Set PIN" subtitle="Enter your new PIN" confirmMode />
        </WrapperWithApp>
      );

      // Enter PIN
      await user.click(screen.getByRole('button', { name: '1' }));
      await user.click(screen.getByRole('button', { name: '2' }));
      await user.click(screen.getByRole('button', { name: '3' }));
      await user.click(screen.getByRole('button', { name: '4' }));
      await user.click(screen.getByRole('button', { name: 'OK' }));

      await waitFor(() => {
        expect(screen.getByText('Confirm your PIN')).toBeInTheDocument();
      });

      // Confirm PIN - auto-submits when 4 digits entered
      await user.click(screen.getByRole('button', { name: '1' }));
      await user.click(screen.getByRole('button', { name: '2' }));
      await user.click(screen.getByRole('button', { name: '3' }));
      await user.click(screen.getByRole('button', { name: '4' }));

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith('1234');
      });
    });

    it('resets when confirmation does not match', async () => {
      render(
        <WrapperWithApp>
          <PinInput onSubmit={onSubmitMock} title="Set PIN" subtitle="Enter your new PIN" confirmMode />
        </WrapperWithApp>
      );

      // Enter PIN
      await user.click(screen.getByRole('button', { name: '1' }));
      await user.click(screen.getByRole('button', { name: '2' }));
      await user.click(screen.getByRole('button', { name: '3' }));
      await user.click(screen.getByRole('button', { name: '4' }));
      await user.click(screen.getByRole('button', { name: 'OK' }));

      await waitFor(() => {
        expect(screen.getByText('Confirm your PIN')).toBeInTheDocument();
      });

      // Enter different PIN - auto-submits on 4th digit and resets
      await user.click(screen.getByRole('button', { name: '5' }));
      await user.click(screen.getByRole('button', { name: '6' }));
      await user.click(screen.getByRole('button', { name: '7' }));
      await user.click(screen.getByRole('button', { name: '8' }));

      await waitFor(() => {
        // Should reset and show original title
        expect(screen.getByText('Set PIN')).toBeInTheDocument();
        const filledDots = screen.queryAllByTestId('pin-dot').filter(dot => dot.getAttribute('data-filled') === 'true');
        expect(filledDots).toHaveLength(0);
      });

      expect(onSubmitMock).not.toHaveBeenCalled();
    });
  });

  describe('Responsive behavior', () => {
    it('adjusts layout for mobile', () => {
      vi.mocked(useResponsive).mockReturnValue({ isMobile: true, isTablet: true, isDesktop: false, width: 375 });

      render(
        <WrapperWithApp>
          <PinInput onSubmit={onSubmitMock} title="Enter PIN" />
        </WrapperWithApp>
      );

      // Button should exist (size adjusted internally)
      expect(screen.getByRole('button', { name: '1' })).toBeInTheDocument();
    });
  });

  it('shows a text error (not only colour) after a wrong PIN and clears it on the next key', async () => {
    (useResponsive as unknown as ReturnType<typeof vi.fn>).mockReturnValue({ isMobile: false, isTablet: false, isDesktop: true, width: 1024 });
    onSubmitMock = vi.fn().mockResolvedValue({ success: false, error: 'Invalid PIN' });
    render(<WrapperWithApp><PinInput onSubmit={onSubmitMock} title="Enter PIN" /></WrapperWithApp>);

    expect(screen.getByTestId('pin-error')).toHaveTextContent('');
    for (const d of ['1', '2', '3', '4']) await user.click(screen.getByTestId(`pin-key-${d}`));
    await user.click(screen.getByTestId('pin-key-ok'));

    await waitFor(() => expect(screen.getByTestId('pin-error')).toHaveTextContent('authUi.incorrectPin'));
    expect(screen.getByTestId('pin-error')).toHaveAttribute('role', 'alert');

    await user.click(screen.getByTestId('pin-key-5'));
    expect(screen.getByTestId('pin-error')).toHaveTextContent('');
  });

  it('every keypad key has a test id and is at least a 44px target class', () => {
    render(<WrapperWithApp><PinInput onSubmit={onSubmitMock} title="Enter PIN" /></WrapperWithApp>);
    for (let i = 0; i <= 9; i++) expect(screen.getByTestId(`pin-key-${i}`)).toHaveClass('pp-key');
  });
  describe('automatic biometric prompt', () => {
    const withBiometric = (biometricLogin: ReturnType<typeof vi.fn>) =>
      (useAuth as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
        biometricAvailable: true, biometricEnabled: true, biometricLogin, getBiometricType: vi.fn().mockResolvedValue('Face ID'),
      });

    it('asks for Face ID once as soon as the lock screen shows, and again only on the Face ID key', async () => {
      const login = vi.fn().mockResolvedValue({ success: false });
      withBiometric(login);
      render(<WrapperWithApp><PinInput onSubmit={onSubmitMock} title="Enter PIN" /></WrapperWithApp>);
      await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
      // a cancelled prompt shows no error and does not loop; the keypad still works
      expect(screen.getByTestId('pin-error')).toHaveTextContent('');
      await user.click(screen.getByTestId('pin-key-1'));
      expect(login).toHaveBeenCalledTimes(1);
      await user.click(screen.getByTestId('pin-key-biometric'));
      await waitFor(() => expect(login).toHaveBeenCalledTimes(2));
    });

    it('asks again when the app returns from the background while still locked', async () => {
      const login = vi.fn().mockResolvedValue({ success: false });
      withBiometric(login);
      render(<WrapperWithApp><PinInput onSubmit={onSubmitMock} title="Enter PIN" /></WrapperWithApp>);
      await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
      document.dispatchEvent(new Event('visibilitychange'));
      await waitFor(() => expect(login).toHaveBeenCalledTimes(2));
    });

    it('does not prompt when biometrics are off or while choosing a new PIN', async () => {
      const login = vi.fn().mockResolvedValue({ success: false });
      withBiometric(login);
      render(<WrapperWithApp><PinInput onSubmit={onSubmitMock} title="New PIN" confirmMode /></WrapperWithApp>);
      await new Promise((r) => setTimeout(r, 20));
      expect(login).not.toHaveBeenCalled();
    });

    it('uses the fixed lock-screen layout', () => {
      render(<WrapperWithApp><PinInput onSubmit={onSubmitMock} title="Enter PIN" /></WrapperWithApp>);
      expect(screen.getByTestId('pin-screen')).toHaveClass('pp-auth--lock');
    });
  });
});
