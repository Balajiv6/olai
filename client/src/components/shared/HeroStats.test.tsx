import { render, screen } from '@testing-library/react';
import HeroStats, { savingsRate } from './HeroStats';

const fmt = (n: number) => `€${n}`;

describe('savingsRate', () => {
  it('computes a rounded percentage', () => {
    expect(savingsRate(4300, 1700)).toBe(60);
    expect(savingsRate(1000, 333)).toBe(67);
  });
  it('is 0 without income and never negative or above 100', () => {
    expect(savingsRate(0, 100)).toBe(0);
    expect(savingsRate(-5, 100)).toBe(0);
    expect(savingsRate(1000, 1500)).toBe(0);
    expect(savingsRate(1000, -500)).toBe(100);
  });
});

describe('HeroStats', () => {
  it('shows income, spent and what is left to save', () => {
    render(<HeroStats income={4300} spent={1700} spentBasis="Actual" format={fmt} />);
    expect(screen.getByTestId('hero-income')).toHaveTextContent('€4300');
    expect(screen.getByTestId('hero-spent')).toHaveTextContent('€1700');
    expect(screen.getByTestId('hero-spent')).toHaveTextContent('40% of income');
    expect(screen.getByTestId('hero-spent')).toHaveTextContent('Actual');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('€2600');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('60% savings rate');
  });

  it('labels the basis as Planned when no actuals exist', () => {
    render(<HeroStats income={1000} spent={400} spentBasis="Planned" format={fmt} />);
    expect(screen.getByTestId('hero-spent')).toHaveTextContent('Planned');
  });

  it('flags overspending with danger tones and a positive amount', () => {
    render(<HeroStats income={1000} spent={1250} spentBasis="Actual" format={fmt} />);
    expect(screen.getByTestId('hero-saved')).toHaveClass('pp-stat--danger');
    expect(screen.getByTestId('hero-spent')).toHaveClass('pp-stat--danger');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('Overspent');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('€250');
    expect(screen.getByTestId('hero-saved')).toHaveTextContent('over income');
  });

  it('omits the percentage hint when income is zero', () => {
    render(<HeroStats income={0} spent={0} spentBasis="Planned" format={fmt} />);
    expect(screen.getByTestId('hero-spent')).not.toHaveTextContent('% of income');
  });

  it('accepts custom (translated) labels', () => {
    render(<HeroStats income={10} spent={5} spentBasis="Actual" format={fmt} labels={{ income: 'Revenu', spent: 'Dépensé', saved: 'Épargne' }} />);
    expect(screen.getByText('Revenu')).toBeInTheDocument();
    expect(screen.getByText('Dépensé')).toBeInTheDocument();
    expect(screen.getByText('Épargne')).toBeInTheDocument();
  });
});
