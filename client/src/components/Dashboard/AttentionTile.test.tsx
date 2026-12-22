import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AttentionTile from './AttentionTile';

describe('AttentionTile', () => {
  it('is one button with the title, optional sub-line and a tone class', () => {
    const onClick = vi.fn();
    render(<AttentionTile testId="attn-x" tone="bad" icon={<i data-testid="ic" />} title="3 overdue to-dos" sub="Old +2" onClick={onClick} />);
    const b = screen.getByRole('button', { name: /3 overdue to-dos/ });
    expect(b).toBe(screen.getByTestId('attn-x'));
    expect(b).toHaveClass('pp-attn', 'pp-tone-bad');
    expect(b).toHaveTextContent('Old +2');
    expect(screen.getByTestId('ic').parentElement).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('omits the sub-line when there is none', () => {
    render(<AttentionTile testId="a" tone="warn" icon="i" title="EMI due in 3 days" onClick={() => {}} />);
    expect(screen.getByTestId('a')).toHaveClass('pp-tone-warn');
    expect(screen.getByTestId('a').querySelectorAll('.pp-attn__text > span')).toHaveLength(0);
  });
  it('caps the stagger index at 8', () => {
    render(<AttentionTile testId="a" tone="bad" icon="i" title="t" onClick={() => {}} index={30} />);
    expect(screen.getByTestId('a').style.getPropertyValue('--i')).toBe('8');
  });
});
