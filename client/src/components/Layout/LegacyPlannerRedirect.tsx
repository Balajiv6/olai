import { Navigate, useLocation } from 'react-router-dom';

/** Old `/todos` and `/notes` URLs (bookmarks, deep links, old notifications) land on the Planner tab, keeping `add=1` and other params. */
export default function LegacyPlannerRedirect({ tab }: { tab: 'tasks' | 'notes' }) {
  const { search } = useLocation();
  const next = new URLSearchParams({ tab });
  new URLSearchParams(search).forEach((value, key) => { if (key !== 'tab') next.set(key, value); });
  return <Navigate replace to={{ pathname: '/planner', search: `?${next.toString()}` }} />;
}
