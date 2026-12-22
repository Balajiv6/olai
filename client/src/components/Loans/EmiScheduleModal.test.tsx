import { describe, it, expect, vi } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '../../i18n';
import { generateEMISchedule } from '../../utils/emiCalculator';
import EmiScheduleModal from './EmiScheduleModal';

const fmt = (n: number) => `E${Math.round(n)}`;
const NOW = new Date(2031, 1, 10); // Feb 2031: Jan is made, Apr is planned
const sched = () => generateEMISchedule({
  principal: 120000, annualInterestRate: 0.09, tenureMonths: 24, startDate: '2030-11-01',
  existingPartClosures: [{ month: 'Jan 2031', amount: 20000 }, { month: 'Apr 2031', amount: 5000 }],
});
const plain = () => generateEMISchedule({ principal: 120000, annualInterestRate: 0.09, tenureMonths: 24, startDate: '2030-11-01', existingPartClosures: [] });
const renderModal = (over: Partial<React.ComponentProps<typeof EmiScheduleModal>> = {}) => {
  const props = { schedule: sched(), isAutoCalculated: false, format: fmt, now: NOW, onClose: vi.fn(), onEdit: vi.fn(), onPaidToggle: vi.fn(), ...over };
  return { props, ...render(<EmiScheduleModal {...props} />) };
};
const dataRows = () => screen.getAllByRole('row').filter((r) => r.hasAttribute('data-row-key'));

describe('EmiScheduleModal prepayment rows (design spec 20.B.5)', () => {
  it('has the Prepayment column next to Principal and Closing last', () => {
    renderModal();
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers.indexOf('Prepayment')).toBe(headers.indexOf('Principal paid') + 1);
    expect(headers[headers.length - 1]).toMatch(/Closing/);
    expect(headers[0]).toBe('Month');
  });
  it('a prepayment month yields two rows: the EMI row then a tinted Prepayment row, keyed month#prepay', () => {
    renderModal();
    const keys = dataRows().map((r) => r.getAttribute('data-row-key'));
    expect(keys.slice(0, 5)).toEqual(['Nov 2030', 'Dec 2030', 'Jan 2031', 'Jan 2031#prepay', 'Feb 2031']);
    const row = dataRows().find((r) => r.getAttribute('data-row-key') === 'Jan 2031#prepay')!;
    expect(row).toHaveClass('ln-prepay-row');
    expect(row).not.toHaveClass('is-planned');
    expect(within(row).getByTestId('emi-Jan-2031-prepay-tag')).toHaveTextContent('Prepayment');
    expect(within(row).getByTestId('emi-Jan-2031-partClosure')).toHaveTextContent('E20000');
  });
  it('shows balances: the EMI row closes before the prepayment, the prepayment row after it', () => {
    renderModal();
    const s = sched();
    const e = s.find((x) => x.month === 'Jan 2031')!;
    const emiRow = dataRows().find((r) => r.getAttribute('data-row-key') === 'Jan 2031')!;
    const preRow = dataRows().find((r) => r.getAttribute('data-row-key') === 'Jan 2031#prepay')!;
    const afterEmi = Math.round(e.principalAmount - e.principlePaid);
    expect(emiRow.querySelectorAll('td')[7]).toHaveTextContent(`E${afterEmi}`);
    expect(preRow.querySelectorAll('td')[2]).toHaveTextContent(`E${afterEmi}`); // opening
    expect(preRow.querySelectorAll('td')[7]).toHaveTextContent(`E${Math.round(e.closingBalance)}`);
    expect(preRow.querySelectorAll('td')[3]).toHaveTextContent('-'); // EMI cell
    expect(within(preRow).queryByRole('checkbox')).toBeNull(); // no Paid box on the prepayment row
  });
  it('a planned prepayment is tagged with its own word and a dashed style', () => {
    renderModal();
    const row = dataRows().find((r) => r.getAttribute('data-row-key') === 'Apr 2031#prepay')!;
    expect(row).toHaveClass('is-planned');
    expect(within(row).getByTestId('emi-Apr-2031-prepay-tag')).toHaveTextContent('Prepayment planned');
  });
  it('exactly one partClosure cell per month; months without one keep the editable dash', () => {
    renderModal();
    expect(screen.getAllByTestId('emi-Jan-2031-partClosure')).toHaveLength(1);
    expect(screen.getAllByTestId('emi-Feb-2031-partClosure')).toHaveLength(1);
    expect(screen.getByTestId('emi-Feb-2031-partClosure')).toHaveTextContent('-');
  });
  it('an amount cell is named for screen readers', () => {
    renderModal();
    expect(screen.getByTestId('emi-Jan-2031-partClosure')).toHaveAttribute('aria-label', 'Prepayment in Jan 2031: E20000, edit');
  });
  it('editing the prepayment amount commits through onEdit; clearing commits 0', async () => {
    const { props } = renderModal();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('emi-Jan-2031-partClosure'));
    const input = await screen.findByTestId('emi-Jan-2031-partClosure-input');
    await user.clear(input);
    await user.type(input, '{enter}');
    await waitFor(() => expect(props.onEdit).toHaveBeenCalledWith('Jan 2031', 'partClosure', 0));
  });
  it('adding a prepayment on a plain month goes through the same testid', async () => {
    const { props } = renderModal({ schedule: plain() });
    const user = userEvent.setup();
    await user.click(screen.getByTestId('emi-Dec-2030-partClosure'));
    await user.type(await screen.findByTestId('emi-Dec-2030-partClosure-input'), '1500{enter}');
    await waitFor(() => expect(props.onEdit).toHaveBeenCalledWith('Dec 2030', 'partClosure', 1500));
    expect(screen.queryByTestId('sched-toolbar')).toBeNull(); // no prepayments: no toolbar
  });
  it('the toolbar counts prepayments and "Only prepayments" filters to those rows', () => {
    renderModal();
    expect(screen.getByTestId('sched-toolbar')).toHaveTextContent('2 prepayments');
    expect(screen.getByTestId('sched-prepay-only')).not.toBeChecked();
    fireEvent.click(screen.getByTestId('sched-prepay-only'));
    expect(dataRows().map((r) => r.getAttribute('data-row-key'))).toEqual(['Jan 2031#prepay', 'Apr 2031#prepay']);
  });
  it('can open with the switch already on', () => {
    renderModal({ initialOnlyPrepay: true });
    expect(screen.getByTestId('sched-prepay-only')).toBeChecked();
    expect(dataRows()).toHaveLength(2);
  });
  it('paid toggle and the auto-calculated hint keep working', () => {
    const { props } = renderModal({ isAutoCalculated: true });
    expect(screen.getByText(/calculated/i)).toBeInTheDocument();
    expect(screen.getByTestId('emi-paid-Nov-2030')).toBeDisabled();
    expect(props.onPaidToggle).not.toHaveBeenCalled();
  });
  it('toggling paid on an EMI row reports the month', () => {
    const { props } = renderModal();
    fireEvent.click(screen.getByTestId('emi-paid-Dec-2030'));
    expect(props.onPaidToggle).toHaveBeenCalledWith('Dec 2030', true);
  });
});
