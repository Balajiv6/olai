import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import LegacyPlannerRedirect from './LegacyPlannerRedirect';

function Loc() {
  const l = useLocation();
  return <div data-testid="loc">{l.pathname}{l.search}</div>;
}

const setup = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/todos" element={<LegacyPlannerRedirect tab="tasks" />} />
      <Route path="/notes" element={<LegacyPlannerRedirect tab="notes" />} />
      <Route path="/planner" element={<Loc />} />
    </Routes>
  </MemoryRouter>,
);

describe('LegacyPlannerRedirect', () => {
  it('sends /todos to the tasks tab', () => {
    setup('/todos');
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=tasks');
  });
  it('keeps add=1', () => {
    setup('/todos?add=1');
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=tasks&add=1');
  });
  it('sends /notes to the notes tab and keeps other params', () => {
    setup('/notes?add=1&x=2');
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=notes&add=1&x=2');
  });
  it('never lets a legacy ?tab= override the target tab', () => {
    setup('/notes?tab=tasks');
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=notes');
  });
});
