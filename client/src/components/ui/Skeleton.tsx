import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

export interface SkeletonProps { count?: number; height?: number }

/** Loading placeholder: `count` shimmering cards (3 for a list, per spec). */
export default function Skeleton({ count = 3, height = 88 }: SkeletonProps) {
  const { t } = useTranslation();
  return (
    <div className="pp-skeleton" data-testid="skeleton" role="status" aria-busy="true" aria-label={t('ui.loading')} style={{ '--pp-h': `${height}px` } as CSSProperties}>
      {Array.from({ length: count }, (_, i) => <div key={i} className="pp-skeleton__card" data-testid="skeleton-card" />)}
    </div>
  );
}
