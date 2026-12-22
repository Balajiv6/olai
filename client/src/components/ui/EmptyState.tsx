import type { ReactNode } from 'react';
import { Button } from 'antd';

export interface EmptyStateProps {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="pp-empty-state" data-testid="empty-state">
      <div className="pp-empty-state__icon" aria-hidden="true">{icon}</div>
      <div className="pp-empty-state__title">{title}</div>
      {description && <div className="pp-empty-state__desc">{description}</div>}
      {actionLabel && onAction && <Button type="primary" data-testid="empty-state-action" onClick={onAction}>{actionLabel}</Button>}
    </div>
  );
}
