import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FabAdd from './FabAdd';

describe('FabAdd', () => {
  it('is a labelled button that fires onClick', () => {
    const onClick = vi.fn();
    render(<FabAdd label="Add expense" onClick={onClick} />);
    const b = screen.getByRole('button', { name: 'Add expense' });
    expect(b).toHaveAttribute('data-testid', 'fab-add');
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalled();
  });
  it('supports testId override, custom icon and hidden', () => {
    const { rerender } = render(<FabAdd label="x" testId="fab-add-goal" icon={<i data-testid="ic" />} onClick={() => {}} />);
    expect(screen.getByTestId('fab-add-goal')).toBeInTheDocument();
    expect(screen.getByTestId('ic')).toBeInTheDocument();
    rerender(<FabAdd label="x" hidden onClick={() => {}} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
