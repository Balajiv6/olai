import type { ReactNode } from 'react';
import { toneClass, type Tone } from './types';

export interface StatChipProps { label: ReactNode; value: ReactNode; tone?: Tone; testId?: string }

export default function StatChip({ label, value, tone = 'neutral', testId = 'stat-chip' }: StatChipProps) {
  return (
    <div className={`pp-statchip ${tone === 'neutral' ? '' : toneClass(tone)}`} data-testid={testId}>
      <span className="pp-statchip__label">{label}</span>
      <span className="pp-statchip__value">{value}</span>
    </div>
  );
}
