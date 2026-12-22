import { useRef } from 'react';
import { routeIndex } from '../components/Layout/navConfig';

export type RouteDirection = 'fwd' | 'back' | 'none';

/** Pure comparison used by the hook (and its tests): unknown routes or equal positions give no direction. */
export function compareRoutes(prev: number, next: number): RouteDirection {
  if (prev < 0 || next < 0 || prev === next) return 'none';
  return next > prev ? 'fwd' : 'back';
}

/**
 * Direction of the current navigation relative to the previous route, by position in `routeOrder`.
 * Computed once per pathname change and then held, so re-renders on the same page never restart the animation.
 */
export function useRouteDirection(pathname: string): RouteDirection {
  const state = useRef<{ path: string; index: number; direction: RouteDirection }>({ path: pathname, index: routeIndex(pathname), direction: 'none' });
  if (state.current.path !== pathname) {
    const index = routeIndex(pathname);
    state.current = { path: pathname, index, direction: compareRoutes(state.current.index, index) };
  }
  return state.current.direction;
}
