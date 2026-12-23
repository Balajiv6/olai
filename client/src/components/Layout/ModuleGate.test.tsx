import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { AppData } from '../../types';

let current: Partial<AppData> | null = null;
vi.mock('../../context/AppContext', () => ({ useAppData: () => ({ data: current }) }));

import ModuleGate from './ModuleGate';
import { visibleGroups } from './navConfig';

const doc = (over: Record<string, unknown> = {}) => ({ homeLoan: {}, emiSchedule: [], loanTransactions: [], constructionTransactions: [], settings: {}, ...over }) as Partial<AppData>;

function renderAt() {
  render(
    <MemoryRouter initialEntries={['/loans']}>
      <Routes>
        <Route path="/loans" element={<ModuleGate id="loans"><div data-testid="loans-page" /></ModuleGate>} />
        <Route path="/dashboard" element={<div data-testid="dash" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ModuleGate', () => {
  it('redirects to the dashboard when the module is off', () => {
    current = doc();
    renderAt();
    expect(screen.getByTestId('dash')).toBeInTheDocument();
    expect(screen.queryByTestId('loans-page')).not.toBeInTheDocument();
  });
  it('renders the page when the flag is on, and for an old document that already has loans', () => {
    current = doc({ settings: { modules: { loans: true } } });
    renderAt();
    expect(screen.getByTestId('loans-page')).toBeInTheDocument();
  });
  it('treats an existing loan without a flag as on', () => {
    current = doc({ homeLoan: { loanPrincipal: 1000 } });
    renderAt();
    expect(screen.getByTestId('loans-page')).toBeInTheDocument();
  });
});

describe('visibleGroups', () => {
  it('drops disabled routes from the groups and keeps the rest', () => {
    const finance = (d: string[]) => visibleGroups(d).find((g) => g.key === 'finance')!.children;
    expect(finance([])).toEqual(['/expenses', '/savings', '/loans']);
    expect(finance(['/loans'])).toEqual(['/expenses', '/savings']);
    expect(visibleGroups(['/loans']).map((g) => g.key)).toEqual(['dashboard', 'finance', 'fitness', 'productivity']);
  });
});
