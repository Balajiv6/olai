import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PlanSpentPouch from './PlanSpentPouch';

describe('PlanSpentPouch', () => {
  it('draws the planned and spent levels relative to the larger amount', () => {
    render(<PlanSpentPouch planned={200} spent={100} label="pouch" />);
    const planned = Number(screen.getByTestId('pouch-planned').getAttribute('y'));
    const spent = Number(screen.getByTestId('pouch-spent').getAttribute('y'));
    expect(planned).toBeCloseTo(46);
    expect(spent).toBeCloseTo(104);
    expect(screen.getByRole('img', { name: 'pouch' })).toBeInTheDocument();
  });
  it('over plan: spent fills the pouch and a dashed line marks the plan', () => {
    const { container } = render(<PlanSpentPouch planned={100} spent={200} label="pouch" />);
    expect(Number(screen.getByTestId('pouch-spent').getAttribute('y'))).toBeCloseTo(46);
    expect(container.querySelector('line')).not.toBeNull();
  });
  it('keeps its proportions at the tile size (72px tall, 51px wide)', () => {
    const { container } = render(<PlanSpentPouch planned={100} spent={50} label="pouch" size={72} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('height', '72');
    expect(svg).toHaveAttribute('width', '51');
    expect(svg).toHaveAttribute('viewBox', '0 0 120 170');
  });
  it('nothing planned or spent: empty pouch', () => {
    render(<PlanSpentPouch planned={0} spent={0} label="pouch" />);
    expect(screen.queryByTestId('pouch-planned')).toBeNull();
    expect(screen.queryByTestId('pouch-spent')).toBeNull();
  });
});
