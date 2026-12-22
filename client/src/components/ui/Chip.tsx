import type { ReactNode } from 'react';
import { toneClass, type Tone } from './types';

export interface ChipProps {
  children: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  size?: 'sm' | 'md';
}

export default function Chip({ children, tone = 'neutral', icon, onClick, selected, size = 'md' }: ChipProps) {
  const cls = ['pp-chip', toneClass(tone), size === 'sm' ? 'pp-chip--sm' : '', onClick ? 'pp-chip--click' : '', selected ? 'pp-chip--selected' : ''].filter(Boolean).join(' ');
  const inner = (<>{icon && <span aria-hidden="true" style={{ display: 'inline-flex' }}>{icon}</span>}{children}</>);
  if (onClick) {
    return <button type="button" className={cls} data-testid="chip" aria-pressed={selected} onClick={onClick}>{inner}</button>;
  }
  return <span className={cls} data-testid="chip">{inner}</span>;
}
