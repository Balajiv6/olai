import type { KeyboardEvent, ReactNode } from 'react';
import { RightOutlined } from '@ant-design/icons';
import './settingsRow.css';

export interface SettingsRowProps {
  icon?: ReactNode;
  title: ReactNode;
  /** Current value or one-line hint under the title. */
  hint?: ReactNode;
  /** Right side chip or text (for example a lock marker). */
  badge?: ReactNode;
  /** A control (Switch, segmented) instead of the chevron. */
  control?: ReactNode;
  onClick?: () => void;
  tone?: 'neutral' | 'danger';
  testId?: string;
}

/** Slim settings row: icon tile, title, value, chevron. Whole row is the tap target when it navigates. */
export default function SettingsRow({ icon, title, hint, badge, control, onClick, tone = 'neutral', testId = 'settings-row' }: SettingsRowProps) {
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); }
  };
  return (
    <div
      className={`pp-srow${onClick ? ' pp-srow--click' : ''}${tone === 'danger' ? ' pp-srow--danger' : ''}`}
      data-testid={testId}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? onKey : undefined}
    >
      {icon && <span className="pp-srow__icon" aria-hidden="true">{icon}</span>}
      <span className="pp-srow__main">
        <span className="pp-srow__title">{title}</span>
        {hint && <span className="pp-srow__hint">{hint}</span>}
      </span>
      {badge && <span className="pp-srow__badge">{badge}</span>}
      {control && <span className="pp-srow__control">{control}</span>}
      {onClick && !control && <RightOutlined className="pp-srow__chev" aria-hidden="true" />}
    </div>
  );
}
