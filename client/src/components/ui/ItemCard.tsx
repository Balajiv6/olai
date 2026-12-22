import type { KeyboardEvent, ReactNode } from 'react';
import { toneClass, type Tone } from './types';

export interface ItemCardProps {
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  valueHint?: ReactNode;
  visual?: ReactNode;
  leading?: ReactNode;
  tone?: Tone;
  /** Icon buttons (each needs an aria-label). */
  actions?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  /** Show the 3px start-edge accent; only use together with a text status. */
  edge?: boolean;
  testId?: string;
  /** Stable id for `FlipList` reorder animations (`data-flip-id`). */
  flipId?: string;
}

export default function ItemCard({ title, subtitle, value, valueHint, visual, leading, tone = 'neutral', actions, onClick, selected, edge, testId = 'item-card', flipId }: ItemCardProps) {
  const cls = ['pp-itemcard', 'pp-spot', toneClass(tone), onClick ? 'pp-itemcard--click' : '', selected ? 'pp-itemcard--selected' : '', edge && tone !== 'neutral' ? 'pp-itemcard--edge' : ''].filter(Boolean).join(' ');
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); }
  };
  return (
    <div
      className={cls}
      data-testid={testId}
      data-flip-id={flipId}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-pressed={onClick && selected !== undefined ? selected : undefined}
      onClick={onClick}
      onKeyDown={onClick ? onKey : undefined}
    >
      <div className="pp-itemcard__head">
        {leading && <span className="pp-itemcard__lead" aria-hidden="true">{leading}</span>}
        <div className="pp-itemcard__main">
          <div className="pp-itemcard__title">{title}</div>
          {subtitle && <div className="pp-itemcard__sub">{subtitle}</div>}
        </div>
        {(value !== undefined || valueHint !== undefined) && (
          <div className="pp-itemcard__valuebox">
            {value !== undefined && <div className="pp-itemcard__value" data-testid={`${testId}-value`}>{value}</div>}
            {valueHint !== undefined && <div className="pp-itemcard__hint">{valueHint}</div>}
          </div>
        )}
        {actions && <div className="pp-itemcard__actions" data-testid={`${testId}-actions`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{actions}</div>}
      </div>
      {visual && <div className="pp-itemcard__visual" data-testid={`${testId}-visual`}>{visual}</div>}
    </div>
  );
}
