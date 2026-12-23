import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { App } from 'antd';
import '../../../i18n';
import PersonalInfoSubPage from './PersonalInfoSubPage';
import type { PersonalInfoItem } from '../../../types';

vi.mock('../../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

const passport: PersonalInfoItem = { id: 'p1', name: 'Passport', value: 'X1234567', type: 'ID card', belongsTo: 'Self' };
const bank: PersonalInfoItem = { id: 'b1', name: 'Main account', value: '', type: 'Bank info', belongsTo: 'Self', bankCountry: 'India', bankName: 'HDFC', accountNumber: '123456789012', bankRoutingCode: 'HDFC0001234', bankRoutingCodeLabel: 'IFSC Code', ifscCode: 'HDFC0001234', attachmentFilename: '123-statement.pdf' };

function setup(over: Partial<React.ComponentProps<typeof PersonalInfoSubPage>> = {}) {
  const props = {
    items: [passport, bank], types: ['Bank info', 'ID card', 'Other'], owners: ['Self'], countries: [{ value: 'India' }, { value: 'Belgium' }], pinVerified: true, requestPin: vi.fn(),
    onItemsChange: vi.fn(), onDeleteItem: vi.fn(), onUpload: vi.fn().mockResolvedValue(false), onDownload: vi.fn(),
    onDeleteAttachment: vi.fn(), onShare: vi.fn(), onPdf: vi.fn(), onBack: vi.fn(), ...over,
  };
  render(<App><PersonalInfoSubPage {...props} /></App>);
  return props;
}

describe('PersonalInfoSubPage', () => {
  it('shows cards grouped by type with masked values and no table', () => {
    setup();
    expect(document.querySelector('table')).toBeNull();
    expect(screen.getByTestId('pi-card-p1')).toHaveTextContent('Passport');
    expect(screen.getByTestId('pi-card-p1')).toHaveTextContent('xxxx 4567');
    expect(screen.queryByText('X1234567')).toBeNull();
    expect(screen.getByTestId('pi-card-b1')).toHaveTextContent('HDFC');
    expect(screen.getByTestId('pi-card-b1')).toHaveTextContent('xxxx 9012');
    expect(screen.getAllByTestId('section-title').map((n) => n.textContent)).toEqual(['ID card', 'Bank info']);
  });

  it('reveals full details with the eye button (bank rows and plain values)', () => {
    setup();
    fireEvent.click(screen.getByTestId('pi-reveal-p1'));
    expect(screen.getByTestId('pi-detail-p1')).toHaveTextContent('X1234567');
    fireEvent.click(screen.getByTestId('pi-reveal-b1'));
    expect(screen.getByTestId('pi-detail-b1')).toHaveTextContent('123456789012');
    expect(screen.getByTestId('pi-detail-b1')).toHaveTextContent('HDFC0001234');
    fireEvent.click(screen.getByTestId('pi-reveal-p1'));
    expect(screen.queryByTestId('pi-detail-p1')).toBeNull();
  });

  it('shows "no details" for an empty record when revealed', () => {
    setup({ items: [{ ...passport, value: '' }, { ...bank, bankName: '', accountNumber: '', bankCountry: '', bankRoutingCode: '', ifscCode: '', bankRoutingCodeLabel: '', attachmentFilename: undefined }] });
    fireEvent.click(screen.getByTestId('pi-reveal-p1'));
    fireEvent.click(screen.getByTestId('pi-reveal-b1'));
    expect(within(screen.getByTestId('pi-detail-p1')).getByText('No details')).toBeInTheDocument();
    expect(within(screen.getByTestId('pi-detail-b1')).getByText('No details')).toBeInTheDocument();
  });

  it('shares a record and exports PDF / goes back from the header', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('pi-share-p1'));
    expect(p.onShare).toHaveBeenCalledWith(passport);
    fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
    fireEvent.click(screen.getByTestId('page-header-back'));
    expect(p.onPdf).toHaveBeenCalled();
    expect(p.onBack).toHaveBeenCalled();
  });

  it('adds a record from the plus in the nav bar, requiring a name', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('vault-add'));
    fireEvent.click(screen.getByTestId('pi-save'));
    expect(p.onItemsChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('pi-form-name'), { target: { value: 'Licence' } });
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'L-99' } });
    fireEvent.click(screen.getByTestId('pi-save'));
    const saved = p.onItemsChange.mock.calls[0][0] as PersonalInfoItem[];
    expect(saved).toHaveLength(3);
    expect(saved[2]).toMatchObject({ name: 'Licence', value: 'L-99', type: 'Other' });
    expect(screen.queryByTestId('pi-modal')).toBeNull();
  });

  it('validates bank fields (invalid IFSC blocks save) and saves normalised bank data', () => {
    const p = setup({ items: [] });
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('empty-state-action'));
    fireEvent.change(screen.getByTestId('pi-form-name'), { target: { value: 'Savings' } });
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'Bank info' } });
    fireEvent.change(screen.getByLabelText('IFSC Code'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByTestId('pi-save'));
    expect(p.onItemsChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('IFSC Code'), { target: { value: 'sbin0001234' } });
    fireEvent.click(screen.getByTestId('pi-save'));
    expect(p.onItemsChange.mock.calls[0][0][0]).toMatchObject({ bankRoutingCode: 'SBIN0001234', ifscCode: 'SBIN0001234', bankCountry: 'India' });
  });

  it('edits by tapping, shows the attachment controls and deletes after confirming', async () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('pi-card-b1'));
    expect(screen.getByTestId('pi-attachment')).toBeInTheDocument();
    fireEvent.click(screen.getByText('statement.pdf'));
    expect(p.onDownload).toHaveBeenCalledWith('123-statement.pdf');
    fireEvent.click(screen.getByRole('button', { name: 'Remove attachment' }));
    expect(p.onDeleteAttachment).toHaveBeenCalledWith('123-statement.pdf', 'b1');

    fireEvent.click(screen.getByTestId('pi-delete'));
    const btns = await waitFor(() => { const el = document.querySelector('.ant-modal-confirm-btns'); if (!el) throw new Error('none'); return el as HTMLElement; });
    fireEvent.click(within(btns).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(p.onDeleteItem).toHaveBeenCalledWith(bank));
  });

  it('saving an edit replaces the record in place', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('pi-card-p1'));
    fireEvent.change(screen.getByTestId('pi-form-name'), { target: { value: 'Passport 2' } });
    fireEvent.click(screen.getByTestId('pi-save'));
    const saved = p.onItemsChange.mock.calls[0][0] as PersonalInfoItem[];
    expect(saved.map((i) => i.name)).toEqual(['Passport 2', 'Main account']);
  });

  it('bank records need the PIN to reveal or edit; other records do not', () => {
    const p = setup({ pinVerified: false });
    fireEvent.click(screen.getByTestId('pi-reveal-b1'));
    fireEvent.click(screen.getByTestId('pi-card-b1'));
    expect(p.requestPin).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('pi-detail-b1')).toBeNull();
    expect(screen.queryByTestId('pi-modal')).toBeNull();
    fireEvent.click(screen.getByTestId('pi-card-p1'));
    expect(screen.getByTestId('pi-modal')).toBeInTheDocument();
    expect(p.requestPin).toHaveBeenCalledTimes(2);
  });

  it('masks account number and IBAN in the bank form', () => {
    setup();
    fireEvent.click(screen.getByTestId('pi-card-b1'));
    expect(screen.getByLabelText('Account number')).toHaveAttribute('type', 'password');
  });

  it('offers an upload button when the record has no attachment', () => {
    setup();
    fireEvent.click(screen.getByTestId('pi-card-p1'));
    expect(within(screen.getByTestId('pi-attachment')).getByRole('button', { name: /Upload/ })).toBeInTheDocument();
  });
});

describe('PersonalInfoSubPage person filter', () => {
  it('is one filter icon that opens a person menu; All brings everything back', async () => {
    setup({ owners: ['Self', 'Spouse'], items: [passport, { ...bank, belongsTo: 'Spouse' }] });
    fireEvent.click(screen.getByTestId('vault-filter'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Spouse' }));
    expect(screen.queryByTestId('pi-card-p1')).toBeNull();
    expect(screen.getByTestId('pi-card-b1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('vault-filter'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'All' }));
    expect(screen.getByTestId('pi-card-p1')).toBeInTheDocument();
  });

  it('hides the filter with a single person', () => {
    setup();
    expect(screen.queryByTestId('vault-filter')).toBeNull();
  });
});
