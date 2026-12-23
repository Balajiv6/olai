import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '../../i18n';
import HistoryStrip from './HistoryStrip';
import { buildMonthSeries } from '../../utils/expensesView';

vi.mock('../../context/PrivacyContext', () => ({
  useMask: () => ({ masked: true, mask: () => '••••' }),
}));

const expenses = [{ name: 'Rent', amounts: { default: 1000 }, source: 'salary' as const }];
const actuals = [{ name: 'Rent', planned: 1000, actual: 1100, month: 'December 2026' }];
const points = buildMonthSeries(expenses, actuals, [new Date(2026, 10, 1), new Date(2026, 11, 1)], new Date(2026, 11, 20));

describe('HistoryStrip with amounts hidden', () => {
  it('masks every amount: the difference, the average and the spoken labels', () => {
    render(<HistoryStrip points={points} selectedIso="2026-12" locale="en" format={(n) => `$${n}`} onSelect={() => {}} />);
    const dec = screen.getByTestId('strip-month-2026-12');
    expect(dec).toHaveTextContent('Over');
    expect(dec).not.toHaveTextContent('$');
    expect(dec.getAttribute('aria-label')).not.toMatch(/\$/);
    expect(screen.getByTestId('history-average')).not.toHaveTextContent('$');
    expect(screen.getByTestId('history-average')).toHaveTextContent('••');
  });
});
