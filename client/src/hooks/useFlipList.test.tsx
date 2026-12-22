import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { useRef } from 'react';
import { parseTranslate, useFlipList } from './useFlipList';
import FlipList from '../components/ui/FlipList';

describe('useFlipList', () => {
  it('parses in-flight translate values', () => {
    expect(parseTranslate('none')).toEqual([0, 0]);
    expect(parseTranslate('')).toEqual([0, 0]);
    expect(parseTranslate('12px 30px')).toEqual([12, 30]);
    expect(parseTranslate('8px')).toEqual([8, 0]);
  });
  it('does not throw without layout and keeps the children', () => {
    const { rerender, getAllByTestId } = render(<FlipList orderKey="a|b"><div data-flip-id="a" data-testid="i" /><div data-flip-id="b" data-testid="i" /></FlipList>);
    rerender(<FlipList orderKey="b|a"><div data-flip-id="b" data-testid="i" /><div data-flip-id="a" data-testid="i" /></FlipList>);
    expect(getAllByTestId('i')).toHaveLength(2);
  });
});

describe('useFlipList axis', () => {
  const rect = (left: number, top: number) => ({ left, top, right: left + 100, bottom: top + 40, width: 100, height: 40, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

  function Lanes({ order, positions }: { order: string; positions: Record<string, [number, number]> }) {
    const ref = useRef<HTMLDivElement>(null);
    useFlipList(ref, order, { axis: 'xy', duration: 10 });
    return (
      <div ref={ref}>
        {order.split('|').map((lane, li) => (
          <ul key={li}>{lane.split(',').filter(Boolean).map((id) => (
            <li key={id} data-flip-id={id} data-testid={`c-${id}`} ref={(el) => { if (el) el.getBoundingClientRect = () => rect(...positions[id]); }} />
          ))}</ul>
        ))}
      </div>
    );
  }

  it('animates a card that moved to another lane (descendants of the root, x and y)', () => {
    const before = { a: [0, 0] as [number, number], b: [0, 50] as [number, number] };
    const { rerender, getByTestId } = render(<Lanes order="a,b|" positions={before} />);
    rerender(<Lanes order="b|a" positions={{ a: [300, 0], b: [0, 0] }} />);
    // a started at its old place (dx = -300) and b slid up (dy = +50)
    expect(getByTestId('c-a').style.translate).toBe('-300px 0px');
    expect(getByTestId('c-b').style.translate).toBe('0px 50px');
  });

  it('ignores cards in a hidden lane (empty rect) instead of animating from zero', () => {
    const hidden = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    function Hidden({ order }: { order: string }) {
      const ref = useRef<HTMLDivElement>(null);
      useFlipList(ref, order, { axis: 'xy' });
      return <div ref={ref}><ul><li data-flip-id="a" data-testid="h" ref={(el) => { if (el) el.getBoundingClientRect = () => hidden; }} /></ul></div>;
    }
    const { rerender, getByTestId } = render(<Hidden order="a" />);
    rerender(<Hidden order="a2" />);
    expect(getByTestId('h').style.translate).toBe('');
  });

  it('the default axis still only looks at direct children', () => {
    function Nested({ order }: { order: string }) {
      const ref = useRef<HTMLDivElement>(null);
      useFlipList(ref, order);
      return <div ref={ref}><ul><li data-flip-id="n" data-testid="n" ref={(el) => { if (el) el.getBoundingClientRect = () => rect(order === 'x' ? 0 : 99, 0); }} /></ul></div>;
    }
    const { rerender, getByTestId } = render(<Nested order="x" />);
    rerender(<Nested order="y" />);
    expect(getByTestId('n').style.translate).toBe('');
  });
});
