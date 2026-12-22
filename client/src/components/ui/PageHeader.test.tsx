import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../i18n';
import PageHeader from './PageHeader';

describe('PageHeader', () => {
  it('renders title, subtitle and actions', () => {
    render(<PageHeader title="Expenses" subtitle="Dec" actions={<button>a</button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Expenses' })).toBeInTheDocument();
    expect(screen.getByText('Dec')).toBeInTheDocument();
    expect(screen.getByTestId('page-header-actions')).toBeInTheDocument();
    expect(screen.queryByTestId('page-header-back')).toBeNull();
  });
  it('back button and tabs', () => {
    const back = vi.fn(); const onChange = vi.fn();
    render(<PageHeader title="T" back={back} tabs={{ options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], value: 'a', onChange }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('segmented-tab-b'));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
