import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../i18n';
import RegionSetupScreen from './RegionSetupScreen';

const setup = () => {
  const onComplete = vi.fn();
  render(<RegionSetupScreen userName="Asha" onComplete={onComplete} />);
  return onComplete;
};

describe('RegionSetupScreen', () => {
  it('greets the user and keeps Continue disabled until the primary region is named', () => {
    setup();
    expect(screen.getByText('Hi Asha! Choose your regions and currencies.')).toBeInTheDocument();
    expect(screen.getByTestId('auth-continue')).toBeDisabled();
  });

  it('completes with one region (secondary currency falls back to base)', () => {
    const onComplete = setup();
    fireEvent.change(screen.getByTestId('region-primary-name'), { target: { value: 'Atlantis' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    expect(onComplete).toHaveBeenCalledWith([{ id: 'region1', name: 'Atlantis' }], 'EUR', 'EUR', 1);
  });

  it('suggests currencies from known region names and sends both regions', () => {
    const onComplete = setup();
    fireEvent.change(screen.getByTestId('region-primary-name'), { target: { value: 'USA' } });
    fireEvent.change(screen.getByTestId('region-secondary-name'), { target: { value: 'India' } });
    fireEvent.click(screen.getByTestId('auth-continue'));
    expect(onComplete).toHaveBeenCalledWith([{ id: 'region1', name: 'USA' }, { id: 'region2', name: 'India' }], 'USD', 'INR', 1);
  });
});
