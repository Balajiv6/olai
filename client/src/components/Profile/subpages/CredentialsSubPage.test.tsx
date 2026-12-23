import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { App } from 'antd';
import '../../../i18n';
import CredentialsSubPage, { primarySecret } from './CredentialsSubPage';
import { REVEAL_MS } from '../useReveal';
import type { CredentialItem } from '../../../types';

vi.mock('../../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

const login: CredentialItem = { id: 'g1', name: 'Gmail', username: 'me@example.com', password: 'hunter2', type: 'WIFI', belongsTo: 'Self' };
const card: CredentialItem = { id: 'c1', name: 'Visa', username: '', password: '', type: 'Debit Card', belongsTo: 'Self', cardNumber: '4111111111111234', expiryDate: '12/30', cvv: '123', pin: '4321' };

function setup(over: Partial<React.ComponentProps<typeof CredentialsSubPage>> = {}) {
  const props = {
    items: [login, card], types: ['WIFI', 'Debit Card', 'Other'], owners: ['Self'], pinVerified: true,
    requestPin: vi.fn(), onItemsChange: vi.fn(), onPdf: vi.fn(), onBack: vi.fn(), ...over,
  };
  render(<App><CredentialsSubPage {...props} /></App>);
  return props;
}

describe('CredentialsSubPage', () => {
  beforeEach(() => { Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } }); });
  afterEach(() => { vi.useRealTimers(); });

  it('lists credentials as cards with passwords masked (no table)', () => {
    setup();
    expect(document.querySelector('table')).toBeNull();
    expect(screen.getByTestId('cred-card-g1')).toBeInTheDocument();
    expect(screen.getByTestId('cred-secret-g1-Pass')).toHaveTextContent('••••••••');
    expect(screen.queryByText('hunter2')).toBeNull();
    expect(screen.getByTestId('cred-secret-c1-Card')).toHaveTextContent('•••• •••• •••• 1234');
    expect(screen.queryByText('4111111111111234')).toBeNull();
  });

  it('reveals the secret and hides it again after 10 seconds', () => {
    vi.useFakeTimers();
    setup();
    fireEvent.click(screen.getByTestId('cred-reveal-g1'));
    expect(screen.getByTestId('cred-secret-g1-Pass')).toHaveTextContent('hunter2');
    expect(screen.getByTestId('cred-reveal-g1')).toHaveAttribute('aria-pressed', 'true');
    act(() => { vi.advanceTimersByTime(REVEAL_MS + 10); });
    expect(screen.getByTestId('cred-secret-g1-Pass')).toHaveTextContent('••••••••');
  });

  it('asks for the PIN instead of revealing or copying when not verified', () => {
    const p = setup({ pinVerified: false });
    fireEvent.click(screen.getByTestId('cred-reveal-g1'));
    fireEvent.click(screen.getByTestId('cred-copy-g1'));
    expect(p.requestPin).toHaveBeenCalledTimes(2);
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
    expect(screen.getByTestId('cred-secret-g1-Pass')).toHaveTextContent('••••••••');
    fireEvent.click(screen.getByTestId('cred-verify'));
    expect(p.requestPin).toHaveBeenCalledTimes(3);
  });

  it('copies the password (or card number) to the clipboard and confirms', async () => {
    setup();
    fireEvent.click(screen.getByTestId('cred-copy-g1'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('hunter2'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('cred-copy-c1'));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('4111111111111234'));
  });

  it('shows an error toast when the clipboard is unavailable', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } });
    setup();
    fireEvent.click(screen.getByTestId('cred-copy-g1'));
    expect(await screen.findByText('Could not copy')).toBeInTheDocument();
  });

  it('primarySecret picks password for logins and card number for cards', () => {
    expect(primarySecret(login)).toBe('hunter2');
    expect(primarySecret(card)).toBe('4111111111111234');
    expect(primarySecret({ ...login, password: '' })).toBe('');
  });

  it('adds a login through the pop-up form with validation', async () => {
    const p = setup({ items: [] });
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vault-add'));
    expect(screen.getByTestId('cred-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('cred-save')); // no name
    expect(p.onItemsChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'Netflix' } });
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('cred-save')); // no password
    expect(p.onItemsChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw12345' } });
    fireEvent.click(screen.getByTestId('cred-save'));
    expect(p.onItemsChange).toHaveBeenCalledTimes(1);
    const saved = p.onItemsChange.mock.calls[0][0] as CredentialItem[];
    expect(saved[0]).toMatchObject({ name: 'Netflix', username: 'user@example.com', password: 'pw12345', pin: '' });
    expect(saved[0].id).toBeTruthy();
  });

  it('edits by tapping a card, normalises by type, and deletes with confirmation', async () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('cred-card-g1'));
    expect(screen.getByTestId('cred-modal')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('cred-form-name'), { target: { value: 'Gmail work' } });
    fireEvent.click(screen.getByTestId('cred-save'));
    const saved = p.onItemsChange.mock.calls[0][0] as CredentialItem[];
    expect(saved.find((c) => c.id === 'g1')?.name).toBe('Gmail work');
    expect(saved).toHaveLength(2);

    fireEvent.click(screen.getByTestId('cred-card-g1'));
    fireEvent.click(screen.getByTestId('cred-delete'));
    const confirmBtns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('no confirm'); return el as HTMLElement; });
    fireEvent.click(within(confirmBtns).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(p.onItemsChange).toHaveBeenCalledTimes(2));
    expect((p.onItemsChange.mock.calls[1][0] as CredentialItem[]).map((c) => c.id)).toEqual(['c1']);
  });

  it('validates card PIN when saving a card', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('cred-card-c1'));
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('cred-save'));
    expect(p.onItemsChange).not.toHaveBeenCalled();
  });

  it('does not open the edit form (which shows secrets) until the PIN is verified', () => {
    const p = setup({ pinVerified: false });
    fireEvent.click(screen.getByTestId('cred-card-g1'));
    expect(screen.queryByTestId('cred-modal')).toBeNull();
    expect(p.requestPin).toHaveBeenCalledTimes(1);
    expect(screen.queryByDisplayValue('hunter2')).toBeNull();
  });

  it('still lets you add a credential without the PIN (nothing secret is shown)', () => {
    setup({ pinVerified: false });
    fireEvent.click(screen.getByTestId('vault-add'));
    expect(screen.getByTestId('cred-modal')).toBeInTheDocument();
  });

  it('header actions: back and PDF', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('page-header-back'));
    fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
    expect(p.onBack).toHaveBeenCalled();
    expect(p.onPdf).toHaveBeenCalled();
  });
});

describe('CredentialsSubPage person filter', () => {
  it('filters credentials by the person picked from the filter menu', async () => {
    const p = { items: [login, { ...card, belongsTo: 'Spouse' }], types: ['WIFI', 'Debit Card'], owners: ['Self', 'Spouse'], pinVerified: true, requestPin: vi.fn(), onItemsChange: vi.fn(), onPdf: vi.fn(), onBack: vi.fn() };
    render(<App><CredentialsSubPage {...p} /></App>);
    fireEvent.click(screen.getByTestId('vault-filter'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Self' }));
    expect(screen.getByTestId('cred-card-g1')).toBeInTheDocument();
    expect(screen.queryByTestId('cred-card-c1')).toBeNull();
  });
});
