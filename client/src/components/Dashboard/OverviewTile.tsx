import type { CSSProperties, ReactNode } from 'react';
import { toneClass, type Tone } from '../ui/types';

export type TileKey = 'month' | 'steps' | 'todo' | 'goals' | 'week';

export interface OverviewTileProps {
  testId: string;
  icon: ReactNode;
  label: string;
  headline: ReactNode;
  subline?: ReactNode;
  /** Decorative visual (ring, bag); every visual needs a text twin in headline/subline. */
  visual?: ReactNode;
  tone?: Tone;
  /** Full sentence read by screen readers, e.g. "This month: within plan. Open expenses". */
  ariaLabel: string;
  /** Omit together with `action` to render a non-interactive group (used when the tile owns its own buttons). */
  onClick?: () => void;
  /** Own call-to-action button, rendered under the text inside a `role="group"` tile (no nested buttons). */
  action?: ReactNode;
  /** Promotes the tile to the front of the grid on mobile (CSS `order: -1`). */
  attn?: boolean;
  /** Render index, drives the staggered entrance (`--i`, capped at 8). */
  index?: number;
  /** Grid slot, rendered as `data-tile`. */
  tileKey?: TileKey;
  variant?: 'hero' | 'wide';
  /** Content under the text/visual row (to-do list, goal vessels). */
  extra?: ReactNode;
  /** Replaces the headline/visual row (calm empty states). */
  empty?: ReactNode;
}

/** Glossy dashboard tile: one button (or a group when it owns buttons) with label row, headline, sub-line and a visual. */
export default function OverviewTile({
  testId, icon, label, headline, subline, visual, tone = 'neutral', ariaLabel, onClick, action, attn, index = 0, tileKey, variant, extra, empty,
}: OverviewTileProps) {
  const cls = ['pp-ov-tile', 'pp-spot', toneClass(tone), variant ? `pp-ov-tile--${variant}` : ''].filter(Boolean).join(' ');
  const style = { '--i': Math.min(index, 8) } as CSSProperties;
  const inner = (
    <>
      <span className="pp-ov-tile__label">
        <span className="pp-ov-tile__icon" aria-hidden="true">{icon}</span>
        <span className="pp-ov-tile__labeltext">{label}</span>
      </span>
      {empty ?? (
        <span className="pp-ov-tile__body">
          <span className="pp-ov-tile__text">
            <span className="pp-ov-tile__head">{headline}</span>
            {subline && <span className="pp-ov-tile__sub">{subline}</span>}
            {extra && variant !== 'wide' && extra}
          </span>
          {visual && <span className={variant === 'hero' ? 'pp-ov-hero__stage' : 'pp-ov-tile__visual'} aria-hidden="true">{visual}</span>}
        </span>
      )}
      {extra && variant === 'wide' && extra}
    </>
  );
  const common = { className: cls, 'data-testid': testId, 'aria-label': ariaLabel, 'data-attn': attn ? 'true' : undefined, 'data-tile': tileKey, style };
  if (action || !onClick) {
    return (
      <div role="group" {...common}>
        {inner}
        {action}
      </div>
    );
  }
  return (
    <button type="button" {...common} onClick={onClick}>
      {inner}
    </button>
  );
}
