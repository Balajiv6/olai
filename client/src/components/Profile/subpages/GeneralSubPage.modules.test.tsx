import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import '../../../i18n';
import GeneralSubPage from './GeneralSubPage';
import { ThemeProvider, ThemedConfigProvider } from '../../../context/ThemeContext';
import type { AppSettings } from '../../../types';

vi.mock('../../../hooks/useResponsive', () => ({ useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ getRecoveryEmailStatus: vi.fn(), updateRecoveryEmail: vi.fn() }) }));
vi.mock('../../../context/AppContext', () => ({
  useAppData: () => ({ data: { homeLoan: {}, emiSchedule: [], loanTransactions: [], constructionTransactions: [], settings: { users: [] } }, updateData: vi.fn() }),
}));

const settings = { userName: 'Asha', users: [], configDropdowns: {} } as unknown as AppSettings;

describe('Settings: Modules row', () => {
  it('sits in the Setup section and opens a sheet with the Loans switch', () => {
    const props = {
      settings, pinState: { current: '', new1: '', new2: '' }, biometricAvailable: false, biometricEnabled: false, biometricType: 'Face ID',
      benefitTypes: [], familyMembers: ['Self'], personalCount: 0, credentialCount: 0,
      handleChangeSetting: vi.fn(), setPinState: vi.fn(), handlePinChange: vi.fn(), handleBiometricToggle: vi.fn(), handleExportJson: vi.fn(), handleExportPdf: vi.fn(),
      handleImportJson: vi.fn(), handleClearData: vi.fn(), handleShareFamily: vi.fn(), setBenefitModal: vi.fn(), handleDeleteBenefitType: vi.fn(),
      handleShareProfileDetails: vi.fn(), onOpenSub: vi.fn(),
      account: { name: 'Asha', initials: 'A', photoUrl: undefined, appName: 'Test', uploadPhoto: vi.fn(() => false), removePhoto: vi.fn().mockResolvedValue(undefined), logout: vi.fn() },
    } as unknown as React.ComponentProps<typeof GeneralSubPage>;
    render(<ThemeProvider><ThemedConfigProvider><App><MemoryRouter><GeneralSubPage {...props} /></MemoryRouter></App></ThemedConfigProvider></ThemeProvider>);
    const row = screen.getByTestId('modules-row');
    expect(screen.getByTestId('section-setup')).toContainElement(row);
    fireEvent.click(row);
    expect(screen.getByTestId('module-switch-loans')).toBeInTheDocument();
  });
});
