import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../../i18n';
import FamilySubPage from './FamilySubPage';

vi.mock('../../../hooks/useResponsive', () => ({
  useResponsive: () => ({ isMobile: false, isTablet: false, isDesktop: true, width: 1280 }),
}));

function setup(members = ['Self', 'Spouse']) {
  const p = { members, usage: (n: string) => (n === 'Self' ? 3 : 0), onAdd: vi.fn(), onEdit: vi.fn(), onBack: vi.fn() };
  render(<FamilySubPage {...p} />);
  return p;
}

describe('FamilySubPage', () => {
  it('lists the people with how many records carry their tag', () => {
    setup();
    expect(screen.getByTestId('family-cell-0')).toHaveTextContent('Self');
    expect(screen.getByTestId('family-cell-0')).toHaveTextContent('3 records tagged');
    expect(screen.getByTestId('family-cell-1')).toHaveTextContent('0 records tagged');
    expect(screen.getByText('2 of 5 people')).toBeInTheDocument();
  });

  it('adds from the nav bar, edits by tapping a person and goes back with the chevron', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('vault-add'));
    fireEvent.click(screen.getByTestId('family-cell-1'));
    fireEvent.click(screen.getByTestId('page-header-back'));
    expect(p.onAdd).toHaveBeenCalled();
    expect(p.onEdit).toHaveBeenCalledWith(1);
    expect(p.onBack).toHaveBeenCalled();
  });

  it('stops at five people: the add button is disabled', () => {
    setup(['A', 'B', 'C', 'D', 'E']);
    expect(screen.getByTestId('vault-add')).toBeDisabled();
    expect(screen.getByTestId('vault-add')).toHaveAccessibleName(/Max 5/);
  });
});
