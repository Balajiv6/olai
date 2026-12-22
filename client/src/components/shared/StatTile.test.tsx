import { render, screen } from '@testing-library/react';
import StatTile from './StatTile';

describe('StatTile', () => {
  it('renders label, value and accessible group name', () => {
    render(<StatTile label="Income" value="€4,300" />);
    expect(screen.getByRole('group', { name: 'Income' })).toBeInTheDocument();
    expect(screen.getByText('€4,300')).toBeInTheDocument();
  });

  it('applies the tone class and defaults to neutral', () => {
    const { rerender } = render(<StatTile label="A" value="1" />);
    expect(screen.getByTestId('stat-tile')).toHaveClass('pp-stat--neutral');
    rerender(<StatTile label="A" value="1" tone="danger" />);
    expect(screen.getByTestId('stat-tile')).toHaveClass('pp-stat--danger');
  });

  it('shows hint, badge and icon only when provided', () => {
    const { rerender } = render(<StatTile label="A" value="1" />);
    expect(screen.queryByText('Actual')).not.toBeInTheDocument();
    rerender(<StatTile label="A" value="1" hint="40% of income" badge="Actual" icon={<span data-testid="ic" />} />);
    expect(screen.getByText('40% of income')).toBeInTheDocument();
    expect(screen.getByText('Actual')).toBeInTheDocument();
    expect(screen.getByTestId('ic')).toBeInTheDocument();
  });

  it('supports a custom test id', () => {
    render(<StatTile label="A" value="1" testId="custom" />);
    expect(screen.getByTestId('custom')).toBeInTheDocument();
  });
});
