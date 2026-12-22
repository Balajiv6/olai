import type { ReactNode } from 'react';

export interface SectionTitleProps {
  title: ReactNode;
  action?: { label: string; onClick: () => void };
}

export default function SectionTitle({ title, action }: SectionTitleProps) {
  return (
    <div className="pp-section-title" data-testid="section-title">
      <h2 className="pp-section-title__text">{title}</h2>
      {action && <button type="button" className="pp-section-title__action" data-testid="section-title-action" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
