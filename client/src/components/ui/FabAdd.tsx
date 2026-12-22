import { useRef, type ReactNode } from 'react';
import { PlusOutlined } from '@ant-design/icons';
import { useMagnetic } from '../../hooks/useMagnetic';
import { useResponsive } from '../../hooks/useResponsive';
import { useScrolledPast } from '../../hooks/useScrolledPast';

export interface FabAddProps {
  label: string;
  onClick: () => void;
  icon?: ReactNode;
  hidden?: boolean;
  /** Pages pass `fab-add-<page>`. */
  testId?: string;
}

export default function FabAdd({ label, onClick, icon, hidden, testId = 'fab-add' }: FabAddProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const { isTablet, width } = useResponsive();
  const scrolled = useScrolledPast(24);
  useMagnetic(ref);
  if (hidden) return null;
  // Extended (icon + label) on wide screens, and on phones until the page is scrolled.
  const expanded = width >= 1200 || (isTablet && !scrolled);
  return (
    <button ref={ref} type="button" className={`pp-fab pp-expbtn${expanded ? ' is-expanded' : ''}`} data-testid={testId} aria-label={label} onClick={onClick}>
      {icon ?? <PlusOutlined aria-hidden="true" />}
      <span className="pp-fab__label pp-expbtn__label">{label}</span>
    </button>
  );
}
