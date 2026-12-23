import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAppData } from '../../context/AppContext';
import { isModuleOn } from '../../utils/modules';

/** Renders its children only when the optional module is on; otherwise redirects to the dashboard (no flash of the page). */
export default function ModuleGate({ id, children }: { id: string; children: ReactNode }) {
  const { data } = useAppData();
  if (!isModuleOn(data, id)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
