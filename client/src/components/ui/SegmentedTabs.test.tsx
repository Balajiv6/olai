import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SegmentedTabs from './SegmentedTabs';

const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B', testId: 'custom-b' }, { value: 'c', label: 'C' }];

describe('SegmentedTabs', () => {
  it('has tablist/tab roles, roving tabindex and thumb position', () => {
    render(<SegmentedTabs options={options} value="b" onChange={() => {}} ariaLabel="View" />);
    expect(screen.getByRole('tablist', { name: 'View' })).toHaveStyle({ '--n': '3', '--i': '1' });
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    expect(tabs.map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
    expect(screen.getByTestId('segmented-tab-a')).toBeInTheDocument();
    expect(screen.getByTestId('custom-b')).toBeInTheDocument();
  });
  it('click selects', () => {
    const onChange = vi.fn();
    render(<SegmentedTabs options={options} value="a" onChange={onChange} block={false} size="sm" />);
    fireEvent.click(screen.getByTestId('segmented-tab-c'));
    expect(onChange).toHaveBeenCalledWith('c');
    expect(screen.getByTestId('segmented-tabs')).toHaveClass('pp-seg--inline', 'pp-seg--sm');
  });
  it('arrow, Home and End keys move selection with wraparound and focus', () => {
    const onChange = vi.fn();
    render(<SegmentedTabs options={options} value="a" onChange={onChange} />);
    const list = screen.getByRole('tablist');
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(screen.getByTestId('segmented-tab-c')).toHaveFocus();
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('b');
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    fireEvent.keyDown(list, { key: 'ArrowUp' });
    fireEvent.keyDown(list, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('c');
    fireEvent.keyDown(list, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('a');
    const n = onChange.mock.calls.length;
    fireEvent.keyDown(list, { key: 'x' });
    expect(onChange).toHaveBeenCalledTimes(n);
  });
  it('falls back to first option for unknown value', () => {
    render(<SegmentedTabs options={options} value="zzz" onChange={() => {}} />);
    expect(screen.getByRole('tablist')).toHaveStyle({ '--i': '0' });
  });
});
