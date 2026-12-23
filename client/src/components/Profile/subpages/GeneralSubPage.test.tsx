import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import '../../../i18n';
import GeneralSubPage from './GeneralSubPage';
import { ThemeProvider, ThemedConfigProvider } from '../../../context/ThemeContext';
import type { AppSettings } from '../../../types';

vi.mock('../../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

const updateRecoveryEmail = vi.fn();
const getRecoveryEmailStatus = vi.fn();
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ getRecoveryEmailStatus, updateRecoveryEmail }),
}));

const settings = { userName: 'Asha Rao', nickname: '', email: '', phone: '', address: '', baseCurrencyCode: 'EUR', displayCurrency: 'EUR', users: [], configDropdowns: {} } as unknown as AppSettings;

function makeProps(over: Partial<React.ComponentProps<typeof GeneralSubPage>> = {}): React.ComponentProps<typeof GeneralSubPage> {
  return {
    settings,
    pinState: { current: '', new1: '', new2: '' }, biometricAvailable: true, biometricEnabled: false, biometricType: 'Face ID',
    benefitTypes: ['Food Card'], familyMembers: ['Self', 'Spouse'], personalCount: 3, credentialCount: 2,
    handleChangeSetting: vi.fn(), setPinState: vi.fn(),
    handlePinChange: vi.fn(), handleBiometricToggle: vi.fn(), handleExportJson: vi.fn(), handleExportPdf: vi.fn(), handleImportJson: vi.fn(),
    handleClearData: vi.fn(), handleShareFamily: vi.fn(), setBenefitModal: vi.fn(), handleDeleteBenefitType: vi.fn(),
    handleShareProfileDetails: vi.fn(), onOpenSub: vi.fn(),
    account: { name: 'Asha Rao', initials: 'AR', photoUrl: undefined, appName: 'Test', uploadPhoto: vi.fn(() => false), removePhoto: vi.fn().mockResolvedValue(undefined), logout: vi.fn() },
    ...over,
  };
}

function setup(props = makeProps()) {
  render(
    <ThemeProvider><ThemedConfigProvider><App>
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>
          <Route path="/profile" element={<GeneralSubPage {...props} />} />
          <Route path="/privacy-policy" element={<div data-testid="privacy-page" />} />
        </Routes>
      </MemoryRouter>
    </App></ThemedConfigProvider></ThemeProvider>,
  );
  return props;
}

beforeEach(() => {
  localStorage.clear();
  getRecoveryEmailStatus.mockResolvedValue({ hasEmail: true, maskedEmail: 'a***@example.com' });
  updateRecoveryEmail.mockResolvedValue({ success: true });
});

describe('Settings tile menu', () => {
  it('has My Vault, Setup and one flat Settings list (plus a separate danger zone), with one-line current values and no tables', () => {
    setup();
    expect(screen.getByTestId('account-name')).toHaveTextContent('Asha Rao');
    const groups = ['section-vault', 'section-setup', 'section-settings'].map((id) => screen.getByTestId(id));
    expect(groups[0].compareDocumentPosition(groups[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(Array.from(document.querySelectorAll('.pp-ssec__title')).map((n) => n.textContent?.trim())).toEqual(['My Vault', 'Setup', 'Settings', 'Danger zone']);
    expect(document.querySelectorAll('.pp-ssec__title .anticon')).toHaveLength(4);
    const vault = within(groups[0]);
    for (const k of ['personal', 'credentials', 'family']) expect(vault.getByTestId(`settings-tile-${k}`)).toBeInTheDocument();
    for (const k of ['groups', 'benefits']) expect(within(groups[1]).getByTestId(`settings-tile-${k}`)).toBeInTheDocument();
    for (const k of ['language', 'security', 'about', 'legal']) {
      expect(within(groups[2]).getByTestId(`settings-tile-${k}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('settings-tile-language')).toHaveTextContent('English');
    // euro only: no currency or region row at all
    expect(screen.queryByTestId('settings-tile-currency')).toBeNull();
    expect(screen.queryByTestId('region-list')).toBeNull();
    expect(screen.getByTestId('settings-tile-personal')).toHaveTextContent('3 records');
    expect(screen.getByTestId('settings-tile-credentials')).toHaveTextContent('2 logins');
    expect(screen.getByTestId('settings-tile-credentials')).toHaveTextContent('PIN');
    expect(screen.getByTestId('settings-tile-family')).toHaveTextContent('2 of 5 people');
    expect(screen.getByTestId('settings-tile-benefits')).toHaveTextContent('1 benefit types');
    expect(document.querySelector('table')).toBeNull();
  });

  it('has no duplicate Profile entry: the name appears once, in the account card', () => {
    setup();
    expect(screen.queryByTestId('settings-tile-profile')).toBeNull();
    expect(screen.getAllByText('Asha Rao')).toHaveLength(1);
  });

  it('names the biometric method on the credentials gate when enabled', () => {
    setup(makeProps({ biometricEnabled: true }));
    expect(screen.getByTestId('settings-tile-credentials')).toHaveTextContent('Face ID or PIN');
  });

  it('tapping the avatar opens the photo sheet with take, choose and (with a photo) remove', () => {
    const p = setup(makeProps());
    fireEvent.click(screen.getByTestId('account-photo'));
    expect(screen.getByTestId('photo-take')).toBeInTheDocument();
    expect(screen.getByTestId('photo-choose')).toBeInTheDocument();
    expect(screen.queryByTestId('photo-remove')).toBeNull();
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('photo-input-library'), { target: { files: [file] } });
    expect(p.account.uploadPhoto).toHaveBeenCalledWith(file);
  });

  it('removes an existing photo from the sheet', () => {
    const base = makeProps();
    const p = setup({ ...base, account: { ...base.account, photoUrl: 'http://x/p.png' } });
    fireEvent.click(screen.getByTestId('account-photo'));
    fireEvent.click(screen.getByTestId('photo-remove'));
    expect(p.account.removePhoto).toHaveBeenCalled();
  });

  it('privacy rows: hide amounts, reveal time and demo mode are inline, security opens a pop-up', () => {
    setup();
    expect(screen.getByTestId('privacy-hide-switch')).toBeInTheDocument();
    expect(screen.getByTestId('reveal-60')).toBeInTheDocument();
    expect(screen.getByTestId('privacy-demo-switch')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-tile-security'));
    expect(screen.getByTestId('settings-modal-security')).toBeInTheDocument();
  });

  it('appearance is a button next to Edit in the account card (not a Settings row); tapping it opens a pop-up with System, Light, Dark', () => {
    setup();
    expect(screen.queryByTestId('appearance-card')).toBeNull();
    expect(within(screen.getByTestId('section-settings')).queryByTestId('settings-tile-appearance')).toBeNull();
    expect(within(screen.getByTestId('account-card')).getByTestId('settings-tile-appearance')).toHaveAttribute('title', 'System, Ember, Glossy');
    fireEvent.click(screen.getByTestId('settings-tile-appearance'));
    expect(screen.getByTestId('settings-modal-appearance')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mode-light'));
    fireEvent.click(screen.getByTestId('palette-sky'));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByTestId('palette-sky')).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the no-email hint when there is none', () => {
    setup(makeProps({ settings: { ...settings, userName: '' }, account: { ...makeProps().account, name: 'User' } }));
    expect(screen.getByTestId('account-card')).toHaveTextContent('No e-mail added');
  });

  it('the My Vault rows open the personal info, credentials and family screens', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-personal'));
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    fireEvent.click(screen.getByTestId('settings-tile-family'));
    expect(p.onOpenSub).toHaveBeenNthCalledWith(1, 'personal');
    expect(p.onOpenSub).toHaveBeenNthCalledWith(2, 'credentials');
    expect(p.onOpenSub).toHaveBeenNthCalledWith(3, 'family');
  });

  it('language is its own row and pop-up, not part of Appearance', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-language'));
    expect(within(screen.getByTestId('settings-modal-language')).getByRole('combobox', { name: 'Language' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-modal-language-close'));
    fireEvent.click(screen.getByTestId('settings-tile-appearance'));
    expect(within(screen.getByTestId('settings-modal-appearance')).queryByRole('combobox', { name: 'Language' })).toBeNull();
  });

  it('the Edit button opens a pop-up that edits settings and shares', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('account-edit'));
    expect(screen.getByTestId('settings-modal-profile')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Asha K' } });
    expect(p.handleChangeSetting).toHaveBeenCalledWith('userName', 'Asha K');
    fireEvent.click(screen.getByRole('button', { name: /Share Profile/ }));
    expect(p.handleShareProfileDetails).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('settings-modal-profile-close'));
    expect(screen.queryByTestId('settings-modal-profile')).toBeNull();
  });

  it('the benefit types pop-up manages benefit types through the edit dialog', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-benefits'));
    fireEvent.click(within(screen.getByTestId('benefit-list')).getByRole('button', { name: /Edit Food Card/ }));
    expect(p.setBenefitModal).toHaveBeenCalledWith({ visible: true, editIndex: 0, name: 'Food Card' });
    fireEvent.click(within(screen.getByTestId('benefit-list')).getByRole('button', { name: /Add Benefit Type/ }));
    expect(p.setBenefitModal).toHaveBeenCalledWith({ visible: true, name: '' });
  });

  it('security pop-up stores the auto-lock delay (default 1 min)', () => {
    localStorage.removeItem('autolock_minutes');
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-security'));
    expect(screen.getByRole('radio', { name: '1 min' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: '5 min' }));
    expect(localStorage.getItem('autolock_minutes')).toBe('5');
    fireEvent.click(screen.getByRole('radio', { name: 'Immediately' }));
    expect(localStorage.getItem('autolock_minutes')).toBe('0');
    localStorage.removeItem('autolock_minutes');
  });

  it('security pop-up changes PIN, toggles biometrics and updates the recovery email', async () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-security'));
    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '1234' } });
    expect(p.setPinState).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('pin-change'));
    expect(p.handlePinChange).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('switch', { name: /Face ID/ }));
    expect(p.handleBiometricToggle).toHaveBeenCalledWith(true);

    expect(await screen.findByText(/a\*\*\*@example\.com/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-open'));
    fireEvent.click(screen.getByTestId('recovery-save')); // pin missing
    expect(await screen.findByText(/enter your current PIN/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New recovery email (leave empty to remove)'), { target: { value: 'nope' } });
    fireEvent.change(screen.getByLabelText('Confirm with your current PIN'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('recovery-save'));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New recovery email (leave empty to remove)'), { target: { value: 'New@Example.com' } });
    fireEvent.click(screen.getByTestId('recovery-save'));
    await waitFor(() => expect(updateRecoveryEmail).toHaveBeenCalledWith('1234', 'new@example.com'));
    await waitFor(() => expect(screen.queryByTestId('recovery-form')).toBeNull());
  });

  it('shows the server error when the recovery email update fails, and hides biometrics when unavailable', async () => {
    updateRecoveryEmail.mockResolvedValue({ success: false, error: 'Wrong PIN' });
    getRecoveryEmailStatus.mockResolvedValue({ hasEmail: false });
    setup(makeProps({ biometricAvailable: false }));
    fireEvent.click(screen.getByTestId('settings-tile-security'));
    expect(within(screen.getByTestId('settings-modal-security')).queryByRole('switch')).toBeNull();
    expect(await screen.findByText('No recovery email set.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-open'));
    fireEvent.change(screen.getByLabelText('Confirm with your current PIN'), { target: { value: '0000' } });
    fireEvent.click(screen.getByTestId('recovery-save'));
    expect(await screen.findByText('Wrong PIN')).toBeInTheDocument();
  });

  it('Export is ONE row opening a sheet of formats (backup, PDF, share); import stays its own row; erase is its own danger-toned row', () => {
    const p = setup();
    const section = screen.getByTestId('section-settings');
    expect(within(section).queryByTestId('data-export')).toBeNull();
    expect(within(section).queryByTestId('data-pdf')).toBeNull();
    expect(within(section).queryByTestId('data-share')).toBeNull();
    expect(within(section).queryByTestId('data-erase')).toBeNull();
    const exportRow = within(section).getByTestId('data-export-row');
    const importRow = within(section).getByTestId('data-import');
    expect(exportRow.compareDocumentPosition(importRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('data-erase')).toHaveClass('pp-srow--danger');
    expect(screen.queryByTestId('export-sheet')).toBeNull();

    const choose = (id: string) => { fireEvent.click(screen.getByTestId('data-export-row')); fireEvent.click(within(screen.getByTestId('export-sheet')).getByTestId(id)); };
    choose('data-export');
    expect(screen.queryByTestId('export-sheet')).toBeNull(); // the sheet closes on pick
    choose('data-pdf');
    choose('data-share');
    fireEvent.click(screen.getByTestId('data-erase'));
    expect(p.handleExportJson).toHaveBeenCalled();
    expect(p.handleExportPdf).toHaveBeenCalled();
    expect(p.handleShareFamily).toHaveBeenCalled();
    expect(p.handleClearData).toHaveBeenCalled();
  });

  it('the import row opens the file picker, which accepts encrypted and plain backups', () => {
    const p = setup();
    const input = screen.getByTestId('import-input') as HTMLInputElement;
    expect(input.accept).toContain('.olaienc');
    expect(input.accept).toContain('.json');
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByTestId('data-import'));
    expect(click).toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [new File(['{}'], 'b.olaienc')] } });
    expect(p.handleImportJson).toHaveBeenCalled();
  });

  it('about is a pop-up and legal is a plain row that opens the privacy policy', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-about'));
    expect(screen.getByTestId('section-about')).toHaveTextContent('stored locally');
    fireEvent.click(screen.getByTestId('settings-modal-about-close'));
    fireEvent.click(screen.getByTestId('settings-tile-legal'));
    expect(screen.getByTestId('privacy-page')).toBeInTheDocument();
  });

  it('has three sections in order (My Vault, Setup, Settings); Setup holds groups and benefits, not Settings', () => {
    setup();
    const vault = screen.getByTestId('section-vault');
    const setupSec = screen.getByTestId('section-setup');
    const settingsSec = screen.getByTestId('section-settings');
    expect(vault.compareDocumentPosition(setupSec) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(setupSec.compareDocumentPosition(settingsSec) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(setupSec).getByTestId('settings-tile-groups')).toBeInTheDocument();
    expect(within(setupSec).getByTestId('settings-tile-benefits')).toBeInTheDocument();
    expect(within(settingsSec).queryByTestId('settings-tile-groups')).toBeNull();
    expect(within(settingsSec).queryByTestId('settings-tile-benefits')).toBeNull();
  });

  it('keeps the Settings order: language, privacy, security, export, import, about, legal, then erase at the very bottom', () => {
    setup();
    const ids = ['settings-tile-language', 'privacy-hide-row', 'privacy-reveal-row', 'privacy-demo-row', 'settings-tile-security',
      'data-export-row', 'data-import', 'settings-tile-about', 'settings-tile-legal', 'data-erase'];
    const nodes = ids.map((id) => screen.getByTestId(id));
    nodes.slice(1).forEach((n, i) => expect(nodes[i].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
  });
});
