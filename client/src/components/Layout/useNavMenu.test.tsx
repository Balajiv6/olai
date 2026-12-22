import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, renderHook, screen, fireEvent } from '@testing-library/react';
import { useNavMenuState } from './useNavMenu';

const KEYS = ['finance', 'fitness', 'productivity'];
const mouse = { pointerType: 'mouse' } as never;
const touch = { pointerType: 'touch' } as never;

const setHover = (on: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: on && q.includes('hover: hover'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
};
const original = window.matchMedia;

beforeEach(() => { vi.useFakeTimers(); setHover(true); });
afterEach(() => { vi.useRealTimers(); window.matchMedia = original; });

const mount = () => renderHook(() => useNavMenuState(KEYS));
const adv = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('useNavMenuState hover intent', () => {
  it('opens a group only after 80ms of hovering', () => {
    const { result } = mount();
    act(() => result.current.bind('finance').onPointerEnter(mouse));
    adv(79);
    expect(result.current.openKey).toBeNull();
    adv(2);
    expect(result.current.openKey).toBe('finance');
  });

  it('cancels the pending open when the pointer leaves first (fly-by does not open)', () => {
    const { result } = mount();
    act(() => result.current.bind('finance').onPointerEnter(mouse));
    adv(40);
    act(() => result.current.bind('finance').onPointerLeave(mouse));
    adv(500);
    expect(result.current.openKey).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('closes 160ms after the pointer leaves an open group', () => {
    const { result } = mount();
    act(() => result.current.open('finance'));
    act(() => result.current.bind('finance').onPointerLeave(mouse));
    adv(159);
    expect(result.current.openKey).toBe('finance');
    adv(2);
    expect(result.current.openKey).toBeNull();
  });

  it('coming back before the close delay keeps the group open', () => {
    const { result } = mount();
    act(() => result.current.open('finance'));
    act(() => result.current.bind('finance').onPointerLeave(mouse));
    adv(100);
    act(() => result.current.bind('finance').onPointerEnter(mouse));
    adv(1000);
    expect(result.current.openKey).toBe('finance');
  });

  it('moving to another group while one is open switches at once', () => {
    const { result } = mount();
    act(() => result.current.open('finance'));
    act(() => result.current.bind('finance').onPointerLeave(mouse));
    act(() => result.current.bind('fitness').onPointerEnter(mouse));
    expect(result.current.openKey).toBe('fitness');
    adv(1000);
    expect(result.current.openKey).toBe('fitness');
  });

  it('ignores touch pointers and devices that cannot hover', () => {
    const { result } = mount();
    act(() => result.current.bind('finance').onPointerEnter(touch));
    adv(500);
    expect(result.current.openKey).toBeNull();
    setHover(false);
    act(() => result.current.bind('finance').onPointerEnter(mouse));
    adv(500);
    expect(result.current.openKey).toBeNull();
    act(() => result.current.open('finance'));
    act(() => result.current.bind('finance').onPointerLeave(mouse));
    adv(500);
    expect(result.current.openKey).toBe('finance'); // no hover: leaving never closes
  });

  it('a click right after a hover-open keeps it open; the next click closes it', () => {
    const { result } = mount();
    act(() => result.current.bind('finance').onPointerEnter(mouse));
    adv(100);
    expect(result.current.openKey).toBe('finance');
    act(() => result.current.toggle('finance'));
    expect(result.current.openKey).toBe('finance');
    act(() => result.current.toggle('finance'));
    expect(result.current.openKey).toBeNull();
  });

  it('click toggles and switches groups; close clears everything including pending timers', () => {
    const { result } = mount();
    act(() => result.current.toggle('finance'));
    expect(result.current.openKey).toBe('finance');
    act(() => result.current.toggle('fitness'));
    expect(result.current.openKey).toBe('fitness');
    act(() => result.current.bind('productivity').onPointerEnter(mouse));
    act(() => result.current.close());
    adv(1000);
    expect(result.current.openKey).toBeNull();
  });

  it('closes on blur to outside the group but not when focus stays inside', () => {
    const { result } = mount();
    const li = document.createElement('li');
    const inside = document.createElement('button');
    li.appendChild(inside);
    act(() => result.current.open('finance'));
    act(() => result.current.bind('finance').onBlur({ relatedTarget: inside, currentTarget: li } as never));
    expect(result.current.openKey).toBe('finance');
    act(() => result.current.bind('finance').onBlur({ relatedTarget: document.body, currentTarget: li } as never));
    expect(result.current.openKey).toBeNull();
  });

  it('clears timers on unmount', () => {
    const { result, unmount } = mount();
    act(() => result.current.bind('finance').onPointerEnter(mouse));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

function Harness({ rtl = false }: { rtl?: boolean }) {
  const menu = useNavMenuState(KEYS);
  return (
    <ul dir={rtl ? 'rtl' : 'ltr'} data-testid="list">
      <li><a className="pp-navitem" href="#d" data-nav-key="dashboard" data-testid="dash">Dash</a></li>
      {KEYS.map((k) => (
        <li key={k} className="pp-navgroup" {...menu.bind(k)} data-testid={`li-${k}`}>
          <button className="pp-navitem" data-nav-key={k} data-testid={`t-${k}`} onClick={() => menu.toggle(k)}>{k}</button>
          {menu.openKey === k && <div><button role="menuitem" data-testid={`r-${k}-1`}>1</button><button role="menuitem" data-testid={`r-${k}-2`}>2</button></div>}
        </li>
      ))}
      <li><button data-testid="outside">out</button></li>
      <span data-testid="open">{menu.openKey ?? 'none'}</span>
    </ul>
  );
}

describe('useNavMenuState keyboard and outside press', () => {
  it('ArrowRight moves focus along the bar (Dashboard link included) and wraps', () => {
    render(<Harness />);
    screen.getByTestId('dash').focus();
    fireEvent.keyDown(screen.getByTestId('li-finance'), { key: 'ArrowRight' }); // target is li, not trigger: ignored
    expect(document.activeElement).toBe(screen.getByTestId('dash'));
    const fin = screen.getByTestId('t-finance');
    fin.focus();
    fireEvent.keyDown(fin, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByTestId('t-fitness'));
    fireEvent.keyDown(screen.getByTestId('t-fitness'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(fin);
    fireEvent.keyDown(fin, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(screen.getByTestId('dash'));
    screen.getByTestId('t-productivity').focus();
    fireEvent.keyDown(screen.getByTestId('t-productivity'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getByTestId('dash'));
  });

  it('with a group open, ArrowRight opens the next group', () => {
    render(<Harness />);
    const fin = screen.getByTestId('t-finance');
    fin.focus();
    fireEvent.click(fin);
    fireEvent.keyDown(fin, { key: 'ArrowRight' });
    // jsdom does not fire blur-driven relatedTarget the way a browser does, so assert the reopen target
    expect(screen.getByTestId('open')).toHaveTextContent('fitness');
  });

  it('ArrowUp on the trigger opens the group and focuses the last row', () => {
    render(<Harness />);
    const fin = screen.getByTestId('t-finance');
    fin.focus();
    fireEvent.keyDown(fin, { key: 'ArrowUp' });
    act(() => { vi.advanceTimersByTime(5); });
    expect(document.activeElement).toBe(screen.getByTestId('r-finance-2'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByTestId('r-finance-1'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByTestId('r-finance-2'));
  });

  it('Escape with nothing open does nothing', () => {
    render(<Harness />);
    const fin = screen.getByTestId('t-finance');
    fireEvent.keyDown(fin, { key: 'Escape' });
    expect(screen.getByTestId('open')).toHaveTextContent('none');
  });

  it('a press inside a group keeps it open; a press outside closes it', () => {
    render(<Harness />);
    fireEvent.click(screen.getByTestId('t-finance'));
    fireEvent.pointerDown(screen.getByTestId('t-finance'));
    expect(screen.getByTestId('open')).toHaveTextContent('finance');
    fireEvent.pointerDown(screen.getByTestId('outside'));
    expect(screen.getByTestId('open')).toHaveTextContent('none');
  });

  it('a press with nothing open is a no-op', () => {
    render(<Harness />);
    fireEvent.pointerDown(screen.getByTestId('outside'));
    expect(screen.getByTestId('open')).toHaveTextContent('none');
  });
});
