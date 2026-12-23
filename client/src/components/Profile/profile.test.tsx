import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { App } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import '../../i18n';
import ProfilePage, { PIN_IDLE_MS } from './profile';
import { ThemeProvider, ThemedConfigProvider } from '../../context/ThemeContext';
import type { AppData } from '../../types';
import { classifyBackupText, decryptEnvelope, encryptText } from '../../utils/backupCrypto';
import { SHARE_KIND } from '../../utils/shareBundle';

vi.mock('../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

const post = vi.fn();
const del = vi.fn();
vi.mock('axios', () => ({
  default: { create: () => ({ post: (...a: unknown[]) => post(...a), delete: (...a: unknown[]) => del(...a), get: vi.fn() }) },
}));

const updateData = vi.fn();
const eraseAll = vi.fn();
let appData: AppData | null;
let demo = false;
vi.mock('../../context/AppContext', () => ({ useAppData: () => ({ data: appData, updateData, eraseAll, isDemo: demo }) }));
let native = false;
vi.mock('@capacitor/core', async (orig) => {
  const actual = await orig<typeof import('@capacitor/core')>();
  return { ...actual, Capacitor: { ...actual.Capacitor, isNativePlatform: () => native, getPlatform: () => (native ? 'ios' : 'web') } };
});
const eraseAllData = vi.fn();
const verifyPinLocal = vi.fn();

const changePin = vi.fn();
const reloadApp = vi.fn();
vi.mock('../../utils/eraseAll', async (orig) => ({ ...(await orig<typeof import('../../utils/eraseAll')>()), reloadApp: () => reloadApp() }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    changePin, eraseAllData, verifyPin: verifyPinLocal, biometricAvailable: false, biometricEnabled: false, toggleBiometric: vi.fn(), getBiometricType: vi.fn().mockResolvedValue('Face ID'),
    getRecoveryEmailStatus: vi.fn().mockResolvedValue({ hasEmail: false }), updateRecoveryEmail: vi.fn(),
  }),
}));
vi.mock('../../services/FileStorageService', () => ({ fileStorage: { saveJsonBackup: vi.fn(), saveTextBackup: vi.fn() } }));
vi.mock('../../utils/pdfExport', () => ({ downloadPdf: vi.fn().mockResolvedValue(undefined), saveJsPdfDoc: vi.fn() }));

const base = (): AppData => ({
  personalInfo: [{ id: 'p1', name: 'Passport', value: 'X1234567', type: 'ID card', belongsTo: 'Self' }],
  credentials: [{ id: 'c1', name: 'Gmail', username: 'me@example.com', password: 'hunter2', type: 'WIFI', belongsTo: 'Self' }],
  settings: {
    displayCurrency: 'EUR', baseCurrencyCode: 'EUR', userName: 'Asha',
    regions: [{ id: 'r1', name: 'Belgium' }], users: [],
    configDropdowns: { expenseCategories: [], todoCategories: [], personalInfoTypes: [], credentialTypes: [], fitnessFields: [], noteCategories: [], customCostCategories: [], benefitTypes: ['Food Card'], familyMembers: ['Self', 'Spouse'] },
  },
} as unknown as AppData);

function setup() {
  return render(
    <ThemeProvider><ThemedConfigProvider><App><MemoryRouter><ProfilePage /></MemoryRouter></App></ThemedConfigProvider></ThemeProvider>,
  );
}
async function unlock() {
  fireEvent.click(screen.getByTestId('cred-verify'));
  fireEvent.change(screen.getByTestId('pin-verify-input'), { target: { value: '1234' } });
  fireEvent.click(screen.getByTestId('pin-verify-submit'));
  await waitFor(() => expect(screen.queryByTestId('pin-verify-modal')).toBeNull());
  await waitFor(() => expect(screen.queryByTestId('cred-verify')).toBeNull());
}
const lastUpdate = () => updateData.mock.calls[updateData.mock.calls.length - 1][0];

beforeEach(() => {
  vi.clearAllMocks();
  demo = false;
  native = false;
  appData = base();
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe('ProfilePage', () => {
  it('renders the profile home: account card first, then the grouped sections', () => {
    setup();
    expect(screen.getByTestId('settings-menu')).toBeInTheDocument();
    expect(screen.getByTestId('account-name')).toHaveTextContent('Asha');
    expect(screen.getByTestId('section-vault')).toBeInTheDocument();
    expect(screen.getByTestId('section-settings')).toBeInTheDocument();
  });

  it('shows an empty message when no data is loaded', () => {
    appData = null;
    setup();
    expect(screen.getByText('No data loaded.')).toBeInTheDocument();
  });

  it('opens personal info as a pop-up sheet and closes it back to the menu', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-personal'));
    expect(screen.getByTestId('pi-card-p1')).toBeInTheDocument();
    expect(screen.getByTestId('vault-sheet-personal')).toBeInTheDocument();
    expect(screen.queryByTestId('page-header-back')).toBeNull();
    // add and PDF sit in the fixed sheet header, outside the scrolling body
    const sheet = screen.getByTestId('vault-sheet-personal');
    expect(sheet.querySelector('.pp-modal__head')).toContainElement(screen.getByTestId('vault-add'));
    expect(sheet.querySelector('.pp-modal__head')).toContainElement(screen.getByTestId('vault-pdf'));
    expect(sheet.querySelector('.pp-modal__body')).not.toContainElement(screen.getByTestId('vault-add'));
    fireEvent.click(screen.getByTestId('vault-sheet-personal-close'));
    expect(screen.queryByTestId('vault-sheet-personal')).toBeNull();
    expect(screen.getByTestId('settings-menu')).toBeInTheDocument();
  });

  it('personal info add / delete persist through updateData and remove the attachment file', async () => {
    appData = { ...base(), personalInfo: [{ id: 'p1', name: 'Passport', value: 'X1', type: 'ID card', belongsTo: 'Self', attachmentFilename: '1-a.pdf' }] } as AppData;
    del.mockResolvedValue({});
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-personal'));
    fireEvent.click(screen.getByTestId('vault-add'));
    fireEvent.change(screen.getByTestId('pi-form-name'), { target: { value: 'Licence' } });
    fireEvent.click(screen.getByTestId('pi-save'));
    expect(lastUpdate().personalInfo).toHaveLength(2);

    fireEvent.click(screen.getByTestId('pi-card-p1'));
    fireEvent.click(screen.getByTestId('pi-delete'));
    const btns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('x'); return el as HTMLElement; });
    fireEvent.click(within(btns).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(del).toHaveBeenCalledWith('/attachments/1-a.pdf'));
    expect(lastUpdate().personalInfo).toEqual([]);
  });

  it('credentials need the PIN before a secret is revealed or copied', async () => {
    post.mockResolvedValue({});
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    fireEvent.click(screen.getByTestId('cred-reveal-c1'));
    expect(screen.getByTestId('pin-verify-modal')).toBeInTheDocument();
    expect(screen.getByTestId('cred-secret-c1-Pass')).toHaveTextContent('••••••••');

    fireEvent.change(screen.getByTestId('pin-verify-input'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('pin-verify-submit'));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/auth/verify-pin', { pin: '1234' }));
    await waitFor(() => expect(screen.queryByTestId('pin-verify-modal')).toBeNull());

    fireEvent.click(screen.getByTestId('cred-reveal-c1'));
    expect(screen.getByTestId('cred-secret-c1-Pass')).toHaveTextContent('hunter2');
    fireEvent.click(screen.getByTestId('cred-copy-c1'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('hunter2'));
  });

  it('opening a credential card for edit asks for the PIN first', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    fireEvent.click(screen.getByTestId('cred-card-c1'));
    expect(screen.queryByTestId('cred-modal')).toBeNull();
    expect(screen.getByTestId('pin-verify-modal')).toBeInTheDocument();
  });

  it('the credentials PDF asks for a fresh PIN every time, even when unlocked', async () => {
    post.mockResolvedValue({});
    const { downloadPdf } = await import('../../utils/pdfExport');
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    await unlock();
    for (let n = 1; n <= 2; n += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
      expect(screen.getByTestId('pin-verify-modal')).toBeInTheDocument();
      expect(downloadPdf).toHaveBeenCalledTimes(n - 1);
      fireEvent.change(screen.getByTestId('pin-verify-input'), { target: { value: '1234' } });
      fireEvent.click(screen.getByTestId('pin-verify-submit'));
      await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(n));
      await waitFor(() => expect(screen.queryByTestId('pin-verify-modal')).toBeNull());
    }
  });

  it('a cancelled PDF PIN prompt exports nothing and the next reveal still just unlocks', async () => {
    post.mockResolvedValue({});
    const { downloadPdf } = await import('../../utils/pdfExport');
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
    fireEvent.click(within(screen.getByTestId('pin-verify-modal')).getByRole('button', { name: 'Cancel' }));
    expect(downloadPdf).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('cred-reveal-c1'));
    fireEvent.change(screen.getByTestId('pin-verify-input'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('pin-verify-submit'));
    await waitFor(() => expect(screen.queryByTestId('pin-verify-modal')).toBeNull());
    expect(downloadPdf).not.toHaveBeenCalled();
  });

  it('the PIN unlock is dropped when leaving the credentials page', async () => {
    post.mockResolvedValue({});
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    await unlock();
    fireEvent.click(screen.getByTestId('vault-sheet-credentials-close'));
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    expect(screen.getByTestId('cred-verify')).toBeInTheDocument();
  });

  it('the PIN unlock expires after two minutes without interaction', async () => {
    post.mockResolvedValue({});
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    await unlock();
    vi.useFakeTimers();
    try {
      act(() => { vi.advanceTimersByTime(PIN_IDLE_MS - 1000); });
      expect(screen.queryByTestId('cred-verify')).toBeNull();
      fireEvent.pointerDown(document.body); // activity restarts the countdown
      act(() => { vi.advanceTimersByTime(PIN_IDLE_MS - 1000); });
      expect(screen.queryByTestId('cred-verify')).toBeNull();
      act(() => { vi.advanceTimersByTime(2000); });
      expect(screen.getByTestId('cred-verify')).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('a wrong PIN keeps secrets hidden and the dialog can be cancelled', async () => {
    post.mockRejectedValue(new Error('nope'));
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    fireEvent.click(screen.getByTestId('cred-reveal-c1'));
    fireEvent.change(screen.getByTestId('pin-verify-input'), { target: { value: '0000' } });
    fireEvent.click(screen.getByTestId('pin-verify-submit'));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(screen.getByTestId('cred-secret-c1-Pass')).toHaveTextContent('••••••••');
    fireEvent.click(within(screen.getByTestId('pin-verify-modal')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('pin-verify-modal')).toBeNull();
  });

  it('credential edits persist through updateData', async () => {
    post.mockResolvedValue({});
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-credentials'));
    await unlock();
    fireEvent.click(screen.getByTestId('cred-card-c1'));
    fireEvent.change(screen.getByTestId('cred-form-name'), { target: { value: 'Gmail 2' } });
    fireEvent.click(screen.getByTestId('cred-save'));
    expect(lastUpdate().credentials[0].name).toBe('Gmail 2');
  });

  it('adds a family member from the Family screen, rejecting duplicates', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-family'));
    expect(screen.getByTestId('family-subpage')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vault-add'));
    fireEvent.change(screen.getByTestId('family-modal-input'), { target: { value: 'spouse' } }); // duplicate ignoring case
    fireEvent.click(screen.getByTestId('family-modal-save'));
    expect(updateData).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('family-modal-input'), { target: { value: 'Child' } });
    fireEvent.click(screen.getByTestId('family-modal-save'));
    expect(lastUpdate().settings.configDropdowns.familyMembers).toEqual(['Self', 'Spouse', 'Child']);
  });

  it('adds a benefit type from the Settings list, rejecting empty names', () => {
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-benefits'));
    fireEvent.click(within(screen.getByTestId('benefit-list')).getByRole('button', { name: /Add Benefit Type/ }));
    fireEvent.click(screen.getByTestId('benefit-modal-save'));
    expect(updateData).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('benefit-modal-input'), { target: { value: 'Transport' } });
    fireEvent.click(screen.getByTestId('benefit-modal-save'));
    expect(lastUpdate().settings.configDropdowns.benefitTypes).toEqual(['Food Card', 'Transport']);
  });

  it('renaming a family member moves their tag on personal info and credentials', () => {
    appData = {
      ...base(),
      personalInfo: [{ id: 'p1', name: 'Passport', value: 'X1', type: 'ID card', belongsTo: 'Spouse' }],
      credentials: [{ id: 'c1', name: 'Gmail', username: 'a@b.co', password: 'pw12345', type: 'Other', belongsTo: 'Spouse' }],
    } as AppData;
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-family'));
    expect(screen.getByTestId('family-cell-1')).toHaveTextContent('2 records tagged');
    fireEvent.click(screen.getByTestId('family-cell-1'));
    fireEvent.change(screen.getByTestId('family-modal-input'), { target: { value: 'Partner' } });
    fireEvent.click(screen.getByTestId('family-modal-save'));
    const u = lastUpdate();
    expect(u.settings.configDropdowns.familyMembers).toEqual(['Self', 'Partner']);
    expect(u.personalInfo[0].belongsTo).toBe('Partner');
    expect(u.credentials[0].belongsTo).toBe('Partner');
  });

  it('removing a family member warns about tagged records, keeps them, and the tag stays a filter chip', async () => {
    appData = { ...base(), personalInfo: [{ id: 'p1', name: 'Passport', value: 'X1', type: 'ID card', belongsTo: 'Spouse' }, { id: 'p2', name: 'Card', value: 'Y2', type: 'ID card', belongsTo: 'Self' }] } as AppData;
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-family'));
    fireEvent.click(screen.getByTestId('family-cell-1'));
    fireEvent.click(screen.getByTestId('family-modal-delete'));
    const btns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('none'); return el as HTMLElement; });
    expect(screen.getByText(/1 records are tagged with this name/)).toBeInTheDocument();
    fireEvent.click(within(btns).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(lastUpdate().settings.configDropdowns.familyMembers).toEqual(['Self']));
    expect(lastUpdate().personalInfo).toBeUndefined(); // the records are not touched
  });

  it('a tag whose family member was removed is still a person filter option and a form suggestion', async () => {
    const cfg = base().settings.configDropdowns;
    appData = {
      ...base(),
      settings: { ...base().settings, configDropdowns: { ...cfg, familyMembers: ['Self'] } },
      personalInfo: [{ id: 'p1', name: 'Passport', value: 'X1', type: 'ID card', belongsTo: 'Spouse' }, { id: 'p2', name: 'Card', value: 'Y2', type: 'ID card', belongsTo: 'Self' }],
    } as AppData;
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-personal'));
    fireEvent.click(screen.getByTestId('vault-filter'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Spouse' }));
    expect(screen.getByTestId('pi-card-p1')).toBeInTheDocument();
    expect(screen.queryByTestId('pi-card-p2')).toBeNull();
    fireEvent.click(screen.getByTestId('vault-filter'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'All' }));
    expect(screen.getByTestId('pi-card-p2')).toBeInTheDocument();
  });

  it('change PIN validates then calls the auth service', async () => {
    changePin.mockResolvedValue({ success: true });
    setup();
    fireEvent.click(screen.getByTestId('settings-tile-security'));
    fireEvent.change(screen.getByLabelText('Current PIN'), { target: { value: '1111' } });
    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '2222' } });
    fireEvent.change(screen.getByLabelText('Confirm PIN'), { target: { value: '3333' } });
    fireEvent.click(screen.getByTestId('pin-change'));
    expect(changePin).not.toHaveBeenCalled(); // mismatch
    fireEvent.change(screen.getByLabelText('Confirm PIN'), { target: { value: '2222' } });
    fireEvent.click(screen.getByTestId('pin-change'));
    await waitFor(() => expect(changePin).toHaveBeenCalledWith('1111', '2222'));
  });

  describe('erase everything', () => {
    const openErase = () => { setup(); fireEvent.click(screen.getByTestId('data-erase')); };
    const typeWord = (v: string) => fireEvent.change(screen.getByTestId('erase-input'), { target: { value: v } });

    it('lists what goes and what stays, and stays disabled until ERASE is typed exactly', () => {
      openErase();
      expect(within(screen.getByTestId('erase-will')).getAllByRole('listitem').length).toBeGreaterThanOrEqual(4);
      expect(within(screen.getByTestId('erase-will')).getByText(/PIN, recovery email and sign-in session on the server/)).toBeInTheDocument();
      expect(within(screen.getByTestId('erase-cannot')).getByText(/saved elsewhere/)).toBeInTheDocument();
      expect(screen.getByTestId('erase-confirm')).toBeDisabled();
      typeWord('erase');
      expect(screen.getByTestId('erase-confirm')).toBeDisabled();
      typeWord('ERASE');
      expect(screen.getByTestId('erase-confirm')).toBeEnabled();
    });

    it('Keep my data closes the dialog and wipes nothing', () => {
      openErase();
      typeWord('ERASE');
      fireEvent.click(screen.getByTestId('erase-keep'));
      expect(screen.queryByTestId('erase-modal')).toBeNull();
      expect(eraseAll).not.toHaveBeenCalled();
      expect(reloadApp).not.toHaveBeenCalled();
    });

    it('after the word it asks for the PIN, then wipes through the service layer, clears local storage and reloads', async () => {
      post.mockResolvedValue({});
      eraseAll.mockResolvedValue(undefined);
      localStorage.setItem('app.privacy', '{}');
      sessionStorage.setItem('auth_verified', 'true');
      openErase();
      typeWord('ERASE');
      fireEvent.click(screen.getByTestId('erase-confirm'));
      expect(eraseAll).not.toHaveBeenCalled();
      fireEvent.change(await screen.findByTestId('pin-verify-input'), { target: { value: '1234' } });
      fireEvent.click(screen.getByTestId('pin-verify-submit'));
      await waitFor(() => expect(reloadApp).toHaveBeenCalled());
      expect(post).toHaveBeenCalledWith('/auth/verify-pin', { pin: '1234' });
      expect(eraseAll).toHaveBeenCalledTimes(1);
      expect(eraseAll).toHaveBeenCalledWith('1234');
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
    });

    it('a wrong PIN wipes nothing', async () => {
      post.mockRejectedValueOnce(new Error('bad pin'));
      openErase();
      typeWord('ERASE');
      fireEvent.click(screen.getByTestId('erase-confirm'));
      fireEvent.change(await screen.findByTestId('pin-verify-input'), { target: { value: '0000' } });
      fireEvent.click(screen.getByTestId('pin-verify-submit'));
      await waitFor(() => expect(post).toHaveBeenCalled());
      expect(eraseAll).not.toHaveBeenCalled();
      expect(reloadApp).not.toHaveBeenCalled();
    });

    it('does not reload when the data could not be erased', async () => {
      post.mockResolvedValue({});
      eraseAll.mockRejectedValue(new Error('offline'));
      openErase();
      typeWord('ERASE');
      fireEvent.click(screen.getByTestId('erase-confirm'));
      fireEvent.change(await screen.findByTestId('pin-verify-input'), { target: { value: '1234' } });
      fireEvent.click(screen.getByTestId('pin-verify-submit'));
      await waitFor(() => expect(eraseAll).toHaveBeenCalled());
      expect(await screen.findByText(/Nothing was changed/)).toBeInTheDocument();
      expect(reloadApp).not.toHaveBeenCalled();
    });

    it('Export a backup first starts the backup export instead', () => {
      openErase();
      fireEvent.click(screen.getByTestId('erase-export-first'));
      expect(screen.queryByTestId('erase-modal')).toBeNull();
      expect(screen.getByTestId('pin-verify-modal')).toBeInTheDocument();
      expect(screen.getByTestId('backup-password-fields')).toBeInTheDocument();
    });
  });

  it('profile details are written to settings as the user types', () => {
    setup();
    fireEvent.click(screen.getByTestId('account-edit'));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    expect(lastUpdate().settings.email).toBe('a@b.co');
  });

  it('shares profile details by copying them when not on a device', async () => {
    setup();
    fireEvent.click(screen.getByTestId('account-edit'));
    fireEvent.click(screen.getByRole('button', { name: /Share Profile/ }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('Full Name: Asha')));
  });

  /** Export is one row that opens a sheet of formats (backup, PDF, share); pick one by its test id. */
  const pickExport = (optionId: string) => {
    fireEvent.click(screen.getByTestId('data-export-row'));
    fireEvent.click(screen.getByTestId(optionId));
  };
  function startExport(rowId: string) {
    post.mockResolvedValue({});
    setup();
    pickExport(rowId);
  }
  const enterPin = () => {
    fireEvent.change(screen.getByTestId('pin-verify-input'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('pin-verify-submit'));
  };
  const typePassword = (pw: string, confirm = pw) => {
    fireEvent.change(screen.getByTestId('backup-password'), { target: { value: pw } });
    fireEvent.change(screen.getByTestId('backup-password-confirm'), { target: { value: confirm } });
  };
  const saved = async () => {
    const { fileStorage } = await import('../../services/FileStorageService');
    return fileStorage.saveTextBackup as ReturnType<typeof vi.fn>;
  };

  it('a backup export asks for the PIN, encrypts with the chosen password and leaves credentials out by default', async () => {
    const save = await saved();
    startExport('data-export');
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByTestId('export-exclude-credentials')).toBeChecked();
    typePassword('a long password');
    enterPin();
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [text, filename, mime] = save.mock.calls[0];
    expect(filename).toMatch(/^olai-backup-\d{4}-\d{2}-\d{2}\.olaienc$/);
    expect(mime).toBe('application/octet-stream');
    expect(text).not.toContain('Passport');
    const c = classifyBackupText(text);
    expect(c.kind).toBe('encrypted');
    if (c.kind !== 'encrypted') return;
    const plain = JSON.parse(await decryptEnvelope(c.envelope, 'a long password')) as AppData;
    expect(plain.credentials).toEqual([]);
    expect(plain.personalInfo).toHaveLength(1);
  });

  it('a missing, short or mismatched password stops the export before the PIN is even checked', async () => {
    const save = await saved();
    startExport('data-export');
    enterPin();
    typePassword('short');
    enterPin();
    typePassword('long enough', 'different one');
    expect(screen.getByTestId('backup-password-issue')).toHaveTextContent('do not match');
    enterPin();
    await new Promise((r) => setTimeout(r, 20));
    expect(post).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('the plain export is an explicit opt-out and warns about it', async () => {
    const save = await saved();
    startExport('data-export');
    fireEvent.click(screen.getByTestId('backup-plain'));
    expect(screen.getByTestId('backup-plain-warning')).toBeInTheDocument();
    enterPin();
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [text, filename] = save.mock.calls[0];
    expect(filename).toMatch(/^olai-backup-.*\.json$/);
    expect((JSON.parse(text) as AppData).credentials).toEqual([]);
  });

  it('credentials are included only when the user unticks the option, and a wrong PIN exports nothing', async () => {
    const save = await saved();
    startExport('data-export');
    fireEvent.click(screen.getByTestId('backup-plain'));
    post.mockRejectedValueOnce(new Error('bad pin'));
    enterPin();
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(save).not.toHaveBeenCalled();

    // the modal stays open after a wrong PIN
    fireEvent.click(screen.getByTestId('export-exclude-credentials'));
    enterPin();
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect((JSON.parse(save.mock.calls[0][0]) as AppData).credentials).toHaveLength(1);
    // new exports carry the schema version and none of the secondary fields
    const exported = JSON.parse(save.mock.calls[0][0]) as AppData;
    expect(exported.settings.schemaVersion).toBe(2);
    expect(exported).not.toHaveProperty('indiaExpenses');
    expect(save.mock.calls[0][1]).toMatch(/^olai-backup-/);
  });

  const pickFile = (text: string, name: string) => fireEvent.change(screen.getByTestId('import-input'), { target: { files: [new File([text], name)] } });

  it('importing a backup made without credentials keeps the stored credentials', async () => {
    setup();
    pickFile(JSON.stringify({ personalInfo: [], credentials: [], settings: { appName: 'x' } }), 'b.json');
    fireEvent.click(await screen.findByTestId('backup-import-confirm'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect('credentials' in lastUpdate()).toBe(false);
  });

  it('importing an old two-region backup converts the secondary list to euro expenses and never writes the legacy fields', async () => {
    setup();
    pickFile(JSON.stringify({
      expenses: [{ name: 'Rent', amounts: { default: 1000 }, source: 'salary' }],
      indiaExpenses: [{ name: 'Temple', amount: 900, source: 'salary' }],
      settings: { appName: 'x', eurToInrRate: 90, baseCurrencyCode: 'EUR', secondaryCurrencyCode: 'INR', displayCurrency: 'INR' },
    }), 'old.json');
    fireEvent.click(await screen.findByTestId('backup-import-confirm'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const u = lastUpdate();
    expect(u.indiaExpenses).toEqual([]);
    expect(u.expenses.map((e: { name: string; amounts: { default: number } }) => [e.name, e.amounts.default])).toEqual([['Rent', 1000], ['Temple', 10]]);
    expect(u.settings).toMatchObject({ baseCurrencyCode: 'EUR', displayCurrency: 'EUR', schemaVersion: 2 });
    expect(u.settings).not.toHaveProperty('eurToInrRate');
  });

  it('an old backup that only holds a secondary list is merged into the expenses already stored', async () => {
    appData = { ...base(), expenses: [{ name: 'Rent', amounts: { default: 1000 }, source: 'salary' }] } as AppData;
    setup();
    pickFile(JSON.stringify({ indiaExpenses: [{ name: 'Rent', amount: 90, source: 'salary' }], settings: { appName: 'x', eurToInrRate: 90, secondaryCurrencyCode: 'INR' } }), 'old.json');
    fireEvent.click(await screen.findByTestId('backup-import-confirm'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    const u = lastUpdate();
    expect(u.indiaExpenses).toEqual([]);
    expect(u.expenses).toHaveLength(1);
    expect(u.expenses[0]).toMatchObject({ name: 'Rent', amounts: { default: 1001 } });
  });

  it('an encrypted backup asks for its password, rejects a wrong one with a clear message, then imports', async () => {
    const env = await encryptText(JSON.stringify({ personalInfo: [{ id: 'z', name: 'Visa', value: '1', type: 'Other', belongsTo: 'Self' }], credentials: [], settings: { appName: 'x' } }), 'right password');
    setup();
    pickFile(JSON.stringify(env), 'olai-backup.olaienc');
    const input = await screen.findByTestId('import-password-input');
    expect(updateData).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'wrong password' } });
    fireEvent.click(screen.getByTestId('import-password-submit'));
    expect(await screen.findByTestId('import-password-error')).toHaveTextContent('Wrong password');
    expect(updateData).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('import-password-input'), { target: { value: 'right password' } });
    fireEvent.click(screen.getByTestId('import-password-submit'));
    const modal = await screen.findByTestId('backup-import-modal');
    expect(within(modal).queryByTestId('backup-import-unencrypted')).toBeNull();
    expect(updateData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('backup-import-confirm'));
    await waitFor(() => expect(updateData).toHaveBeenCalled());
    expect(lastUpdate().personalInfo[0].name).toBe('Visa');
    await waitFor(() => expect(screen.queryByTestId('import-password-modal')).toBeNull());
  });

  it('a file that is neither JSON nor encrypted is refused', async () => {
    setup();
    pickFile('this is not a backup', 'x.json');
    expect(await screen.findByText(/Invalid backup file/)).toBeInTheDocument();
    expect(updateData).not.toHaveBeenCalled();
  });

  describe('hardened import', () => {
    it('shows what is inside, that it replaces the data, and warns when the file is not encrypted; nothing changes until confirmed', async () => {
      setup();
      pickFile(JSON.stringify({ personalInfo: [{ id: 'a' }, { id: 'b' }], notes: [{ title: 'n' }], evil: { x: 1 } }), 'b.json');
      const modal = await screen.findByTestId('backup-import-modal');
      expect(modal).toHaveTextContent(/replaces your current data/i);
      expect(within(modal).getByTestId('backup-import-unencrypted')).toBeInTheDocument();
      expect(within(modal).getByTestId('backup-import-personalInfo')).toHaveTextContent('2 items');
      expect(within(modal).getByTestId('backup-import-notes')).toHaveTextContent('1 items');
      expect(updateData).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('backup-import-cancel'));
      expect(updateData).not.toHaveBeenCalled();
      expect(screen.queryByTestId('backup-import-modal')).toBeNull();
    });

    it('offers a backup of the current data first and imports nothing', async () => {
      setup();
      pickFile(JSON.stringify({ notes: [{ title: 'n' }] }), 'b.json');
      fireEvent.click(await screen.findByTestId('backup-import-backup-first'));
      expect(screen.queryByTestId('backup-import-modal')).toBeNull();
      expect(screen.getByTestId('backup-password-fields')).toBeInTheDocument();
      expect(updateData).not.toHaveBeenCalled();
    });

    it('whitelists a hostile backup: unknown keys, garbage months and non-string text never reach updateData', async () => {
      setup();
      pickFile(JSON.stringify({
        __proto__: { polluted: true }, evil: 'x', notes: 'not-an-array',
        savingsGoals: [{ id: 'g', title: { evil: 1 }, targetAmount: 'x', monthlyPlan: [{ month: 'garbage' }], steps: 'x', importedFrom: 'attacker' }],
      }), 'h.json');
      fireEvent.click(await screen.findByTestId('backup-import-confirm'));
      await waitFor(() => expect(updateData).toHaveBeenCalled());
      const sent = lastUpdate();
      expect(Object.keys(sent)).toEqual(['savingsGoals']);
      expect(sent.savingsGoals[0]).toMatchObject({ title: '', targetAmount: 0, monthlyPlan: [], steps: [] });
      expect(sent.savingsGoals[0].importedFrom).toBe('attacker');
    });

    it('refuses an object with nothing usable', async () => {
      setup();
      pickFile(JSON.stringify({ evil: 1 }), 'h.json');
      expect(await screen.findByText(/Invalid backup file/)).toBeInTheDocument();
      expect(screen.queryByTestId('backup-import-modal')).toBeNull();
    });

    it('rejects a file over 20 MB before reading it', async () => {
      setup();
      const big = new File(['x'], 'big.json');
      Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 });
      fireEvent.change(screen.getByTestId('import-input'), { target: { files: [big] } });
      expect(await screen.findByText(/too large to import/i)).toBeInTheDocument();
      expect(screen.queryByTestId('backup-import-modal')).toBeNull();
      expect(updateData).not.toHaveBeenCalled();
    });

    it('shows an error toast and keeps going when the import write fails', async () => {
      updateData.mockRejectedValueOnce(new Error('disk full'));
      setup();
      pickFile(JSON.stringify({ notes: [{ title: 'n' }] }), 'b.json');
      fireEvent.click(await screen.findByTestId('backup-import-confirm'));
      expect(await screen.findByText(/import failed/i)).toBeInTheDocument();
    });

    it('a failing share merge shows an error toast instead of throwing', async () => {
      updateData.mockRejectedValueOnce(new Error('disk full'));
      setup();
      pickFile(JSON.stringify({ kind: SHARE_KIND, v: 1, from: 'P', items: { notes: [{ title: 'n' }] } }), 's.json');
      fireEvent.click(await screen.findByTestId('share-preview-confirm'));
      expect(await screen.findByText(/import failed/i)).toBeInTheDocument();
    });
  });

  describe('full PDF export', () => {
    it('asks for the PIN first and only then builds the PDF; a wrong PIN builds nothing', async () => {
      const { saveJsPdfDoc } = await import('../../utils/pdfExport');
      post.mockRejectedValueOnce(new Error('bad pin'));
      setup();
      pickExport('data-pdf');
      expect(screen.getByTestId('pin-verify-modal')).toBeInTheDocument();
      expect(saveJsPdfDoc).not.toHaveBeenCalled();
      enterPin();
      await waitFor(() => expect(post).toHaveBeenCalled());
      expect(saveJsPdfDoc).not.toHaveBeenCalled();
      // Let the rejected verification settle before the second attempt, so it is not swallowed under load.
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
      post.mockResolvedValueOnce({});
      enterPin();
      await waitFor(() => expect(saveJsPdfDoc).toHaveBeenCalled(), { timeout: 5000 });
    });
  });

  describe('demo mode', () => {
    it.each(['data-export', 'data-pdf', 'data-share', 'data-erase'])('%s is blocked with a message and opens nothing', async (id) => {
      demo = true;
      setup();
      if (id === 'data-erase') fireEvent.click(screen.getByTestId(id)); else pickExport(id);
      expect(await screen.findByText(/Turn off demo mode first/)).toBeInTheDocument();
      expect(screen.queryByTestId('pin-verify-modal')).toBeNull();
      expect(screen.queryByTestId('erase-modal')).toBeNull();
      expect(screen.queryByTestId('share-modal')).toBeNull();
    });

    it('import is blocked: nothing is read or imported', async () => {
      demo = true;
      setup();
      pickFile(JSON.stringify({ notes: [{ title: 'n' }] }), 'b.json');
      expect(await screen.findByText(/Turn off demo mode first/)).toBeInTheDocument();
      expect(screen.queryByTestId('backup-import-modal')).toBeNull();
      expect(updateData).not.toHaveBeenCalled();
    });
  });

  describe('erase on a phone', () => {
    it('a wipe that returns false is a failure: no reload, and the message says so', async () => {
      native = true;
      verifyPinLocal.mockResolvedValue(true);
      eraseAllData.mockResolvedValue(false);
      setup();
      fireEvent.click(screen.getByTestId('data-erase'));
      expect(within(screen.getByTestId('erase-will')).getByText(/app folder/)).toBeInTheDocument();
      fireEvent.change(screen.getByTestId('erase-input'), { target: { value: 'ERASE' } });
      fireEvent.click(screen.getByTestId('erase-confirm'));
      fireEvent.change(await screen.findByTestId('pin-verify-input'), { target: { value: '1234' } });
      fireEvent.click(screen.getByTestId('pin-verify-submit'));
      await waitFor(() => expect(eraseAllData).toHaveBeenCalled());
      expect(await screen.findByText(/Could not erase/)).toBeInTheDocument();
      expect(reloadApp).not.toHaveBeenCalled();
    });

    it('names what remained when the wipe reports it', async () => {
      native = true;
      verifyPinLocal.mockResolvedValue(true);
      eraseAllData.mockRejectedValue(Object.assign(new Error('partial'), { remaining: ['files'] }));
      setup();
      fireEvent.click(screen.getByTestId('data-erase'));
      fireEvent.change(screen.getByTestId('erase-input'), { target: { value: 'ERASE' } });
      fireEvent.click(screen.getByTestId('erase-confirm'));
      fireEvent.change(await screen.findByTestId('pin-verify-input'), { target: { value: '1234' } });
      fireEvent.click(screen.getByTestId('pin-verify-submit'));
      expect(await screen.findByText(/Still there: files/)).toBeInTheDocument();
      expect(reloadApp).not.toHaveBeenCalled();
    });
  });

  describe('share with family', () => {
    beforeEach(() => {
      appData = {
        ...base(),
        todos: [{ id: 't1', name: 'Buy gift', priority: 'high', status: 'yet to start', isAppointment: false }, { id: 'a1', name: 'Dentist', priority: 'low', status: 'yet to start', isAppointment: true, appointmentDate: '2031-06-01' }],
        notes: [{ id: 'n1', title: 'Wi-Fi', content: 'x', category: 'Home', createdAt: '', updatedAt: '', isPinned: false }],
        savingsGoals: [], expenses: [], expensePeriods: [],
      } as unknown as AppData;
    });

    it('shows counts, disables empty categories and writes only the picked ones (never credentials), optionally encrypted', async () => {
      const save = await saved();
      post.mockResolvedValue({});
      setup();
      pickExport('data-share');
      expect(screen.queryByTestId('share-modal')).toBeNull();
      enterPin();
      await screen.findByTestId('share-modal');
      expect(screen.getByTestId('share-count-todos')).toHaveTextContent('1 items');
      expect(screen.getByTestId('share-count-notes')).toHaveTextContent('1 items');
      expect(screen.getByTestId('share-cat-savings')).toBeDisabled();
      expect(screen.getByTestId('share-from')).toHaveValue('Asha');
      fireEvent.click(screen.getByTestId('share-cat-notes'));

      typePassword('family secret');
      fireEvent.click(screen.getByTestId('share-create'));
      await waitFor(() => expect(save).toHaveBeenCalled());
      const [text, filename] = save.mock.calls[0];
      expect(filename).toMatch(/^olai-share-.*\.olaienc$/);
      const c = classifyBackupText(text);
      expect(c.kind).toBe('encrypted');
      if (c.kind !== 'encrypted') return;
      const bundle = JSON.parse(await decryptEnvelope(c.envelope, 'family secret'));
      expect(bundle.kind).toBe(SHARE_KIND);
      expect(bundle.from).toBe('Asha');
      expect(Object.keys(bundle.items).sort()).toEqual(['calendar', 'todos']);
      expect(JSON.stringify(bundle)).not.toContain('hunter2');
    });

    it('a wrong PIN opens no share picker', async () => {
      post.mockRejectedValueOnce(new Error('bad pin'));
      setup();
      pickExport('data-share');
      enterPin();
      await waitFor(() => expect(post).toHaveBeenCalled());
      expect(screen.queryByTestId('share-modal')).toBeNull();
    });

    it('cannot create an empty share', async () => {
      post.mockResolvedValue({});
      setup();
      pickExport('data-share');
      enterPin();
      await screen.findByTestId('share-modal');
      ['calendar', 'todos', 'notes'].forEach((k) => fireEvent.click(screen.getByTestId(`share-cat-${k}`)));
      expect(screen.getByTestId('share-create')).toBeDisabled();
    });

    it('a received share is previewed, then merged as new items without touching the existing ones', async () => {
      setup();
      const share = { kind: SHARE_KIND, v: 1, from: 'Priya', createdAt: '2031-01-01T00:00:00.000Z', items: { todos: [{ id: 't1', name: 'Buy gift', priority: 'low', status: 'done', isAppointment: false }], notes: [{ id: 'n1', title: 'Wi-Fi', content: 'y', category: 'Home', createdAt: '', updatedAt: '', isPinned: true }] } };
      pickFile(JSON.stringify(share), 'olai-share.json');
      const preview = await screen.findByTestId('share-preview-modal');
      expect(preview).toHaveTextContent('Priya');
      expect(within(preview).getByTestId('share-preview-todos')).toHaveTextContent('1 items');
      expect(updateData).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTestId('share-preview-confirm'));
      await waitFor(() => expect(updateData).toHaveBeenCalled());
      const patch = lastUpdate();
      expect(Object.keys(patch).sort()).toEqual(['notes', 'todos']);
      expect(patch.todos).toHaveLength(3);
      expect(patch.todos[0].id).toBe('t1');
      expect(patch.todos[2]).toMatchObject({ name: 'Buy gift', importedFrom: 'Priya' });
      expect(patch.todos[2].id).not.toBe('t1');
      expect(patch.notes).toHaveLength(2);
      expect(patch.notes[1].isPinned).toBe(false);
      expect('credentials' in patch).toBe(false);
    });

    it('an unreadable share is refused and cancelling the preview changes nothing', async () => {
      setup();
      pickFile(JSON.stringify({ kind: SHARE_KIND, v: 99, items: {} }), 'x.json');
      expect(await screen.findByText(/share file is not valid/i)).toBeInTheDocument();
      pickFile(JSON.stringify({ kind: SHARE_KIND, v: 1, from: 'P', items: { notes: [{ title: 'n' }] } }), 'y.json');
      await screen.findByTestId('share-preview-modal');
      fireEvent.click(within(screen.getByTestId('share-preview-modal')).getByRole('button', { name: /cancel/i }));
      expect(updateData).not.toHaveBeenCalled();
    });
  });
});
