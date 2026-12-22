import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ItemCard from './ItemCard';

describe('ItemCard', () => {
  it('renders all slots with test ids', () => {
    render(<ItemCard title="Food" subtitle="sub" value="10" valueHint="of 20" leading={<i />} visual={<b>v</b>} actions={<button aria-label="del">x</button>} />);
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByTestId('item-card-value')).toHaveTextContent('10');
    expect(screen.getByText('of 20')).toBeInTheDocument();
    expect(screen.getByTestId('item-card-visual')).toHaveTextContent('v');
    expect(screen.getByTestId('item-card-actions')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Food' })).toBeNull();
  });
  it('clickable card is a keyboard-operable button; actions do not trigger it', () => {
    const onClick = vi.fn(); const act = vi.fn();
    render(<ItemCard testId="c" title="T" selected tone="bad" edge onClick={onClick} actions={<button aria-label="act" onClick={act}>x</button>} />);
    const card = screen.getByTestId('c');
    expect(card).toHaveAttribute('role', 'button');
    expect(card).toHaveAttribute('aria-pressed', 'true');
    expect(card).toHaveClass('pp-itemcard--selected', 'pp-itemcard--edge', 'pp-tone-bad');
    fireEvent.click(card);
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    fireEvent.keyDown(card, { key: 'a' });
    expect(onClick).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole('button', { name: 'act' }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'act' }), { key: 'Enter' });
    expect(act).toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(3);
  });
});
