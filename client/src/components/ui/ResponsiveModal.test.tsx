import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../../i18n';
import ResponsiveModal from './ResponsiveModal';
import { useResponsive } from '../../hooks/useResponsive';

vi.mock('../../hooks/useResponsive');
const mockResp = (isTablet: boolean) =>
  vi.mocked(useResponsive).mockReturnValue({ isMobile: isTablet, isTablet, isDesktop: !isTablet, width: isTablet ? 390 : 1280 });

beforeEach(() => { vi.clearAllMocks(); mockResp(false); });

describe('ResponsiveModal', () => {
  it('renders nothing when closed', () => {
    render(<ResponsiveModal open={false} onClose={() => {}} title="T">x</ResponsiveModal>);
    expect(screen.queryByTestId('responsive-modal')).toBeNull();
  });

  it('desktop: centred dialog without grabber, with a11y attributes', () => {
    render(<ResponsiveModal open onClose={() => {}} title="Edit" footer={<button>Save</button>} size="lg">body</ResponsiveModal>);
    const dlg = screen.getByRole('dialog');
    expect(dlg).toHaveAttribute('aria-modal', 'true');
    expect(dlg).toHaveAccessibleName('Edit');
    expect(screen.getByTestId('responsive-modal')).toHaveClass('pp-modal--lg');
    expect(screen.getByTestId('responsive-modal')).not.toHaveClass('pp-modal--sheet');
    expect(screen.queryByTestId('responsive-modal-grabber')).toBeNull();
    expect(screen.getByText('Save')).toBeInTheDocument();
    expect(document.body.dataset.ppModal).toBe('true');
  });

  it('mobile: bottom sheet with grabber and detent class', () => {
    mockResp(true);
    render(<ResponsiveModal open onClose={() => {}} title="Edit" detents="half" testId="m">body</ResponsiveModal>);
    expect(screen.getByTestId('m')).toHaveClass('pp-modal--sheet', 'pp-modal--half');
    expect(screen.getByTestId('m-grabber')).toBeInTheDocument();
  });

  it('closes via close button, scrim and Escape', () => {
    const onClose = vi.fn();
    render(<ResponsiveModal open onClose={onClose} title="T">b</ResponsiveModal>);
    fireEvent.click(screen.getByTestId('responsive-modal-close'));
    fireEvent.click(screen.getByTestId('responsive-modal-scrim'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('sheet dismisses on a long drag down but not a short one', () => {
    mockResp(true);
    const onClose = vi.fn();
    render(<ResponsiveModal open onClose={onClose} title="T">b</ResponsiveModal>);
    const zone = screen.getByTestId('responsive-modal-grabber').parentElement as HTMLElement;
    fireEvent.pointerMove(zone, { clientY: 500 });
    fireEvent.pointerDown(zone, { clientY: 100 });
    fireEvent.pointerMove(zone, { clientY: 140 });
    fireEvent.pointerUp(zone);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(zone, { clientY: 100 });
    fireEvent.pointerMove(zone, { clientY: 260 });
    expect(screen.getByRole('dialog').style.transform).toContain('160px');
    fireEvent.pointerUp(zone);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('traps focus with Tab and Shift+Tab', () => {
    render(<ResponsiveModal open onClose={() => {}} title="T" footer={<button>Last</button>}><input aria-label="in" /></ResponsiveModal>);
    const close = screen.getByTestId('responsive-modal-close');
    const last = screen.getByText('Last');
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'a' });
  });

  it('focuses the dialog, restores focus to the opener and clears the body flag', () => {
    const { rerender } = render(<button data-testid="opener">o</button>);
    const opener = screen.getByTestId('opener');
    opener.focus();
    rerender(<><button data-testid="opener">o</button><ResponsiveModal open onClose={() => {}} title="T">b</ResponsiveModal></>);
    expect(screen.getByRole('dialog')).toHaveFocus();
    rerender(<><button data-testid="opener">o</button><ResponsiveModal open={false} onClose={() => {}} title="T">b</ResponsiveModal></>);
    expect(opener).toHaveFocus();
    expect(document.body.dataset.ppModal).toBeUndefined();
  });
});
