import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import FormField from './FormField';

describe('FormField', () => {
  it('links the label to its control and marks required fields', () => {
    render(<FormField label="Name" required htmlFor="n"><input id="n" /></FormField>);
    expect(screen.getByLabelText('Name *')).toBeInTheDocument();
  });
  it('shows a hint, which an error replaces', () => {
    const { rerender } = render(<FormField label="A" hint="help"><input /></FormField>);
    expect(screen.getByText('help')).toBeInTheDocument();
    rerender(<FormField label="A" hint="help" error="bad"><input /></FormField>);
    expect(screen.queryByText('help')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('bad');
  });
});
