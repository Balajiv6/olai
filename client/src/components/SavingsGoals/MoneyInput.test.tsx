import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MoneyInput from './MoneyInput';

function Harness({ onValue }: { onValue: (n: number) => void }) {
  const [v, setV] = useState(100);
  return <MoneyInput data-testid="money" value={v} onChange={(n) => { setV(n); onValue(n); }} />;
}

describe('MoneyInput', () => {
  it('shows two decimals at rest', () => {
    render(<Harness onValue={vi.fn()} />);
    expect(screen.getByTestId('money')).toHaveValue('100.00');
  });
  it('stays empty after clearing and replaces instead of appending to 0.00', async () => {
    const onValue = vi.fn();
    const user = userEvent.setup();
    render(<Harness onValue={onValue} />);
    const input = screen.getByTestId('money');
    await user.click(input);
    await user.clear(input);
    expect(input).toHaveValue('');
    expect(onValue).toHaveBeenLastCalledWith(0); // the parent still gets a number
    await user.keyboard('42');
    expect(input).toHaveValue('42');
    expect(onValue).toHaveBeenLastCalledWith(42);
    await user.tab();
    expect(input).toHaveValue('42.00');
  });
  it('leaving the field empty returns to 0.00', async () => {
    const user = userEvent.setup();
    render(<Harness onValue={vi.fn()} />);
    const input = screen.getByTestId('money');
    await user.click(input);
    await user.clear(input);
    await user.tab();
    expect(input).toHaveValue('0.00');
  });
});
