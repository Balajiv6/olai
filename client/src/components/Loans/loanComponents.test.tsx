import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '../../i18n';
import LoanFlow from '../visuals/LoanFlow';
import EmiSplitChart, { labelIndices } from './EmiSplitChart';
import SplitRing from './SplitRing';
import LoanSummary from './LoanSummary';
import LoanHero from './LoanHero';
import type { LoanSummaryData, PrepayMarker, SplitPoint } from '../../utils/loans';

const fmt = (n: number) => `E${Math.round(n)}`;
const pt = (label: string, principal: number, interest: number, prepay = 0): SplitPoint => ({ label, principal, interest, prepay, total: principal + interest + prepay });

afterEach(() => { vi.useRealTimers(); });

describe('labelIndices', () => {
  it('is empty for no points and keeps first and last for short series', () => {
    expect(labelIndices(0, 6)).toEqual([]);
    expect(labelIndices(1, 6)).toEqual([0]);
    expect(labelIndices(4, 6)).toEqual([0, 1, 2, 3]);
  });
  it('thins long series and never crowds the last label', () => {
    expect(labelIndices(12, 4)).toEqual([0, 3, 6, 9, 11]);
    const idx = labelIndices(10, 4);
    expect(idx[0]).toBe(0);
    expect(idx[idx.length - 1]).toBe(9);
  });
});

describe('EmiSplitChart', () => {
  const series = [pt('2030', 20, 80), pt('2031', 50, 50), pt('2032', 60, 20, 20)];

  it('renders nothing for an empty series', () => {
    const { container } = render(<EmiSplitChart series={[]} granularity="year" format={fmt} />);
    expect(container.firstChild).toBeNull();
  });
  it('reads the last year by default, with the prepayment, and a headline with shares', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} saved={{ interest: 'E5', months: 3 }} />);
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent('2032: principal E60, interest E20, prepayment E20');
    expect(screen.getByText(/of what you paid went to the loan itself/)).toHaveTextContent('50% of what you paid went to the loan itself, 50% to interest');
    expect(screen.getByText('Prepayment')).toBeInTheDocument();
    expect(screen.getByText('The prepayment saved E5 in interest and 3 months')).toBeInTheDocument();
  });
  it('moves with the keyboard and clamps at both ends', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} />);
    const plot = screen.getByRole('slider');
    fireEvent.keyDown(plot, { key: 'Home' });
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent('2030: principal E20, interest E80');
    expect(screen.getByTestId('loan-split-readout')).not.toHaveTextContent('prepayment');
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    expect(plot).toHaveAttribute('aria-valuenow', '0');
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent('2031');
    fireEvent.keyDown(plot, { key: 'End' });
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(plot).toHaveAttribute('aria-valuenow', '2');
    fireEvent.keyDown(plot, { key: 'ArrowDown' });
    expect(plot).toHaveAttribute('aria-valuenow', '1');
    fireEvent.keyDown(plot, { key: 'ArrowUp' });
    fireEvent.keyDown(plot, { key: 'x' });
    expect(plot).toHaveAttribute('aria-valuenow', '2');
  });
  it('picks a year from a pointer position', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} />);
    const plot = screen.getByRole('slider');
    plot.getBoundingClientRect = () => ({ left: 0, width: 100, top: 0, height: 10, right: 100, bottom: 10, x: 0, y: 0, toJSON: () => '' });
    fireEvent.pointerDown(plot, { clientX: 5, pointerType: 'touch' });
    expect(plot).toHaveAttribute('aria-valuenow', '0');
    fireEvent.pointerMove(plot, { clientX: 50, pointerType: 'mouse' });
    expect(plot).toHaveAttribute('aria-valuenow', '1');
    fireEvent.pointerMove(plot, { clientX: 99, pointerType: 'touch', buttons: 0 });
    expect(plot).toHaveAttribute('aria-valuenow', '1');
  });
  it('draws a single point as a flat band instead of a dot and hides the prepayment legend without one', () => {
    const { container } = render(<EmiSplitChart series={[pt('Jan 2030', 70, 30)]} granularity="month" format={fmt} />);
    expect(container.querySelectorAll('.ln-split__svg path')).toHaveLength(2);
    expect(screen.queryByText('Prepayment')).not.toBeInTheDocument();
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent('Jan 2030');
  });
  it('handles a year with no payments without NaN', () => {
    const { container } = render(<EmiSplitChart series={[pt('2030', 0, 0), pt('2031', 5, 5)]} granularity="year" format={fmt} />);
    expect(container.innerHTML).not.toContain('NaN');
  });
  it('reveals after a timer and follows a shrinking series', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<EmiSplitChart series={series} granularity="year" format={fmt} />);
    const svg = container.querySelector('.ln-split__svg') as SVGElement;
    expect(svg.style.clipPath).toContain('100%');
    act(() => { vi.advanceTimersByTime(60); });
    expect(svg.style.clipPath).toContain('inset(0');
    rerender(<EmiSplitChart series={series.slice(0, 1)} granularity="year" format={fmt} />);
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '0');
  });
});

describe('SplitRing and LoanSummary', () => {
  it('draws the two arcs after a timer and names both parts in words', () => {
    vi.useFakeTimers();
    const { container } = render(<SplitRing loanShare={0.72} loanLabel="Loan" ownLabel="Own money" loanAmount="E72" ownAmount="E28" />);
    const circles = container.querySelectorAll('circle');
    expect(circles[1].getAttribute('stroke-dasharray')).toBe('0 100');
    act(() => { vi.advanceTimersByTime(60); });
    expect(circles[1].getAttribute('stroke-dasharray')).toBe('72 100');
    expect(circles[2].getAttribute('stroke-dasharray')).toBe('28 100');
    expect(screen.getByText('72%')).toBeInTheDocument();
    expect(screen.getByText('Own money')).toBeInTheDocument();
  });
  it('clamps an impossible share', () => {
    render(<SplitRing loanShare={3} loanLabel="L" ownLabel="O" loanAmount="a" ownAmount="b" />);
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  const summary: LoanSummaryData = {
    propertyCost: 200, loanAmount: 120, ownMoney: 80, loanShare: 0.6, rate: 0.0935, tenureMonths: 36, actualMonths: 28, emi: 10,
    startMonth: 'Nov 2030', endMonth: 'Feb 2033', interestTotal: 7, totalPayment: 127, prepayTotal: 30,
    prepayEntries: [{ month: 'Feb 2033', amount: 30 }], extraCosts: 15, monthsSaved: 8, interestSaved: 2,
  };
  const common = { outstanding: 0, onViewPrepayments: vi.fn() };
  it('lists the merged facts incl. ended-after tenure and the prepayment month', () => {
    render(<LoanSummary summary={summary} closed endLabel="Feb 2033" format={fmt} formatCost={fmt} onEdit={vi.fn()} {...common} />);
    expect(screen.getByTestId('loan-fact-tenure')).toHaveTextContent('3 yr 0 mo, ended after 2 yr 4 mo');
    expect(screen.getByTestId('loan-fact-prepay')).toHaveTextContent('Feb 2033: E30');
    expect(screen.getByTestId('loan-fact-rate')).toHaveTextContent('9.35%');
    expect(screen.getByTestId('loan-fact-end')).toHaveTextContent('Closed on');
    expect(screen.queryByTestId('loan-details-edit')).not.toBeInTheDocument();
  });
  it('active loans get the edit button and omit prepayments, cost rows without cost', () => {
    const onEdit = vi.fn();
    render(<LoanSummary summary={{ ...summary, propertyCost: 0, ownMoney: 0, loanShare: 0, prepayTotal: 0, prepayEntries: [], actualMonths: 36, startMonth: '', endMonth: '' }} closed={false} endLabel="" format={fmt} formatCost={fmt} onEdit={onEdit} {...common} />);
    expect(screen.queryByTestId('loan-fact-prepay')).not.toBeInTheDocument();
    expect(screen.queryByTestId('loan-fact-cost')).not.toBeInTheDocument();
    expect(screen.queryByTestId('loan-ring')).not.toBeInTheDocument();
    expect(screen.queryByTestId('loan-group-property')).not.toBeInTheDocument(); // no empty Property heading without a property cost
    expect(screen.getByTestId('loan-group-loan')).toBeInTheDocument();
    expect(screen.getByTestId('loan-fact-start')).toHaveTextContent('-');
    fireEvent.click(screen.getByTestId('loan-details-edit'));
    expect(onEdit).toHaveBeenCalled();
  });
});

describe('LoanSummary: Property and loan card (design spec 20.B.3)', () => {
  const summary: LoanSummaryData = {
    propertyCost: 200, loanAmount: 120, ownMoney: 80, loanShare: 0.6, rate: 0.0935, tenureMonths: 36, actualMonths: 36, emi: 10,
    startMonth: 'Nov 2030', endMonth: 'Oct 2033', interestTotal: 7, totalPayment: 127, prepayTotal: 30,
    prepayEntries: [{ month: 'Feb 2032', amount: 30 }], extraCosts: 15, monthsSaved: 0, interestSaved: 0,
  };
  const props = { summary, closed: false, endLabel: 'Oct 2033', outstanding: 90, format: fmt, formatCost: (n: number) => `C${Math.round(n)}`, onEdit: vi.fn(), onViewPrepayments: vi.fn() };

  it('is titled "Property and loan" with the Loan group first and the Property group second', () => {
    render(<LoanSummary {...props} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Property and loan' })).toBeInTheDocument();
    const groups = screen.getAllByRole('group');
    expect(groups.map((g) => g.getAttribute('data-testid'))).toEqual(['loan-group-loan', 'loan-group-property']);
    expect(screen.getByRole('heading', { level: 3, name: 'Loan' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Property' })).toBeInTheDocument();
  });
  it('puts the ring and the property facts in the Property group, loan facts in the Loan group', () => {
    render(<LoanSummary {...props} />);
    const loan = screen.getByTestId('loan-group-loan');
    const prop = screen.getByTestId('loan-group-property');
    ['amount', 'rate', 'tenure', 'emi', 'start', 'end', 'interest', 'prepay', 'outstanding'].forEach((k) => expect(loan.querySelector(`[data-testid="loan-fact-${k}"]`)).not.toBeNull());
    ['cost', 'own', 'share', 'extra'].forEach((k) => expect(prop.querySelector(`[data-testid="loan-fact-${k}"]`)).not.toBeNull());
    expect(prop.querySelector('[data-testid="loan-ring"]')).not.toBeNull();
    expect(loan.querySelector('[data-testid="loan-ring"]')).toBeNull();
  });
  it('shows outstanding, the financing share, extra costs (cost currency) and links to prepayments', () => {
    const onView = vi.fn();
    render(<LoanSummary {...props} onViewPrepayments={onView} />);
    expect(screen.getByTestId('loan-fact-outstanding')).toHaveTextContent('E90');
    expect(screen.getByTestId('loan-fact-share')).toHaveTextContent('60% loan, 40% own money');
    expect(screen.getByTestId('loan-fact-extra')).toHaveTextContent('C15');
    expect(screen.getByTestId('loan-fact-cost')).toHaveTextContent('C200');
    fireEvent.click(screen.getByTestId('loan-prepay-link-summary'));
    expect(onView).toHaveBeenCalled();
  });
  it('hides extra costs at 0, and a closed loan shows the zero outstanding amount instead of hiding the row', () => {
    render(<LoanSummary {...props} closed outstanding={0} summary={{ ...summary, extraCosts: 0, prepayTotal: 0, prepayEntries: [] }} />);
    expect(screen.queryByTestId('loan-fact-extra')).toBeNull();
    expect(screen.queryByTestId('loan-prepay-link-summary')).toBeNull();
    expect(screen.getByTestId('loan-fact-outstanding')).toHaveTextContent('E0');
  });
});

describe('EmiSplitChart prepayment pins (design spec 20.B.2)', () => {
  const series = [pt('2030', 20, 80), pt('2031', 50, 50, 20), pt('2032', 60, 20)];
  const marks: PrepayMarker[] = [
    { month: 'Mar 2031', amount: 10, status: 'made', seriesIndex: 1 },
    { month: 'Sep 2031', amount: 10, status: 'made', seriesIndex: 1 },
    { month: 'Feb 2032', amount: 25, status: 'planned', seriesIndex: 2 },
  ];
  it('draws one pin per bucket with a count and a tooltip that lists the payments', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={marks} />);
    expect(screen.getByTestId('loan-pins').children).toHaveLength(2);
    const pin = screen.getByTestId('loan-pin-1');
    expect(pin).toHaveTextContent('2');
    expect(pin).toHaveTextContent('Mar 2031: E10, Prepayment made');
    expect(pin).toHaveTextContent('Sep 2031: E10, Prepayment made');
    expect(screen.getByTestId('loan-pin-2')).toHaveTextContent('Feb 2032: E25, Prepayment planned');
    expect(screen.getByTestId('loan-pin-2').querySelector('.ln-pin__line--planned')).not.toBeNull();
    expect(screen.getByTestId('loan-pin-1').querySelector('.ln-pin__line--made')).not.toBeNull();
  });
  it('legend names made and planned only when they exist', () => {
    const { unmount } = render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={marks} />);
    expect(screen.getByTestId('loan-legend-made')).toHaveTextContent('Prepayment made');
    expect(screen.getByTestId('loan-legend-planned')).toHaveTextContent('Prepayment planned');
    unmount();
    render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={[marks[0]]} />);
    expect(screen.queryByTestId('loan-legend-planned')).toBeNull();
  });
  it('without markers the chart is unchanged: no pins, chips, legend entries or link', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} onViewPrepayments={vi.fn()} />);
    expect(screen.queryByTestId('loan-pins')).toBeNull();
    expect(screen.queryByTestId('loan-prepay-marks')).toBeNull();
    expect(screen.queryByTestId('loan-legend-made')).toBeNull();
    expect(screen.queryByTestId('loan-prepay-link-chart')).toBeNull();
  });
  it('readout names the prepayment of the selected bucket', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={marks} />);
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent(', prepayment planned in Feb 2032: E25');
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' });
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent('prepayment made in Mar 2031: E10');
    expect(screen.getByTestId('loan-split-readout')).toHaveTextContent('prepayment made in Sep 2031: E10');
  });
  it('N and P (and ] [) jump between prepayment buckets; aria-description mentions them', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={marks} />);
    const plot = screen.getByRole('slider');
    expect(plot).toHaveAttribute('aria-description', 'Left and right arrows change the year. N and P jump between prepayments.');
    fireEvent.keyDown(plot, { key: 'Home' });
    fireEvent.keyDown(plot, { key: 'n' });
    expect(plot).toHaveAttribute('aria-valuenow', '1');
    fireEvent.keyDown(plot, { key: 'N' });
    expect(plot).toHaveAttribute('aria-valuenow', '2');
    fireEvent.keyDown(plot, { key: 'n' });
    expect(plot).toHaveAttribute('aria-valuenow', '2'); // no later marker: stays
    fireEvent.keyDown(plot, { key: 'p' });
    expect(plot).toHaveAttribute('aria-valuenow', '1');
    fireEvent.keyDown(plot, { key: '[' });
    expect(plot).toHaveAttribute('aria-valuenow', '1');
    fireEvent.keyDown(plot, { key: ']' });
    expect(plot).toHaveAttribute('aria-valuenow', '2');
  });
  it('chips are real buttons that select their bucket and focus the plot; the link and +n open the sheet', () => {
    const onView = vi.fn();
    const many: PrepayMarker[] = [...marks, { month: 'Mar 2032', amount: 1, status: 'planned', seriesIndex: 2 }, { month: 'Apr 2032', amount: 2, status: 'planned', seriesIndex: 2 }];
    render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={many} onViewPrepayments={onView} />);
    expect(screen.getByTestId('loan-prepay-marks').querySelectorAll('button')).toHaveLength(5); // 4 chips + "+1"
    expect(screen.getByTestId('loan-prepay-mark-0')).toHaveTextContent('Mar 2031 E10 made');
    fireEvent.click(screen.getByTestId('loan-prepay-mark-0'));
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('slider')).toHaveFocus();
    fireEvent.click(screen.getByTestId('loan-prepay-mark-more'));
    expect(screen.getByTestId('loan-prepay-mark-more')).toHaveTextContent('+1');
    fireEvent.click(screen.getByTestId('loan-prepay-link-chart'));
    expect(onView).toHaveBeenCalledTimes(2);
  });
  it('tapping a pin selects its bucket and opens its tooltip', () => {
    render(<EmiSplitChart series={series} granularity="year" format={fmt} prepayments={marks} />);
    fireEvent.click(screen.getByTestId('loan-pin-1').querySelector('button')!);
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByTestId('loan-pin-1')).toHaveAttribute('data-open', 'true');
    fireEvent.click(screen.getByTestId('loan-pin-1').querySelector('button')!);
    expect(screen.getByTestId('loan-pin-1')).not.toHaveAttribute('data-open');
  });
});

describe('LoanHero', () => {
  const base = { paid: 40, remaining: 60, emi: 5, monthLabel: 'Oct 2033', interestPaid: 12, format: fmt, celebrate: false, onCelebrated: vi.fn() };
  it('active: percent headline, three stats, end line', () => {
    render(<LoanHero {...base} state="active" />);
    expect(screen.getByText('Repaid 40%')).toBeInTheDocument();
    expect(screen.getByTestId('loan-stat-emi')).toHaveTextContent('E5');
    expect(screen.getByText('Ends Oct 2033')).toBeInTheDocument();
  });
  it('closed with a final prepayment names the amount, without one just the month', () => {
    const { unmount } = render(<LoanHero {...base} state="closed" paid={100} remaining={0} prepayAmount={300} />);
    expect(screen.getByText('Closed Oct 2033 with a final prepayment of E300')).toBeInTheDocument();
    expect(screen.getByTestId('loan-stat-interest')).toHaveTextContent('E12');
    unmount();
    render(<LoanHero {...base} state="closed" paid={100} remaining={0} />);
    expect(screen.getByText('Closed Oct 2033')).toBeInTheDocument();
  });
  it('passes the bank label and shows the default bank word otherwise', () => {
    const { unmount } = render(<LoanHero {...base} state="active" homeLabel="Mortgage" />);
    expect(screen.getByTestId('loan-flow-home-label')).toHaveTextContent('Mortgage');
    expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('Bank');
    unmount();
    render(<LoanHero {...base} state="active" bankLabel="KBC" />);
    expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('KBC');
  });
  it('a zero-total loan shows 0%', () => {
    render(<LoanHero {...base} state="active" paid={0} remaining={0} />);
    expect(screen.getByText('Repaid 0%')).toBeInTheDocument();
  });
});

describe('LoanFlow celebration timing and lifecycle', () => {
  it('bursts at 700ms, stops at 2700ms and calls onCelebrated once', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    render(<LoanFlow paid={10} remaining={0} emi={1} format={fmt} celebrate onCelebrated={done} />);
    act(() => { vi.advanceTimersByTime(699); });
    expect(screen.queryByTestId('loan-celebration')).toBeNull();
    act(() => { vi.advanceTimersByTime(2); });
    expect(screen.getByTestId('loan-celebration')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loan fully paid');
    expect(done).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.queryByTestId('loan-celebration')).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('clears its timers on unmount (no callback after unmount)', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    const { unmount } = render(<LoanFlow paid={10} remaining={0} emi={1} format={fmt} celebrate onCelebrated={done} />);
    act(() => { vi.advanceTimersByTime(1000); });
    unmount();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(done).not.toHaveBeenCalled();
  });
  it('pauses SMIL while the tab is hidden and resumes after', () => {
    const { container } = render(<LoanFlow paid={10} remaining={90} emi={1} format={fmt} />);
    const svg = container.querySelector('svg') as SVGSVGElement & { pauseAnimations?: () => void; unpauseAnimations?: () => void };
    svg.pauseAnimations = vi.fn(); svg.unpauseAnimations = vi.fn();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(svg.pauseAnimations).toHaveBeenCalled();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(svg.unpauseAnimations).toHaveBeenCalled();
  });
});
