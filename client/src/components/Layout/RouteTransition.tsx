import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useRouteDirection } from '../../hooks/useRouteDirection';

/** Keyed wrapper: the entering page slides in from the travel direction (fwd from the end side, back from the start side). */
export default function RouteTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const direction = useRouteDirection(pathname);
  return <div key={pathname} className={`pp-route pp-route--${direction}`} data-testid="route-transition">{children}</div>;
}
