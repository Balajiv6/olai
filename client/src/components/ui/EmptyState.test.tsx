import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../i18n';
import EmptyState from './EmptyState';
import SectionTitle from './SectionTitle';
import StatChip from './StatChip';
import Skeleton from './Skeleton';
import ErrorState from './ErrorState';

describe('EmptyState', () => {
  it('shows text and action', () => {
    const onAction = vi.fn();
    render(<EmptyState icon={<i />} title="Nothing" description="Add one" actionLabel="Add" onAction={onAction} />);
    expect(screen.getByTestId('empty-state')).toHaveTextContent('Nothing');
    fireEvent.click(screen.getByTestId('empty-state-action'));
    expect(onAction).toHaveBeenCalled();
  });
  it('has no button without an action', () => {
    render(<EmptyState icon={<i />} title="Nothing" />);
    expect(screen.queryByTestId('empty-state-action')).toBeNull();
  });
});

describe('SectionTitle', () => {
  it('renders heading and optional action', () => {
    const fn = vi.fn();
    const { rerender } = render(<SectionTitle title="Ranked" />);
    expect(screen.getByRole('heading', { name: 'Ranked' })).toBeInTheDocument();
    expect(screen.queryByTestId('section-title-action')).toBeNull();
    rerender(<SectionTitle title="Ranked" action={{ label: 'All', onClick: fn }} />);
    fireEvent.click(screen.getByText('All'));
    expect(fn).toHaveBeenCalled();
  });
});

describe('StatChip', () => {
  it('shows label and value with tone', () => {
    const { rerender } = render(<StatChip label="Planned" value="10" tone="bad" testId="s" />);
    expect(screen.getByTestId('s')).toHaveClass('pp-tone-bad');
    expect(screen.getByTestId('s')).toHaveTextContent('Planned10');
    rerender(<StatChip label="a" value="b" />);
    expect(screen.getByTestId('stat-chip')).not.toHaveClass('pp-tone-bad');
  });
});

describe('Skeleton', () => {
  it('renders 3 cards by default and exposes busy status', () => {
    render(<Skeleton />);
    expect(screen.getAllByTestId('skeleton-card')).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });
  it('respects count and height', () => {
    render(<Skeleton count={6} height={60} />);
    expect(screen.getAllByTestId('skeleton-card')).toHaveLength(6);
  });
});

describe('ErrorState', () => {
  it('is an alert with optional message and retry', () => {
    const retry = vi.fn();
    const { rerender } = render(<ErrorState />);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.queryByTestId('error-state-retry')).toBeNull();
    rerender(<ErrorState message="Network down" onRetry={retry} />);
    expect(screen.getByText('Network down')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalled();
  });
});
