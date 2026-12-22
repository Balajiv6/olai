import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { compareRoutes, useRouteDirection } from './useRouteDirection';
import { routeIndex } from '../components/Layout/navConfig';

describe('route direction', () => {
  it('indexes known routes and returns -1 for unknown ones', () => {
    expect(routeIndex('/dashboard')).toBe(0);
    expect(routeIndex('/nowhere')).toBe(-1);
  });
  it('compares positions', () => {
    expect(compareRoutes(0, 3)).toBe('fwd');
    expect(compareRoutes(5, 2)).toBe('back');
    expect(compareRoutes(2, 2)).toBe('none');
    expect(compareRoutes(-1, 2)).toBe('none');
  });
  it('is forward/back/none across navigations and stable on re-render', () => {
    const { result, rerender } = renderHook(({ p }) => useRouteDirection(p), { initialProps: { p: '/dashboard' } });
    expect(result.current).toBe('none');
    rerender({ p: '/expenses' });
    expect(result.current).toBe('fwd');
    rerender({ p: '/expenses' });
    expect(result.current).toBe('fwd');
    rerender({ p: '/dashboard' });
    expect(result.current).toBe('back');
    rerender({ p: '/unknown' });
    expect(result.current).toBe('none');
  });
});
