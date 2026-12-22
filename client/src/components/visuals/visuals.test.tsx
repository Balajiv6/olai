import { describe, it, expect } from 'vitest';
import '../../i18n';
import { render, screen, waitFor } from '@testing-library/react';
import Vessel from './Vessel';
import StepsRing from './StepsRing';
import LoanFlow from './LoanFlow';
import GanttChart from './GanttChart';
import HeroSummary from './HeroSummary';

const fmt = (n: number) => `€${Math.round(n)}`;

describe('Vessel', () => {
  it('compact size drops the caption and scale', () => {
    render(<Vessel name="Tiny" saved={50} target={100} size={44} format={fmt} note="n" />);
    const v = screen.getByTestId('vessel');
    expect(v.querySelector('svg')).toHaveAttribute('height', '44');
    expect(v).toHaveAttribute('aria-label', 'Tiny: 50% of goal saved');
    expect(v.querySelector('.pp-vessel__name')).toBeNull();
    expect(v.querySelector('.pp-vessel__amt')).toBeNull();
    expect(v.querySelectorAll('line')).toHaveLength(0);
  });

  it('renders a pouch by default with name, amounts and percentage', () => {
    render(<Vessel name="Buffer" saved={500} target={2000} format={fmt} />);
    const v = screen.getByTestId('vessel');
    expect(v).toHaveAttribute('data-skin', 'pouch');
    expect(v).toHaveAttribute('aria-label', 'Buffer: 25% of goal saved');
    expect(screen.getByText('€500 / €2000 · 25%')).toBeInTheDocument();
  });
  it('renders the glass jar skin and an optional note', () => {
    render(<Vessel name="Fund" saved={9000} target={18000} skin="jar" format={fmt} note="3 of 6 months" />);
    expect(screen.getByTestId('vessel')).toHaveAttribute('data-skin', 'jar');
    expect(screen.getByText('3 of 6 months')).toBeInTheDocument();
  });
  it('caps an over-full goal at 100% and a zero target at 0%', () => {
    const { rerender } = render(<Vessel name="A" saved={500} target={100} format={fmt} />);
    expect(screen.getByTestId('vessel')).toHaveAttribute('aria-label', 'A: 100% of goal saved');
    rerender(<Vessel name="A" saved={5} target={0} format={fmt} />);
    expect(screen.getByTestId('vessel')).toHaveAttribute('aria-label', 'A: 0% of goal saved');
  });
});

describe('StepsRing', () => {
  it('shows steps and what is left', () => {
    render(<StepsRing steps={8420} goal={10000} />);
    expect(screen.getByText('8,420 steps')).toBeInTheDocument();
    expect(screen.getByText('1,580 to go')).toBeInTheDocument();
  });
  it('celebrates a reached goal', () => {
    render(<StepsRing steps={12000} goal={10000} />);
    expect(screen.getByText(/Goal reached/)).toBeInTheDocument();
  });
});

describe('LoanFlow', () => {
  it('labels the scene with progress and shows the monthly EMI chip with coins', () => {
    render(<LoanFlow paid={116000} remaining={84000} emi={1060} endLabel="Oct 2041" format={fmt} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Loan 58% repaid, €84000 still owed. You pay the bank from home, so the loan shrinks and the home becomes yours.');
    expect(screen.getByTestId('loan-flow-chip')).toHaveTextContent('You pay €1060 / month');
    expect(screen.getByTestId('loan-flow')).toHaveAttribute('data-state', 'active');
    expect(document.querySelectorAll('.ln-coin')).toHaveLength(5);
    expect(document.querySelector('.ln-march')).not.toBeNull();
  });
  it('trickles two coins at 0% and handles an empty loan as closed', () => {
    const { unmount } = render(<LoanFlow paid={0} remaining={100} emi={10} format={fmt} />);
    expect(document.querySelectorAll('.ln-coin')).toHaveLength(2);
    unmount();
    render(<LoanFlow paid={0} remaining={0} emi={0} format={fmt} />);
    expect(screen.getByTestId('loan-flow')).toHaveAttribute('data-state', 'closed');
  });
  it('closed state: fully paid label, badge, no coins, no dashes', () => {
    render(<LoanFlow paid={100} remaining={0} emi={10} format={fmt} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Loan fully paid, €100 repaid to the bank. The home is fully yours.');
    expect(screen.getByText('Fully paid')).toBeInTheDocument();
    expect(document.querySelectorAll('.ln-coin')).toHaveLength(0);
    expect(document.querySelector('.ln-track')).toBeNull();
    expect(document.querySelector('.ln-badge')).not.toBeNull();
  });
  it('moves money from the home (left) to the bank (right): swapped art, arrowhead, bank pulse', () => {
    const { container } = render(<LoanFlow paid={50} remaining={50} emi={10} format={fmt} homeLabel="Home Loan" />);
    expect(screen.getByTestId('loan-home-art')).toHaveAttribute('transform', 'translate(-390 0)');
    expect(screen.getByTestId('loan-bank-art')).toHaveAttribute('transform', 'translate(390 0)');
    expect(container.querySelector('.ln-bankwrap')).not.toBeNull();
    expect(container.querySelector('.ln-homewrap')).toBeNull();
    expect(container.querySelector('marker[orient="auto"]')).not.toBeNull();
    expect(container.querySelector('.ln-track')?.getAttribute('marker-end')).toMatch(/^url\(#lnArrow/);
    expect(container.querySelector('.ln-coin animateMotion')).toHaveAttribute('path', 'M150 150 C 230 40 330 40 410 150');
  });
  it('labels: home left with ownership, bank right (default word) with what is still owed', () => {
    render(<LoanFlow paid={25} remaining={75} emi={10} format={fmt} homeLabel="Home Loan" />);
    expect(screen.getByTestId('loan-flow-home-label')).toHaveTextContent('Home Loan');
    expect(screen.getByTestId('loan-flow-home-label')).toHaveTextContent('You own 25%');
    expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('Bank');
    expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('Still owed €75');
  });
  it('a custom bank label wins over the default', () => {
    render(<LoanFlow paid={25} remaining={75} emi={10} format={fmt} bankLabel="ING" />);
    expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('ING');
  });
  it('the debt stack follows the unpaid share and the vault opens when closed', async () => {
    const { container, unmount } = render(<LoanFlow paid={50} remaining={50} emi={10} format={fmt} />);
    await waitFor(() => expect(container.querySelectorAll('.ln-debt__bar')).toHaveLength(3));
    expect(screen.getByTestId('loan-vault')).toHaveAttribute('data-open', 'false');
    unmount();
    const closed = render(<LoanFlow paid={100} remaining={0} emi={10} format={fmt} />);
    await waitFor(() => expect(closed.container.querySelectorAll('.ln-debt__bar')).toHaveLength(0));
    expect(screen.getByTestId('loan-vault')).toHaveAttribute('data-open', 'true');
    expect(screen.getByTestId('loan-vault')).toHaveClass('ln-vault-open');
    expect(screen.getByTestId('loan-flow-bank-label')).toHaveTextContent('Nothing owed');
  });
  it('closed: the key badge sits on the home roof (left), not on the bank', () => {
    const { container } = render(<LoanFlow paid={100} remaining={0} emi={10} format={fmt} />);
    expect(container.querySelector('.ln-badge circle')).toHaveAttribute('cx', '85');
  });
  it('an explicit state wins over the amounts and a non-home loan gets a flat roof', () => {
    const { container } = render(<LoanFlow paid={0} remaining={50} emi={1} format={fmt} state="closed" loanKind="other" homeLabel="Car" />);
    expect(screen.getByTestId('loan-flow')).toHaveAttribute('data-state', 'closed');
    expect(container.querySelector('.ln-home path')).toBeNull();
    expect(screen.getByTestId('loan-flow-home-label')).toHaveTextContent('You');
  });
  it('has no text inside the svg art and uses no hex colours', () => {
    const { container } = render(<LoanFlow paid={10} remaining={90} emi={1} format={fmt} />);
    expect(container.querySelector('svg text')).toBeNull();
    expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(/);
  });
});

describe('GanttChart', () => {
  it('shows an empty message without rows', () => {
    render(<GanttChart rows={[]} emptyText="Nothing planned" />);
    expect(screen.getByTestId('gantt-empty')).toHaveTextContent('Nothing planned');
  });
  it('renders a row per goal and the today marker', () => {
    render(<GanttChart today="2026-12" rows={[
      { id: 'a', label: 'Buffer', start: '2026-11', end: '2027-01', progress: 0.5 },
      { id: 'b', label: 'A very long goal title here', start: '2027-02', end: '2027-04', progress: 0 },
    ]} />);
    expect(screen.getByTestId('gantt-row-0')).toBeInTheDocument();
    expect(screen.getByTestId('gantt-row-1')).toBeInTheDocument();
    expect(screen.getByTestId('gantt-today')).toBeInTheDocument();
    expect(screen.getByText('A very long goal ti…')).toBeInTheDocument();
  });
});

describe('HeroSummary', () => {
  const base = { income: 4850, spent: 3120, spentBasis: 'Actual' as const, format: fmt };
  it('renders the pouch with income, spent and left', () => {
    render(<HeroSummary {...base} styleOverride="pouch" />);
    expect(screen.getByTestId('hero-pouch')).toBeInTheDocument();
    expect(screen.getByTestId('hero-income')).toHaveTextContent('€4850');
    expect(screen.getByTestId('hero-spent')).toHaveTextContent('€3120');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('€1730');
  });
  it('renders the three rings', () => {
    render(<HeroSummary {...base} styleOverride="rings" />);
    expect(screen.getByTestId('hero-rings')).toBeInTheDocument();
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('€1730');
  });
  it('falls back to the three tiles', () => {
    render(<HeroSummary {...base} styleOverride="tiles" />);
    expect(screen.getByTestId('hero-stats')).toBeInTheDocument();
  });
  it('uses the theme default (pouch) without an override and survives overspending', () => {
    render(<HeroSummary income={100} spent={150} spentBasis="Planned" format={fmt} />);
    expect(screen.getByTestId('hero-summary')).toHaveAttribute('data-style', 'pouch');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('€-50');
  });
  it('handles zero income', () => {
    render(<HeroSummary income={0} spent={0} spentBasis="Planned" format={fmt} styleOverride="rings" />);
    expect(screen.getByTestId('hero-income')).toHaveTextContent('€0');
  });
  describe('compact', () => {
    it('pouch: 112px stage with a text alternative and no number rows', () => {
      render(<HeroSummary {...base} styleOverride="pouch" compact />);
      const root = screen.getByTestId('hero-summary');
      expect(root).toHaveClass('pp-hero--compact');
      expect(root).not.toHaveClass('card-like');
      expect(screen.getByTestId('hero-pouch')).toBeInTheDocument();
      expect(root.querySelector('svg')).toHaveAttribute('height', '112');
      expect(screen.getByRole('img', { name: 'Income €4850, spent €3120, left €1730' })).toBeInTheDocument();
      expect(screen.queryByTestId('hero-income')).toBeNull();
      expect(screen.queryByTestId('hero-spent')).toBeNull();
      expect(screen.queryByTestId('hero-saved')).toBeNull();
    });
    it('rings: 112px stage with a text alternative and no number rows', () => {
      render(<HeroSummary {...base} styleOverride="rings" compact />);
      expect(screen.getByTestId('hero-rings')).toBeInTheDocument();
      expect(screen.getByTestId('hero-summary').querySelector('svg')).toHaveAttribute('height', '112');
      expect(screen.getByRole('img', { name: 'Income €4850, spent €3120, left €1730' })).toBeInTheDocument();
      expect(screen.queryByTestId('hero-saved')).toBeNull();
    });
    it('tiles style renders nothing when compact', () => {
      const { container } = render(<HeroSummary {...base} styleOverride="tiles" compact />);
      expect(container).toBeEmptyDOMElement();
      expect(screen.queryByTestId('hero-stats')).toBeNull();
    });
    it('reports a shortfall in the alternative text', () => {
      render(<HeroSummary income={100} spent={150} spentBasis="Planned" format={fmt} styleOverride="pouch" compact />);
      expect(screen.getByRole('img', { name: 'Income €100, spent €150, left €-50' })).toBeInTheDocument();
    });
    it('non-compact keeps the number rows', () => {
      render(<HeroSummary {...base} styleOverride="pouch" />);
      expect(screen.getByTestId('hero-summary').querySelector('svg')).toHaveAttribute('height', '250');
      expect(screen.getByTestId('hero-saved')).toBeInTheDocument();
    });
  });
});

