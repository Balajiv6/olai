import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from 'antd';
import '../../i18n';
import type { AppData } from '../../types';

const updateData = vi.fn().mockResolvedValue(undefined);
let current: Partial<AppData>;
vi.mock('../../context/AppContext', () => ({ useAppData: () => ({ data: current, updateData }) }));

import ModulesSheet from './ModulesSheet';

const doc = (over: Record<string, unknown> = {}, modules?: Record<string, boolean>) =>
  ({ homeLoan: {}, emiSchedule: [], loanTransactions: [], constructionTransactions: [], settings: { users: [], modules }, ...over }) as Partial<AppData>;

const renderSheet = () => render(<App><ModulesSheet /></App>);

beforeEach(() => updateData.mockClear());

describe('ModulesSheet', () => {
  it('a new user sees Loans off, with no data note; switching on saves the flag at once', () => {
    current = doc();
    renderSheet();
    const sw = screen.getByTestId('module-switch-loans');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByTestId('module-kept-loans')).not.toBeInTheDocument();
    fireEvent.click(sw);
    expect(updateData).toHaveBeenCalledWith({ settings: expect.objectContaining({ modules: { loans: true } }) });
  });

  it('with loan data it is on, says the data is kept, and switching off saves false without touching the data', () => {
    current = doc({ homeLoan: { loanPrincipal: 5000 } });
    renderSheet();
    const sw = screen.getByTestId('module-switch-loans');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('module-kept-loans')).toHaveTextContent('Your data is kept');
    fireEvent.click(sw);
    const arg = updateData.mock.calls[0][0] as Partial<AppData>;
    expect(arg.settings!.modules).toEqual({ loans: false });
    expect(arg).not.toHaveProperty('homeLoan');
    expect(arg).not.toHaveProperty('emiSchedule');
  });
});
