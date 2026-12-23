import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MoneyBag from './MoneyBag';

describe('MoneyBag', () => {
  it('under: calm sack with gradient fill, gloss and coin mark, no coins or alert', () => {
    const { container } = render(<MoneyBag state="under" label="Money bag: under budget" />);
    const svg = screen.getByTestId('money-bag');
    expect(svg).toHaveAttribute('data-state', 'under');
    expect(svg).toHaveClass('pp-bag', 'pp-bag--under');
    expect(svg).toHaveAttribute('role', 'img');
    expect(svg).toHaveAttribute('aria-label', 'Money bag: under budget');
    expect(container.querySelector('.pp-bag__coins')).toBeNull();
    expect(container.querySelector('.pp-bag__gloss')).not.toBeNull();
    const body = container.querySelector('.pp-bag__body path') as SVGPathElement;
    expect(body.getAttribute('fill')).toMatch(/^url\(#ppbag-/);
    expect(body.getAttribute('stroke')).toBe('var(--pp-a2)');
    expect(body.getAttribute('stroke-dasharray')).toBeNull();
    expect(container.querySelectorAll('circle[fill="var(--pp-bad)"]')).toHaveLength(0);
  });

  it('over: bulging sack, bad outline, three coins and an alert badge; the pouch wave runs inside the sack', () => {
    const { container } = render(<MoneyBag state="over" label="over" />);
    expect(screen.getByTestId('money-bag')).toHaveAttribute('data-state', 'over');
    expect(container.querySelectorAll('.pp-bag__coin')).toHaveLength(3);
    const body = container.querySelector('.pp-bag__body path') as SVGPathElement;
    expect(body.getAttribute('stroke')).toBe('var(--pp-bad)');
    expect(body.getAttribute('stroke-width')).toBe('2.5');
    expect(body.getAttribute('fill-opacity')).toBe('0.85');
    expect(container.querySelectorAll('circle[fill="var(--pp-bad)"]')).toHaveLength(1);
    expect(container.querySelector('.pp-bag__gloss')).not.toBeNull();
    expect(container.querySelector('[data-testid="bag-wave"] .pp-wave')).not.toBeNull();
  });

  it('under has no wave', () => {
    const { container } = render(<MoneyBag state="under" label="u" />);
    expect(container.querySelector('.pp-wave')).toBeNull();
  });

  it('over uses a wider sack than under', () => {
    const under = render(<MoneyBag state="under" label="u" />);
    const underD = under.container.querySelector('.pp-bag__body path')!.getAttribute('d');
    under.unmount();
    const over = render(<MoneyBag state="over" label="o" />);
    expect(over.container.querySelector('.pp-bag__body path')!.getAttribute('d')).not.toBe(underD);
  });

  it('none: dashed muted outline, no fill, no gloss, no coin mark', () => {
    const { container } = render(<MoneyBag state="none" label="none" />);
    expect(screen.getByTestId('money-bag')).toHaveAttribute('data-state', 'none');
    const body = container.querySelector('.pp-bag__body path') as SVGPathElement;
    expect(body.getAttribute('fill')).toBe('none');
    expect(body.getAttribute('fill-opacity')).toBe('0');
    expect(body.getAttribute('stroke')).toBe('var(--pp-muted)');
    expect(body.getAttribute('stroke-dasharray')).toBe('4 3');
    expect(container.querySelector('.pp-bag__gloss')).toBeNull();
    expect(container.querySelector('.pp-bag__coins')).toBeNull();
    expect(container.querySelector('.pp-bag__body g')).toBeNull();
  });

  it('size defaults to 64 px, takes a number, and takes any CSS size string', () => {
    const a = render(<MoneyBag state="under" label="a" />);
    expect(screen.getByTestId('money-bag')).toHaveAttribute('width', '64');
    expect(screen.getByTestId('money-bag')).toHaveAttribute('height', '64');
    a.unmount();
    const b = render(<MoneyBag state="under" label="b" size={120} />);
    expect(screen.getByTestId('money-bag')).toHaveAttribute('width', '120');
    b.unmount();
    render(<MoneyBag state="under" label="c" size="100%" />);
    expect(screen.getByTestId('money-bag')).toHaveAttribute('width', '100%');
    expect(screen.getByTestId('money-bag')).toHaveAttribute('height', '100%');
  });

  it('gives every bag its own gradient id so two bags never share a defs', () => {
    const { container } = render(<><MoneyBag state="under" label="a" /><MoneyBag state="over" label="b" /></>);
    const ids = Array.from(container.querySelectorAll('linearGradient')).map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
    ids.forEach((id) => expect(id).toMatch(/^ppbag-[A-Za-z0-9_-]+$/));
    const fills = Array.from(container.querySelectorAll('.pp-bag__body > path:first-child')).map((p) => p.getAttribute('fill'));
    expect(fills).toEqual(ids.map((id) => `url(#${id})`));
  });
});
