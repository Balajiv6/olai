import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { App } from 'antd';
import '../../i18n';
import DocumentsView from './DocumentsView';
import { DocVault, type DocVaultOptions } from '../../utils/docVault/docVault';
import { MemoryVaultStorage } from '../../utils/docVault/memoryStorage';

const PW = 'documents pass 1';
const enc = new TextEncoder();

async function makeVault(state: 'absent' | 'locked' | 'unlocked', opts: DocVaultOptions = {}) {
  const vault = new DocVault(new MemoryVaultStorage(), { iterations: 1_000, ...opts });
  if (state !== 'absent') {
    await vault.create(PW);
    if (state === 'locked') vault.lock();
  }
  return vault;
}

const exporter = vi.fn().mockResolvedValue(undefined);
const renderView = (vault: DocVault | null, demo = false) => render(<App><DocumentsView vault={vault} demo={demo} exporter={exporter} /></App>);

function pickFiles(input: HTMLElement, files: { name: string; type: string; bytes: Uint8Array }[]) {
  const list = files.map((f) => {
    const file = new File([f.bytes as BlobPart], f.name, { type: f.type });
    Object.defineProperty(file, 'arrayBuffer', { value: async () => f.bytes.buffer.slice(0) });
    return file;
  });
  fireEvent.change(input, { target: { files: list } });
}

const rowByName = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement;

describe('DocumentsView', () => {
  beforeEach(() => {
    exporter.mockClear();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() });
  });
  afterEach(() => { vi.useRealTimers(); });

  it('shows a spinner until a vault is ready', () => {
    renderView(null);
    expect(screen.getByTestId('documents-page').querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('first use: checks the password rules, then creates an empty unlocked vault', async () => {
    const vault = await makeVault('absent');
    renderView(vault);
    await screen.findByTestId('dv-setup');
    expect(screen.getByText(/not included in the normal data backup/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('dv-setup-password'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('dv-setup-create'));
    expect(screen.getByTestId('dv-setup-problem')).toHaveTextContent('at least 8');
    fireEvent.change(screen.getByTestId('dv-setup-password'), { target: { value: '12345678' } });
    expect(screen.getByTestId('dv-setup-problem')).toHaveTextContent('digits only');
    fireEvent.change(screen.getByTestId('dv-setup-password'), { target: { value: 'Strong pass 2026!' } });
    expect(screen.getByTestId('dv-strength')).toHaveTextContent('strong');
    expect(screen.getByTestId('dv-setup-problem')).toHaveTextContent('do not match');
    fireEvent.change(screen.getByTestId('dv-setup-confirm'), { target: { value: 'Strong pass 2026!' } });
    fireEvent.click(screen.getByTestId('dv-setup-create'));
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(vault.isUnlocked()).toBe(true);
  });

  it('unlock: a wrong password shows an error and clears the field; the right one opens the list', async () => {
    const vault = await makeVault('locked');
    renderView(vault);
    const input = await screen.findByTestId('dv-unlock-password');
    fireEvent.change(input, { target: { value: 'wrong password' } });
    fireEvent.click(screen.getByTestId('dv-unlock-submit'));
    expect(await screen.findByTestId('dv-unlock-error')).toHaveTextContent('Wrong password.');
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: PW } });
    fireEvent.click(screen.getByTestId('dv-unlock-submit'));
    expect(await screen.findByTestId('dv-storage')).toHaveTextContent('Storage used: 0 B in 0 files');
  });

  it('unlock: shows the back-off countdown when rate limited', async () => {
    const vault = await makeVault('locked');
    for (let i = 0; i < 5; i++) await vault.unlock('bad password').catch(() => undefined);
    renderView(vault);
    expect(await screen.findByTestId('dv-rate-limited')).toHaveTextContent('Too many wrong attempts');
    expect(screen.getByTestId('dv-unlock-submit')).toBeDisabled();
  });

  it('creates folders, opens them and walks back with the breadcrumb', async () => {
    const vault = await makeVault('unlocked');
    renderView(vault);
    fireEvent.click(await screen.findByTestId('dv-add'));
    fireEvent.click(screen.getByTestId('dv-add-folder'));
    fireEvent.change(screen.getByTestId('dv-name-input'), { target: { value: 'Bank' } });
    fireEvent.click(screen.getByTestId('dv-name-save'));
    const row = await rowByName('Bank');
    expect(row).toHaveTextContent('Folders: 0, files: 0');

    // Same name again: inline error, sheet stays open.
    fireEvent.click(screen.getByTestId('dv-add'));
    fireEvent.click(screen.getByTestId('dv-add-folder'));
    fireEvent.change(screen.getByTestId('dv-name-input'), { target: { value: 'bank' } });
    fireEvent.click(screen.getByTestId('dv-name-save'));
    expect(await screen.findByTestId('dv-name-error')).toHaveTextContent('already exists');
    fireEvent.click(screen.getByTestId('dv-name-sheet-close'));

    fireEvent.click(within(row).getAllByRole('button')[0]);
    const crumbs = await screen.findByTestId('dv-crumbs');
    expect(within(crumbs).getByText('Bank')).toHaveAttribute('aria-current', 'location');
    fireEvent.click(within(crumbs).getByRole('button'));
    expect(await rowByName('Bank')).toBeInTheDocument();
  });

  it('adds files (refusing oversize ones), previews an image and revokes the URL on close', async () => {
    const vault = await makeVault('unlocked', { maxFileBytes: 50 });
    renderView(vault);
    fireEvent.click(await screen.findByTestId('dv-add'));
    pickFiles(screen.getByTestId('dv-input-files'), [
      { name: 'photo.png', type: 'image/png', bytes: new Uint8Array([137, 80, 78, 71]) },
      { name: 'huge.pdf', type: 'application/pdf', bytes: new Uint8Array(51) },
    ]);
    expect(await screen.findByText(/"huge.pdf" is larger than/)).toBeInTheDocument();
    const row = await rowByName('photo.png');
    expect(vault.getIndex().files).toHaveLength(1);

    fireEvent.click(within(row).getAllByRole('button')[0]);
    const img = await screen.findByTestId('dv-preview-img');
    expect(img).toHaveAttribute('src', 'blob:preview');
    fireEvent.click(screen.getByTestId('dv-preview-close'));
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview'));
  });

  it('previews a PDF in a frame, and shows an integrity error for a tampered file', async () => {
    const storage = new MemoryVaultStorage();
    const vault = new DocVault(storage, { iterations: 1_000 });
    await vault.create(PW);
    await vault.addFile(null, { name: 'deed.pdf', mime: 'application/pdf', bytes: enc.encode('%PDF-1.7') });
    const bad = await vault.addFile(null, { name: 'broken.png', mime: 'image/png', bytes: new Uint8Array([1, 2, 3]) });
    storage.items.get(bad.blobKey)![30] ^= 1;
    renderView(vault);
    fireEvent.click(within(await rowByName('deed.pdf')).getAllByRole('button')[0]);
    expect(await screen.findByTestId('dv-preview-pdf')).toHaveAttribute('src', 'blob:preview');
    fireEvent.click(screen.getByTestId('dv-preview-close'));
    fireEvent.click(within(await rowByName('broken.png')).getAllByRole('button')[0]);
    expect(await screen.findByTestId('dv-preview-error')).toHaveTextContent('integrity check');
    expect(screen.queryByTestId('dv-preview-img')).toBeNull();
  });

  it('other types: no preview, export asks first and warns the copy is not encrypted', async () => {
    const vault = await makeVault('unlocked');
    await vault.addFile(null, { name: 'notes.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: enc.encode('docx') });
    renderView(vault);
    fireEvent.click(within(await rowByName('notes.docx')).getAllByRole('button')[0]);
    expect(await screen.findByTestId('dv-preview-none')).toBeInTheDocument();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('dv-preview-export'));
    expect(await screen.findByText(/NOT encrypted/)).toBeInTheDocument();
    expect(exporter).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('dv-export-ok'));
    await waitFor(() => expect(exporter).toHaveBeenCalledTimes(1));
    const [bytes, name, mime] = exporter.mock.calls[0];
    expect(new TextDecoder().decode(bytes)).toBe('docx');
    expect(name).toBe('notes.docx');
    expect(mime).toContain('wordprocessingml');
  });

  it('row actions: rename, move into a folder and delete with confirmation', async () => {
    const vault = await makeVault('unlocked');
    const target = await vault.createFolder(null, 'Target');
    await vault.addFile(null, { name: 'a.txt', mime: 'text/plain', bytes: enc.encode('x') });
    renderView(vault);

    fireEvent.click(await screen.findByLabelText('More actions for a.txt'));
    fireEvent.click(screen.getByTestId('dv-act-rename'));
    const input = screen.getByTestId('dv-name-input');
    expect(input).toHaveValue('a.txt');
    fireEvent.change(input, { target: { value: 'b.txt' } });
    fireEvent.click(screen.getByTestId('dv-name-save'));
    await screen.findByText('b.txt');

    fireEvent.click(screen.getByLabelText('More actions for b.txt'));
    fireEvent.click(screen.getByTestId('dv-act-move'));
    expect(screen.getByTestId('dv-move-here')).toBeDisabled(); // already here
    fireEvent.click(within(screen.getByTestId('dv-move-sheet')).getByText('Target'));
    fireEvent.click(screen.getByTestId('dv-move-here'));
    await waitFor(() => expect(vault.getIndex().files[0].parentId).toBe(target.id));

    fireEvent.click(screen.getByLabelText('More actions for Target'));
    fireEvent.click(screen.getByTestId('dv-act-delete'));
    expect(screen.getByTestId('dv-delete')).toHaveTextContent('folders: 0, files: 1');
    fireEvent.click(screen.getByTestId('dv-delete-ok'));
    await waitFor(() => expect(vault.getIndex().folders).toHaveLength(0));
    expect(vault.getIndex().files).toHaveLength(0);
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
  });

  it('a folder cannot be offered as a move target for itself', async () => {
    const vault = await makeVault('unlocked');
    await vault.createFolder(null, 'Solo');
    renderView(vault);
    fireEvent.click(await screen.findByLabelText('More actions for Solo'));
    fireEvent.click(screen.getByTestId('dv-act-move'));
    const sheet = screen.getByTestId('dv-move-sheet');
    expect(within(sheet).queryByTestId('dv-move-folder')).toBeNull();
    expect(within(sheet).getByText('No folders here.')).toBeInTheDocument();
  });

  it('long press opens the actions without opening the item', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const vault = await makeVault('unlocked');
    await vault.createFolder(null, 'Held');
    renderView(vault);
    const btn = within(await rowByName('Held')).getAllByRole('button')[0];
    fireEvent.pointerDown(btn);
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.pointerUp(btn);
    fireEvent.click(btn);
    expect(screen.getByTestId('dv-actions-sheet')).toBeInTheDocument();
    expect(screen.queryByTestId('dv-crumbs')).toHaveTextContent('Documents');
    expect(screen.getByTestId('dv-crumbs')).not.toHaveTextContent('Held');
    fireEvent.click(screen.getByTestId('dv-act-open'));
    await waitFor(() => expect(screen.getByTestId('dv-crumbs')).toHaveTextContent('Held'));
  });

  it('search finds items anywhere, shows where they are, and sorts', async () => {
    const vault = await makeVault('unlocked');
    const deep = await vault.createFolder(null, 'Home');
    await vault.addFile(deep.id, { name: 'lease.pdf', mime: 'application/pdf', bytes: new Uint8Array(30) });
    await vault.addFile(null, { name: 'a-small.txt', mime: 'text/plain', bytes: new Uint8Array(1) });
    await vault.addFile(null, { name: 'z-big.txt', mime: 'text/plain', bytes: new Uint8Array(90) });
    renderView(vault);
    await screen.findByText('Home');
    const names = () => screen.getAllByTestId('dv-file').map((r) => within(r).getAllByRole('button')[0].querySelector('.dv-row__name')!.textContent);
    expect(names()).toEqual(['a-small.txt', 'z-big.txt']);
    fireEvent.click(screen.getByTestId('dv-sort-size'));
    expect(names()).toEqual(['z-big.txt', 'a-small.txt']);
    fireEvent.change(screen.getByTestId('dv-search'), { target: { value: 'LEASE' } });
    const hit = await rowByName('lease.pdf');
    expect(hit).toHaveTextContent('Home ·');
    expect(screen.queryByTestId('dv-crumbs')).toBeNull();
    fireEvent.change(screen.getByTestId('dv-search'), { target: { value: 'nothing-like-this' } });
    expect(screen.getByTestId('dv-no-results')).toBeInTheDocument();
  });

  it('lock now, background and leaving the screen all forget the key', async () => {
    const vault = await makeVault('unlocked');
    const { unmount } = renderView(vault);
    fireEvent.click(await screen.findByTestId('dv-lock'));
    expect(await screen.findByTestId('dv-unlock')).toBeInTheDocument();
    expect(vault.isUnlocked()).toBe(false);

    await act(async () => { await vault.unlock(PW); });
    await screen.findByTestId('dv-storage');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    fireEvent(document, new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    expect(await screen.findByTestId('dv-unlock')).toBeInTheDocument();

    await act(async () => { await vault.unlock(PW); });
    unmount();
    expect(vault.isUnlocked()).toBe(false);
  });

  it('a file picker in progress does not lock on the background event', async () => {
    const vault = await makeVault('unlocked');
    renderView(vault);
    fireEvent.click(await screen.findByTestId('dv-add'));
    const input = screen.getByTestId('dv-input-camera');
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByTestId('dv-add-photo'));
    expect(click).toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    fireEvent(document, new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    expect(vault.isUnlocked()).toBe(true);
  });

  it('auto-locks after the idle time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const vault = await makeVault('unlocked', { idleMs: 10_000 });
    renderView(vault);
    await screen.findByTestId('dv-storage');
    await act(async () => { vi.advanceTimersByTime(15_000); });
    expect(await screen.findByTestId('dv-unlock')).toBeInTheDocument();
  });

  it('settings: change password, then erase everything with the typed word', async () => {
    const vault = await makeVault('unlocked');
    renderView(vault);
    fireEvent.click(await screen.findByTestId('dv-settings-open'));
    expect(screen.getByTestId('dv-settings')).toHaveTextContent('lock after 2 minutes');
    fireEvent.change(screen.getByTestId('dv-change-current'), { target: { value: 'not it at all' } });
    fireEvent.change(screen.getByTestId('dv-change-new'), { target: { value: 'next password 9' } });
    fireEvent.change(screen.getByTestId('dv-change-confirm'), { target: { value: 'next password 9' } });
    fireEvent.click(screen.getByTestId('dv-change-submit'));
    expect(await screen.findByTestId('dv-change-error')).toHaveTextContent('Wrong password.');
    fireEvent.change(screen.getByTestId('dv-change-current'), { target: { value: PW } });
    fireEvent.click(screen.getByTestId('dv-change-submit'));
    expect(await screen.findByTestId('dv-change-done')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('dv-erase-open'));
    const confirm = screen.getByTestId('dv-erase-confirm');
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId('dv-erase-input'), { target: { value: 'erase' } });
    fireEvent.click(confirm);
    expect(await screen.findByTestId('dv-setup')).toBeInTheDocument();
    expect(await vault.status()).toBe('absent');
  });

  it('forgot password: erase is reachable from the lock screen', async () => {
    const vault = await makeVault('locked');
    renderView(vault);
    fireEvent.click(await screen.findByTestId('dv-forgot'));
    fireEvent.change(screen.getByTestId('dv-erase-input'), { target: { value: 'ERASE' } });
    fireEvent.click(screen.getByTestId('dv-erase-confirm'));
    expect(await screen.findByTestId('dv-setup')).toBeInTheDocument();
  });

  it('demo mode: sample banner, no lock or settings, never auto-locks', async () => {
    const vault = await makeVault('unlocked');
    renderView(vault, true);
    expect(await screen.findByTestId('dv-demo')).toBeInTheDocument();
    expect(screen.queryByTestId('dv-lock')).toBeNull();
    expect(screen.queryByTestId('dv-settings-open')).toBeNull();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    fireEvent(document, new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    expect(vault.isUnlocked()).toBe(true);
  });

  it('shows an error when the storage cannot be used', async () => {
    const storage = new MemoryVaultStorage();
    vi.spyOn(storage, 'read').mockRejectedValue(new Error('no storage'));
    renderView(new DocVault(storage, { iterations: 1_000 }));
    expect(await screen.findByTestId('error-state')).toHaveTextContent('Encrypted storage is not available');
  });
});
