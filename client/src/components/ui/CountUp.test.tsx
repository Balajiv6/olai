import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import CountUp from './CountUp';
import { resetCountUpSession } from '../../hooks/useCountUp';

const reduced = (on: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: on && q.includes('reduce'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
};
const original = window.matchMedia;

beforeEach(() => { vi.useFakeTimers(); reduced(false); resetCountUpSession(); });
afterEach(() => { vi.useRealTimers(); window.matchMedia = original; });

describe('CountUp', () => {
  it('while counting: an aria-hidden animated span plus a visually hidden twin with the final value', () => {
    const { container } = render(<CountUp value={100} duration={400} format={(n) => `${n}%`} />);
    const spans = container.querySelectorAll('span');
    expect(spans).toHaveLength(2);
    expect(spans[0]).toHaveAttribute('aria-hidden', 'true');
    expect(spans[0]).toHaveTextContent('0%');
    expect(spans[1]).toHaveClass('pp-sr');
    expect(spans[1]).toHaveTextContent('100%');
    act(() => { vi.advanceTimersByTime(200); });
    const mid = Number(container.querySelector('[aria-hidden="true"]')!.textContent!.replace('%', ''));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
    expect(container.querySelector('.pp-sr')).toHaveTextContent('100%');
  });

  it('when idle: a single span with the formatted final value', () => {
    const { container } = render(<CountUp value={100} duration={400} format={(n) => `${n}%`} />);
    act(() => { vi.advanceTimersByTime(1000); });
    const spans = container.querySelectorAll('span');
    expect(spans).toHaveLength(1);
    expect(spans[0]).toHaveTextContent('100%');
    expect(spans[0]).not.toHaveAttribute('aria-hidden');
  });

  it('with reduced motion renders only the final value, immediately', () => {
    reduced(true);
    const { container } = render(<CountUp value={42} />);
    expect(container.querySelectorAll('span')).toHaveLength(1);
    expect(container).toHaveTextContent('42');
  });

  it('formats with the given formatter and applies the class (single-span mode)', () => {
    reduced(true);
    const { container } = render(<CountUp value={1234.5} className="big" format={(n) => `EUR ${n.toFixed(2)}`} />);
    expect(container.querySelector('span.big')).toHaveTextContent('EUR 1234.50');
  });

  it('defaults to String(value) and keeps one span for a zero that does not move', () => {
    const { container } = render(<CountUp value={0} />);
    expect(container.querySelectorAll('span')).toHaveLength(1);
    expect(container).toHaveTextContent('0');
  });

  it('retargets to a new value without replaying from zero', () => {
    const { container, rerender } = render(<CountUp value={50} duration={200} />);
    act(() => { vi.advanceTimersByTime(1000); });
    rerender(<CountUp value={80} duration={200} />);
    act(() => { vi.advanceTimersByTime(16); });
    const shown = Number(container.querySelector('[aria-hidden="true"]')!.textContent);
    expect(shown).toBeGreaterThanOrEqual(50);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(container.querySelectorAll('span')).toHaveLength(1);
    expect(container).toHaveTextContent('80');
  });

  it('honours decimals', () => {
    const { container } = render(<CountUp value={2.5} decimals={1} duration={100} />);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(container).toHaveTextContent('2.5');
  });
});
