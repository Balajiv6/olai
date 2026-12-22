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

const settings = { userName: 'Asha Rao', nickname: '', email: '', phone: '', address: '', baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', eurToInrRate: 90, displayCurrency: 'EUR', users: [], configDropdowns: {} } as unknown as AppSettings;
const regions = [{ id: 'r1', name: 'Belgium' }, { id: 'r2', name: 'India' }, { id: 'r3', name: 'Spain' }];

function makeProps(over: Partial<React.ComponentProps<typeof GeneralSubPage>> = {}): React.ComponentProps<typeof GeneralSubPage> {
  return {
    settings, baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', regions,
    pinState: { current: '', new1: '', new2: '' }, biometricAvailable: true, biometricEnabled: false, biometricType: 'Face ID',
    benefitTypes: ['Food Card'], familyMembers: ['Self', 'Spouse'], personalCount: 3, credentialCount: 2,
    handleChangeSetting: vi.fn(), handleEditRegion: vi.fn(), handleDeleteRegion: vi.fn(), setRegionModal: vi.fn(), setPinState: vi.fn(),
    handlePinChange: vi.fn(), handleBiometricToggle: vi.fn(), handleExportJson: vi.fn(), handleExportPdf: vi.fn(), handleImportJson: vi.fn(),
    handleGdprExport: vi.fn(), handleClearData: vi.fn(), handleShareFamily: vi.fn(), setBenefitModal: vi.fn(), handleDeleteBenefitType: vi.fn(), setFamilyModal: vi.fn(),
    handleDeleteFamilyMember: vi.fn(), handleShareProfileDetails: vi.fn(), onOpenSub: vi.fn(),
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
  it('shows the account card, the sections in order, and one-line current values with no tables', () => {
    setup();
    expect(screen.getByTestId('account-name')).toHaveTextContent('Asha Rao');
    const order = ['section-appearance', 'section-privacy', 'section-data-group', 'section-personal', 'section-credentials', 'section-settings', 'section-about-group'];
    const nodes = order.map((id) => screen.getByTestId(id));
    nodes.slice(1).forEach((n, i) => expect(nodes[i].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
    for (const k of ['currency', 'family', 'groups', 'security', 'personal', 'credentials', 'about']) {
      expect(screen.getByTestId(`settings-tile-${k}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId('settings-tile-currency')).toHaveTextContent('EUR / INR');
    expect(screen.getByTestId('settings-tile-currency')).toHaveTextContent('3 regions');
    expect(screen.getByTestId('settings-tile-personal')).toHaveTextContent('3 records');
    expect(screen.getByTestId('settings-tile-credentials')).toHaveTextContent('2 logins');
    expect(screen.getByTestId('settings-tile-credentials')).toHaveTextContent('PIN');
    expect(screen.getByTestId('settings-tile-family')).toHaveTextContent('2 members');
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

  it('appearance is a row with a one-line value; tapping it opens a pop-up with System, Light, Dark', () => {
    setup();
    expect(screen.queryByTestId('appearance-card')).toBeNull();
    expect(screen.getByTestId('settings-tile-appearance')).toHaveTextContent('System, Ember, Glossy');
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

  it('personal info and credentials tiles open sub-pages', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-personal'));
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    expect(p.onOpenSub).toHaveBeenNthCalledWith(1, 'personal');
    expect(p.onOpenSub).toHaveBeenNthCalledWith(2, 'credentials');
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

  it('currency pop-up lists regions and disables delete at two regions', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-currency'));
    const list = screen.getByTestId('region-list');
    expect(within(list).getByText('Spain')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: /Edit Spain/ }));
    expect(p.handleEditRegion).toHaveBeenCalledWith(regions[2]);
    fireEvent.click(within(list).getByRole('button', { name: /Add Region/ }));
    expect(p.setRegionModal).toHaveBeenCalledWith({ visible: true, name: '' });
  });

  it('deleting a region asks for confirmation first', async () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-currency'));
    fireEvent.click(within(screen.getByTestId('region-list')).getByRole('button', { name: /Delete Spain/ }));
    expect(p.handleDeleteRegion).not.toHaveBeenCalled();
    const btns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('none'); return el as HTMLElement; });
    fireEvent.click(within(btns).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(p.handleDeleteRegion).toHaveBeenCalledWith('r3'));
  });

  it('region delete is disabled with only two regions', () => {
    setup(makeProps({ regions: regions.slice(0, 2) }));
    fireEvent.click(screen.getByTestId('settings-tile-currency'));
    expect(within(screen.getByTestId('region-list')).getByRole('button', { name: /Delete India/ })).toBeDisabled();
  });

  it('family pop-up manages members and benefit types through the edit dialogs', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('settings-tile-family'));
    fireEvent.click(within(screen.getByTestId('family-list')).getByRole('button', { name: /Edit Spouse/ }));
    expect(p.setFamilyModal).toHaveBeenCalledWith({ visible: true, editIndex: 1, name: 'Spouse' });
    fireEvent.click(within(screen.getByTestId('family-list')).getByRole('button', { name: /Add Family Member/ }));
    expect(p.setFamilyModal).toHaveBeenCalledWith({ visible: true, name: '' });
    fireEvent.click(within(screen.getByTestId('benefit-list')).getByRole('button', { name: /Edit Food Card/ }));
    expect(p.setBenefitModal).toHaveBeenCalledWith({ visible: true, editIndex: 0, name: 'Food Card' });
    fireEvent.click(within(screen.getByTestId('benefit-list')).getByRole('button', { name: /Add Benefit Type/ }));
    expect(p.setBenefitModal).toHaveBeenCalledWith({ visible: true, name: '' });
  });

  it('family list stops at five members and cannot delete the last one', () => {
    setup(makeProps({ familyMembers: ['A', 'B', 'C', 'D', 'E'] }));
    fireEvent.click(screen.getByTestId('settings-tile-family'));
    expect(within(screen.getByTestId('family-list')).getByRole('button', { name: /Max 5/ })).toBeDisabled();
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

  it('the Data section lists the backup, share and erase rows directly (no pop-up), erase last and in the danger tone', () => {
    const p = setup();
    const section = screen.getByTestId('section-data-group');
    const rows = ['data-export', 'data-import', 'data-share', 'data-pdf', 'data-gdpr', 'data-erase'].map((id) => within(section).getByTestId(id));
    rows.slice(1).forEach((n, i) => expect(rows[i].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
    expect(rows[5]).toHaveClass('pp-srow--danger');
    expect(screen.queryByTestId('settings-tile-data')).toBeNull();
    expect(screen.queryByTestId('settings-modal-data')).toBeNull();

    fireEvent.click(rows[0]);
    fireEvent.click(rows[2]);
    fireEvent.click(rows[3]);
    fireEvent.click(rows[4]);
    fireEvent.click(rows[5]);
    expect(p.handleExportJson).toHaveBeenCalled();
    expect(p.handleShareFamily).toHaveBeenCalled();
    expect(p.handleExportPdf).toHaveBeenCalled();
    expect(p.handleGdprExport).toHaveBeenCalled();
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

  it('about pop-up opens the privacy policy', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-about'));
    fireEvent.click(screen.getByTestId('open-privacy'));
    expect(screen.getByTestId('privacy-page')).toBeInTheDocument();
  });
});
