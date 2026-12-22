import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '../../i18n';
import MonthPill from './MonthPill';

const today = new Date(2026, 11, 20);
const dec26 = new Date(2026, 11, 1);

const setup = (over: Partial<React.ComponentProps<typeof MonthPill>> = {}) => {
  const onChange = vi.fn();
  const utils = render(<MonthPill selected={dec26} today={today} locale="en" onChange={onChange} {...over} />);
  return { onChange, ...utils };
};

describe('MonthPill', () => {
  it('shows the selected month in the locale', () => {
    setup();
    expect(screen.getByTestId('month-label')).toHaveTextContent('December 2026');
  });

  it('formats the label for nl and fr', () => {
    const { rerender, onChange } = setup({ locale: 'nl' });
    expect(screen.getByTestId('month-label')).toHaveTextContent('december 2026');
    rerender(<MonthPill selected={dec26} today={today} locale="fr" onChange={onChange} />);
    expect(screen.getByTestId('month-label')).toHaveTextContent('décembre 2026');
  });

  it('previous goes one month back on the first of the month', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByTestId('month-prev'));
    expect(onChange).toHaveBeenCalledWith(new Date(2026, 10, 1));
  });

  it('next from December rolls into January of the next year', () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByTestId('month-next'));
    expect(onChange).toHaveBeenCalledWith(new Date(2027, 0, 1));
  });

  it('previous from January rolls into December of the previous year', () => {
    const { onChange } = setup({ selected: new Date(2026, 0, 1) });
    fireEvent.click(screen.getByTestId('month-prev'));
    expect(onChange).toHaveBeenCalledWith(new Date(2025, 11, 1));
  });

  it('hides "This month" on the current month and shows it elsewhere, jumping to today first-of-month', () => {
    const { onChange, rerender } = setup();
    expect(screen.queryByTestId('month-today')).toBeNull();
    rerender(<MonthPill selected={new Date(2026, 5, 1)} today={today} locale="en" onChange={onChange} />);
    fireEvent.click(screen.getByTestId('month-today'));
    expect(onChange).toHaveBeenCalledWith(new Date(2026, 11, 1));
  });

  it('compact mode drops "This month"', () => {
    setup({ selected: new Date(2026, 5, 1), compact: true });
    expect(screen.queryByTestId('month-today')).toBeNull();
    expect(screen.getByTestId('month-prev')).toBeInTheDocument();
  });

  it('disables next at the last allowed month and not one before', () => {
    const { rerender, onChange } = setup({ selected: new Date(2027, 10, 1), maxAhead: 12 });
    expect(screen.getByTestId('month-next')).not.toBeDisabled();
    rerender(<MonthPill selected={new Date(2027, 11, 1)} today={today} locale="en" maxAhead={12} onChange={onChange} />);
    expect(screen.getByTestId('month-next')).toBeDisabled();
    fireEvent.click(screen.getByTestId('month-next'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('the label toggles the picker and picking a month reports the first of that month', async () => {
    const user = userEvent.setup();
    const { onChange } = setup();
    const lbl = screen.getByTestId('month-label');
    expect(lbl).toHaveAttribute('aria-expanded', 'false');
    await user.click(lbl);
    expect(lbl).toHaveAttribute('aria-expanded', 'true');
    const cell = await waitFor(() => {
      const c = document.querySelector('td[title="2026-03"]') as HTMLElement | null;
      if (!c) throw new Error('no cell');
      return c;
    });
    await user.click(cell);
    expect(onChange).toHaveBeenCalledWith(new Date(2026, 2, 1));
    await waitFor(() => expect(lbl).toHaveAttribute('aria-expanded', 'false'));
  });

  it('disables picker months beyond the allowed range', async () => {
    const user = userEvent.setup();
    setup({ selected: new Date(2027, 0, 1), maxAhead: 1 });
    await user.click(screen.getByTestId('month-label'));
    const ok = await waitFor(() => {
      const c = document.querySelector('td[title="2027-01"]') as HTMLElement | null;
      if (!c) throw new Error('no cell');
      return c;
    });
    expect(ok).not.toHaveClass('ant-picker-cell-disabled');
    expect(document.querySelector('td[title="2027-02"]')).toHaveClass('ant-picker-cell-disabled');
  });
});
