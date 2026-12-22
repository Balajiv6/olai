import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '../../i18n';
import QuickAddButton from './QuickAddButton';

function Probe() {
  const loc = useLocation();
  return <div data-testid="loc">{loc.pathname}{loc.search}</div>;
}
const renderBtn = () => render(<MemoryRouter><QuickAddButton /><Probe /></MemoryRouter>);

describe('QuickAddButton', () => {
  it('is a dialog-opening button with an accessible name, closed at first', () => {
    renderBtn();
    const b = screen.getByTestId('dashboard-quick-add');
    expect(b).toHaveAttribute('aria-label', 'Quick add');
    expect(b).toHaveAttribute('aria-haspopup', 'dialog');
    expect(b).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('quick-add-sheet')).not.toBeInTheDocument();
  });
  it('is expanded (label shown) on desktop at the top of the page', () => {
    renderBtn();
    expect(screen.getByTestId('dashboard-quick-add')).toHaveClass('is-expanded');
  });
  it('opens a sheet with the five actions', () => {
    renderBtn();
    fireEvent.click(screen.getByTestId('dashboard-quick-add'));
    expect(screen.getByTestId('dashboard-quick-add')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('quick-add-sheet')).toBeInTheDocument();
    ['expense', 'todo', 'note', 'voice', 'measurement'].forEach((id) => expect(screen.getByTestId(`quick-add-${id}`)).toBeInTheDocument());
    expect(screen.getByTestId('quick-add-expense')).toHaveTextContent('Expense');
    expect(screen.getByTestId('quick-add-measurement')).toHaveTextContent('Measurement');
    expect(screen.getByTestId('quick-add-voice')).toHaveTextContent('Dictate');
  });
  it.each([
    ['expense', '/expenses?add=1'],
    ['todo', '/planner?tab=tasks&add=1'],
    ['note', '/planner?tab=notes&add=1'],
    ['voice', '/planner?voice=1'],
    ['measurement', '/fitness?sheet=weight'],
  ])('%s navigates to %s and closes the sheet', (id, to) => {
    renderBtn();
    fireEvent.click(screen.getByTestId('dashboard-quick-add'));
    fireEvent.click(screen.getByTestId(`quick-add-${id}`));
    expect(screen.getByTestId('loc')).toHaveTextContent(to);
    expect(screen.getByTestId('dashboard-quick-add')).toHaveAttribute('aria-expanded', 'false');
  });
  it('closes the sheet with Escape without navigating', () => {
    renderBtn();
    fireEvent.click(screen.getByTestId('dashboard-quick-add'));
    fireEvent.keyDown(screen.getByTestId('quick-add-sheet'), { key: 'Escape' });
    expect(screen.queryByTestId('quick-add-sheet')).not.toBeInTheDocument();
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\/$/);
  });
});
