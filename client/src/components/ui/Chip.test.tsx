import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Chip from './Chip';

describe('Chip', () => {
  it('static chip is a span with tone and icon', () => {
    render(<Chip tone="ok" icon={<i data-testid="i" />} size="sm">On track</Chip>);
    const c = screen.getByTestId('chip');
    expect(c.tagName).toBe('SPAN');
    expect(c).toHaveClass('pp-tone-ok', 'pp-chip--sm');
    expect(c).toHaveTextContent('On track');
    expect(screen.getByTestId('i')).toBeInTheDocument();
  });
  it('interactive chip is a toggle button', () => {
    const onClick = vi.fn();
    render(<Chip onClick={onClick} selected>Food</Chip>);
    const b = screen.getByRole('button', { name: 'Food' });
    expect(b).toHaveAttribute('aria-pressed', 'true');
    expect(b).toHaveClass('pp-chip--click', 'pp-chip--selected');
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalled();
  });
});
