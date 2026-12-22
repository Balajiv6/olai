import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useActionFromQuery } from './useActionFromQuery';
import { useAddFromQuery } from './useAddFromQuery';

function Probe({ run, add }: { run: () => void; add?: () => void }) {
  useActionFromQuery('voice', run);
  useAddFromQuery(add ?? (() => undefined));
  const l = useLocation();
  return <div data-testid="loc">{l.pathname}{l.search}</div>;
}

describe('useActionFromQuery', () => {
  it('runs once for ?voice=1, clears only that param and keeps the rest', () => {
    const run = vi.fn();
    render(<MemoryRouter initialEntries={['/planner?tab=notes&voice=1']}><Probe run={run} /></MemoryRouter>);
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=notes');
    expect(screen.getByTestId('loc').textContent).not.toContain('voice');
  });
  it('does nothing without the param or with another value', () => {
    const run = vi.fn();
    render(<MemoryRouter initialEntries={['/planner?voice=0']}><Probe run={run} /></MemoryRouter>);
    expect(run).not.toHaveBeenCalled();
  });
  it('useAddFromQuery is the same behaviour for add=1', () => {
    const add = vi.fn();
    render(<MemoryRouter initialEntries={['/planner?tab=appointments&add=1']}><Probe run={vi.fn()} add={add} /></MemoryRouter>);
    expect(add).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('loc')).toHaveTextContent('/planner?tab=appointments');
    expect(screen.getByTestId('loc').textContent).not.toContain('add=1');
  });
});
