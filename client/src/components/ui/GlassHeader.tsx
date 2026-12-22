import type { CSSProperties, ReactNode } from 'react';
import './glassHeader.css';

export interface GlassHeaderProps {
  title: ReactNode;
  /** Pill under the title (month navigator, date). */
  pill?: ReactNode;
  /** Right side action buttons (use `.pp-expbtn`). */
  actions?: ReactNode;
  /** Compact sticky variant (mobile, once the page is scrolled). */
  stuck?: boolean;
  testId?: string;
  className?: string;
  style?: CSSProperties;
}

/** Page header with the dashboard recipe: big title, date-style pill, end actions. */
export default function GlassHeader({ title, pill, actions, stuck = false, testId = 'glass-header', className, style }: GlassHeaderProps) {
  return (
    <header className={`pp-gh${stuck ? ' is-stuck' : ''}${className ? ` ${className}` : ''}`} style={style} data-testid={testId}>
      <div className="pp-gh__text">
        <h1 className="pp-gh__title">{title}</h1>
        {pill}
      </div>
      {actions && <div className="pp-gh__actions">{actions}</div>}
    </header>
  );
}
