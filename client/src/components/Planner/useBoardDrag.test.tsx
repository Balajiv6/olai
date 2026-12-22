import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { useBoardDrag } from './useBoardDrag';
import { swipeStep } from './useLaneSwipe';

const rect = (left: number, top: number, w = 200, h = 400) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

function Board({ onMove, enabled = true }: { onMove: (id: string, to: string) => void; enabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { draggingId, overCol } = useBoardDrag({ rootRef: ref, enabled, onMove: onMove as never });
  return (
    <div ref={ref} data-testid="root">
      <span data-testid="state">{draggingId ?? 'none'}|{overCol ?? 'none'}</span>
      {(['planned', 'progress', 'done'] as const).map((c, i) => (
        <section key={c} data-col={c} data-testid={`lane-${c}`} ref={(el) => { if (el) el.getBoundingClientRect = () => rect(i * 210, 0); }}>
          {c === 'planned' && (
            <ul>
              <li className="pp-kb-card" data-flip-id="a" data-testid="card">
                <div className="pp-kb-card__in" data-testid="inner">
                  <button className="pp-kb-ring" data-testid="ring" type="button" />
                  <button className="pp-kb-open" data-testid="open" type="button">A</button>
                  <button className="pp-kb-menu" data-testid="menu" type="button" />
                </div>
              </li>
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

const down = (el: Element, x: number, y: number, extra = {}) => fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: x, clientY: y, ...extra });
const move = (el: Element, x: number, y: number) => fireEvent.pointerMove(el, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });
const up = (el: Element, x: number, y: number) => fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y });

describe('useBoardDrag', () => {
  it('moves a card dropped on another lane', () => {
    const onMove = vi.fn();
    render(<Board onMove={onMove} />);
    const open = screen.getByTestId('open');
    down(open, 50, 50);
    move(open, 52, 50); // below the threshold: nothing yet
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
    move(open, 260, 60);
    expect(screen.getByTestId('state')).toHaveTextContent('a|progress');
    expect(screen.getByTestId('root')).toHaveAttribute('data-dragging', 'true');
    expect(screen.getByTestId('inner')).toHaveClass('is-dragging');
    expect(screen.getByTestId('inner').style.translate).toBe('210px 10px');
    up(open, 260, 60);
    expect(onMove).toHaveBeenCalledWith('a', 'progress');
    expect(screen.getByTestId('root')).not.toHaveAttribute('data-dragging');
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
  });

  it('does not move when dropped back on its own lane or outside every lane, and springs back', () => {
    vi.useFakeTimers();
    const onMove = vi.fn();
    render(<Board onMove={onMove} />);
    const open = screen.getByTestId('open');
    down(open, 50, 50);
    move(open, 80, 120);
    up(open, 80, 120);
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByTestId('inner').style.translate).toBe('0 0');
    vi.advanceTimersByTime(300);
    expect(screen.getByTestId('inner').style.translate).toBe('');
    down(open, 50, 50);
    move(open, 900, 900);
    up(open, 900, 900);
    expect(onMove).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('Escape cancels the drag', () => {
    const onMove = vi.fn();
    render(<Board onMove={onMove} />);
    const open = screen.getByTestId('open');
    down(open, 50, 50);
    move(open, 260, 60);
    fireEvent.keyDown(window, { key: 'Escape' });
    up(open, 260, 60);
    expect(onMove).not.toHaveBeenCalled();
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
  });

  it('pointer cancel cancels the drag', () => {
    const onMove = vi.fn();
    render(<Board onMove={onMove} />);
    const open = screen.getByTestId('open');
    down(open, 50, 50);
    move(open, 260, 60);
    fireEvent.pointerCancel(open, { pointerId: 1 });
    expect(onMove).not.toHaveBeenCalled();
  });

  it('swallows the click that follows a real drag but not a plain click', () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<Board onMove={vi.fn()} />);
    const open = screen.getByTestId('open');
    open.addEventListener('click', onClick);
    down(open, 50, 50);
    move(open, 70, 50);
    up(open, 70, 50);
    fireEvent.click(open);
    expect(onClick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    down(open, 50, 50);
    up(open, 50, 50);
    fireEvent.click(open);
    expect(onClick).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('ignores touch, the status ring, the menu, other buttons, and a disabled hook', () => {
    const onMove = vi.fn();
    const { rerender } = render(<Board onMove={onMove} />);
    down(screen.getByTestId('open'), 50, 50, { pointerType: 'touch' });
    move(screen.getByTestId('open'), 260, 60);
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
    down(screen.getByTestId('ring'), 50, 50);
    move(screen.getByTestId('ring'), 260, 60);
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
    down(screen.getByTestId('menu'), 50, 50);
    move(screen.getByTestId('menu'), 260, 60);
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
    down(screen.getByTestId('open'), 50, 50, { button: 2 });
    move(screen.getByTestId('open'), 260, 60);
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
    rerender(<Board onMove={onMove} enabled={false} />);
    down(screen.getByTestId('open'), 50, 50);
    move(screen.getByTestId('open'), 260, 60);
    expect(screen.getByTestId('state')).toHaveTextContent('none|none');
    expect(onMove).not.toHaveBeenCalled();
  });

  it('autoscrolls near the viewport edge with a timer and stops on release', () => {
    vi.useFakeTimers();
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
    render(<Board onMove={vi.fn()} />);
    const open = screen.getByTestId('open');
    down(open, 50, 300);
    move(open, 60, 10);
    vi.advanceTimersByTime(50);
    expect(scrollBy).toHaveBeenCalledWith(0, -12);
    const calls = scrollBy.mock.calls.length;
    up(open, 60, 10);
    vi.advanceTimersByTime(100);
    expect(scrollBy.mock.calls.length).toBe(calls);
    scrollBy.mockRestore();
    vi.useRealTimers();
  });

  it('removes listeners and timers on unmount', () => {
    vi.useFakeTimers();
    const { unmount } = render(<Board onMove={vi.fn()} />);
    const open = screen.getByTestId('open');
    down(open, 50, 50);
    move(open, 260, 60);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});

describe('swipeStep', () => {
  it('needs a long, mostly horizontal swipe', () => {
    expect(swipeStep(-80, 5)).toBe(1);
    expect(swipeStep(80, 5)).toBe(-1);
    expect(swipeStep(-40, 0)).toBe(0);
    expect(swipeStep(-80, 60)).toBe(0);
    expect(swipeStep(0, 0)).toBe(0);
  });
  it('flips for right-to-left', () => {
    expect(swipeStep(-80, 0, true)).toBe(-1);
    expect(swipeStep(80, 0, true)).toBe(1);
  });
});
