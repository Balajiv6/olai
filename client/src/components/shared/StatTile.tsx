import React from 'react';

export type StatTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

export interface StatTileProps {
  label: string;
  value: string;
  /** Small supporting line under the value, e.g. "60% of income". */
  hint?: string;
  tone?: StatTone;
  icon?: React.ReactNode;
  /** Shown as a glossy pill, e.g. "On track". */
  badge?: string;
  testId?: string;
}

/** Glass statistic tile used for the dashboard hero and summary rows. */
export default function StatTile({ label, value, hint, tone = 'neutral', icon, badge, testId }: StatTileProps) {
  return (
    <div className={`pp-stat pp-stat--${tone}`} data-testid={testId ?? 'stat-tile'} role="group" aria-label={label}>
      <div className="pp-stat__head">
        <span className="pp-stat__label">{label}</span>
        {icon ? <span className="pp-stat__icon" aria-hidden="true">{icon}</span> : null}
      </div>
      <div className="pp-stat__value">{value}</div>
      <div className="pp-stat__foot">
        {hint ? <span className="pp-stat__hint">{hint}</span> : <span />}
        {badge ? <span className="pp-stat__badge">{badge}</span> : null}
      </div>
    </div>
  );
}
