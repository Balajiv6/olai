import { describe, it, expect, vi } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import '../../i18n';
import type { PrepaymentRow } from '../../utils/loans';
import PrepaymentsSheet from './PrepaymentsSheet';

const fmt = (n: number) => `E${Math.round(n)}`;
const rows: PrepaymentRow[] = [
  { month: 'Mar 2031', scheduleIndex: 4, amount: 20000, balanceBefore: 100000, balanceAfter: 80000, status: 'made', interestSaved: 4500, monthsSaved: 14 },
  { month: 'Mar 2032', scheduleIndex: 16, amount: 10000, balanceBefore: 70000, balanceAfter: 60000, status: 'planned', interestSaved: 0, monthsSaved: 0 },
];
const props = () => ({ rows, interestSaved: 6000, monthsSaved: 17, upfront: 0, format: fmt, formatMonth: (m: string) => `1 ${m}`, onClose: vi.fn(), onDownloadPdf: vi.fn(), onOpenSchedule: vi.fn() });

describe('PrepaymentsSheet', () => {
  it('lists date, amount, status word, balances and labelled estimates', () => {
    render(<PrepaymentsSheet {...props()} />);
    expect(screen.getByRole('dialog', { name: 'Prepayments' })).toBeInTheDocument();
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('1 Mar 2031');
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('E20000');
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('Made');
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('E100000');
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('E80000');
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('~E4500');
    expect(screen.getByTestId('loan-prepay-row-0')).toHaveTextContent('~1 yr 2 mo');
    expect(screen.getByTestId('loan-prepay-row-1')).toHaveTextContent('Planned');
    expect(screen.getByRole('columnheader', { name: 'Interest saved (est.)' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Time saved (est.)' })).toBeInTheDocument();
    expect(screen.getByText(/they do not add up/)).toBeInTheDocument();
  });
  it('uses a real table with a visually hidden caption, a count + total footer and no savings total', () => {
    render(<PrepaymentsSheet {...props()} />);
    const table = screen.getByRole('table');
    expect(within(table).getByText('Prepayments', { selector: 'caption' })).toBeInTheDocument();
    expect(screen.getByTestId('loan-prepay-foot')).toHaveTextContent('Total (2)');
    expect(screen.getByTestId('loan-prepay-foot')).toHaveTextContent('E30000');
  });
  it('stat chips carry the exact overall figures and are hidden at 0', () => {
    const { unmount } = render(<PrepaymentsSheet {...props()} />);
    expect(screen.getByTestId('loan-prepay-total')).toHaveTextContent('E30000');
    expect(screen.getByTestId('loan-prepay-saved')).toHaveTextContent('E6000');
    expect(screen.getByTestId('loan-prepay-time')).toHaveTextContent('1 yr 5 mo');
    unmount();
    render(<PrepaymentsSheet {...props()} interestSaved={0} monthsSaved={0} />);
    expect(screen.queryByTestId('loan-prepay-saved')).toBeNull();
    expect(screen.queryByTestId('loan-prepay-time')).toBeNull();
    expect(screen.getByTestId('loan-prepay-total')).toBeInTheDocument();
  });
  it('mentions the upfront prepayment only when there is one', () => {
    const { unmount } = render(<PrepaymentsSheet {...props()} upfront={5000} />);
    expect(screen.getByTestId('loan-prepay-upfront')).toHaveTextContent('Upfront prepayment at the start: E5000');
    unmount();
    render(<PrepaymentsSheet {...props()} />);
    expect(screen.queryByTestId('loan-prepay-upfront')).toBeNull();
  });
  it('buttons: PDF, open in schedule, close', () => {
    const p = props();
    render(<PrepaymentsSheet {...p} />);
    fireEvent.click(screen.getByTestId('loan-prepay-pdf'));
    fireEvent.click(screen.getByTestId('loan-prepay-to-schedule'));
    fireEvent.click(screen.getByTestId('loan-prepay-modal-close'));
    expect(p.onDownloadPdf).toHaveBeenCalled();
    expect(p.onOpenSchedule).toHaveBeenCalled();
    expect(p.onClose).toHaveBeenCalled();
  });
  it('empty state explains how to add one and disables the PDF', () => {
    render(<PrepaymentsSheet {...props()} rows={[]} />);
    expect(screen.getByText('No prepayments yet.')).toBeInTheDocument();
    expect(screen.getByText(/tapping the Prepayment column/)).toBeInTheDocument();
    expect(screen.getByTestId('loan-prepay-pdf')).toBeDisabled();
    expect(screen.queryByRole('table')).toBeNull();
  });
  it('cells carry data-label for the stacked phone layout', () => {
    render(<PrepaymentsSheet {...props()} />);
    const cells = screen.getByTestId('loan-prepay-row-0').querySelectorAll('td');
    expect(cells).toHaveLength(7);
    cells.forEach((c) => expect(c.getAttribute('data-label')).toBeTruthy());
  });
});
