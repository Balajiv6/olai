import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import OverviewTile from './OverviewTile';
import MiniRing from './MiniRing';

describe('OverviewTile', () => {
  it('is one button with the full sentence as its accessible name', () => {
    const onClick = vi.fn();
    render(<OverviewTile testId="tile-x" icon={<i data-testid="ic" />} label="Money" headline="320 left" subline="Savings rate 18%" tone="ok" ariaLabel="Money: 320 left. Open expenses" onClick={onClick} />);
    const b = screen.getByRole('button', { name: 'Money: 320 left. Open expenses' });
    expect(b).toBe(screen.getByTestId('tile-x'));
    expect(b).toHaveClass('pp-ov-tile', 'pp-tone-ok');
    expect(b).toHaveTextContent('Money');
    expect(b).toHaveTextContent('320 left');
    expect(b).toHaveTextContent('Savings rate 18%');
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('renders the optional visual as decorative and defaults to the neutral tone', () => {
    render(<OverviewTile testId="t" icon="i" label="L" headline="H" visual={<span data-testid="viz" />} ariaLabel="a" onClick={() => {}} />);
    expect(screen.getByTestId('t')).toHaveClass('pp-tone-neutral');
    expect(screen.getByTestId('viz').parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('t').querySelector('.pp-ov-tile__sub')).toBeNull();
  });
  it('omits the visual wrapper when there is no visual', () => {
    render(<OverviewTile testId="t" icon="i" label="L" headline="H" ariaLabel="a" onClick={() => {}} />);
    expect(screen.getByTestId('t').querySelector('.pp-ov-tile__visual')).toBeNull();
  });
});

describe('OverviewTile structure', () => {
  const base = { testId: 't', icon: 'i', label: 'L', headline: 'H', ariaLabel: 'a' };
  it('renders a non-interactive group when there is no onClick', () => {
    render(<OverviewTile {...base} />);
    expect(screen.getByTestId('t').tagName).toBe('DIV');
    expect(screen.getByTestId('t')).toHaveAttribute('role', 'group');
  });
  it('renders a group with its own action (no nested buttons) even when onClick is given', () => {
    const onClick = vi.fn();
    render(<OverviewTile {...base} onClick={onClick} action={<button type="button" data-testid="act">Go</button>} />);
    const tile = screen.getByTestId('t');
    expect(tile).toHaveAttribute('role', 'group');
    expect(tile.querySelectorAll('button')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('act'));
    expect(onClick).not.toHaveBeenCalled();
  });
  it('exposes attn, tile key, variant and the stagger index (capped at 8)', () => {
    render(<OverviewTile {...base} onClick={() => {}} attn tileKey="goals" variant="wide" index={20} />);
    const tile = screen.getByTestId('t');
    expect(tile).toHaveAttribute('data-attn', 'true');
    expect(tile).toHaveAttribute('data-tile', 'goals');
    expect(tile).toHaveClass('pp-ov-tile--wide');
    expect(tile.style.getPropertyValue('--i')).toBe('8');
  });
  it('omits data-attn when not promoted', () => {
    render(<OverviewTile {...base} onClick={() => {}} />);
    expect(screen.getByTestId('t')).not.toHaveAttribute('data-attn');
  });
  it('puts extra under the text for normal tiles and after the body for wide tiles', () => {
    const { unmount } = render(<OverviewTile {...base} onClick={() => {}} extra={<i data-testid="x" />} />);
    expect(screen.getByTestId('x').closest('.pp-ov-tile__text')).not.toBeNull();
    unmount();
    render(<OverviewTile {...base} onClick={() => {}} variant="wide" extra={<i data-testid="x" />} />);
    expect(screen.getByTestId('x').closest('.pp-ov-tile__text')).toBeNull();
    expect(screen.getByTestId('x').closest('.pp-ov-tile__body')).toBeNull();
  });
  it('replaces the headline row with the empty state', () => {
    render(<OverviewTile {...base} onClick={() => {}} empty={<span data-testid="e">calm</span>} visual={<b data-testid="v" />} />);
    expect(screen.getByTestId('e')).toBeInTheDocument();
    expect(screen.queryByText('H')).not.toBeInTheDocument();
    expect(screen.queryByTestId('v')).not.toBeInTheDocument();
  });
  it('uses the hero stage wrapper for the hero variant visual', () => {
    render(<OverviewTile {...base} onClick={() => {}} variant="hero" visual={<b data-testid="v" />} />);
    expect(screen.getByTestId('v').parentElement).toHaveClass('pp-ov-hero__stage');
  });
});

describe('MiniRing', () => {
  afterEach(() => { vi.useRealTimers(); });
  const C = 2 * Math.PI * 16;
  const fill = () => screen.getByTestId('mini-ring').querySelector('.pp-ov-ring__fill') as SVGCircleElement;
  const offset = () => Number(fill().getAttribute('stroke-dashoffset'));
  const settle = () => act(() => { vi.advanceTimersByTime(5); });

  it('starts empty and fills to the share on the next tick', () => {
    vi.useFakeTimers();
    render(<MiniRing value={0.25} />);
    expect(offset()).toBeCloseTo(C); // not yet filled
    settle();
    expect(offset()).toBeCloseTo(C * 0.75);
  });
  it('clamps out-of-range values and honours an explicit pixel size', () => {
    vi.useFakeTimers();
    const { rerender } = render(<MiniRing value={3} />);
    settle();
    expect(offset()).toBeCloseTo(0);
    rerender(<MiniRing value={-1} size={30} />);
    expect(offset()).toBeCloseTo(C);
    expect(screen.getByTestId('mini-ring')).toHaveAttribute('width', '30');
    expect(screen.getByTestId('mini-ring')).toHaveAttribute('height', '30');
  });
  it('fills its parent (100%) without a size', () => {
    render(<MiniRing value={0.5} />);
    expect(screen.getByTestId('mini-ring')).toHaveAttribute('width', '100%');
  });
  it('uses an accent gradient stroke by default, with a unique id per ring', () => {
    render(<><MiniRing value={0.5} /><MiniRing value={0.5} /></>);
    const rings = screen.getAllByTestId('mini-ring');
    const ids = rings.map((r) => r.querySelector('linearGradient')!.id);
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids[0].startsWith('mr')).toBe(true);
    expect(rings[0].querySelector('.pp-ov-ring__fill')!.getAttribute('stroke')).toBe(`url(#${ids[0]})`);
  });
  it('without gradient the stroke follows the surrounding tone and no defs are drawn', () => {
    render(<MiniRing value={0.5} gradient={false} />);
    expect(screen.getByTestId('mini-ring').querySelector('linearGradient')).toBeNull();
    expect(fill().getAttribute('stroke')).toBe('var(--tone)');
  });
  it('reached: ok stroke and the pop class', () => {
    const { container } = render(<MiniRing value={1} reached />);
    expect(fill().getAttribute('stroke')).toBe('var(--pp-ok)');
    expect(container.querySelector('.pp-ring')).toHaveClass('is-reached');
  });
  it('renders the centre label only when given one (0 counts as a label)', () => {
    const { container, rerender } = render(<MiniRing value={0.5} />);
    expect(container.querySelector('.pp-ring__center')).toBeNull();
    rerender(<MiniRing value={0.5} centerLabel="50%" />);
    expect(container.querySelector('.pp-ring__center')).toHaveTextContent('50%');
    rerender(<MiniRing value={0} centerLabel={0} />);
    expect(container.querySelector('.pp-ring__center')).toHaveTextContent('0');
  });
  it('clears its timer on unmount', () => {
    vi.useFakeTimers();
    const { unmount } = render(<MiniRing value={0.5} />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

