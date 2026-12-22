import type { CSSProperties, ReactNode } from 'react';
import { RightOutlined } from '@ant-design/icons';
import { toneClass, type Tone } from '../ui/types';

export interface AttentionTileProps {
  testId: string;
  tone: Tone;
  icon: ReactNode;
  /** Text includes the tone word ("overdue"), so meaning is never colour alone. */
  title: string;
  sub?: string;
  onClick: () => void;
  index?: number;
}

/** Full-width conditional row: icon, two lines of text, chevron, 3px tone bar on the start edge. */
export default function AttentionTile({ testId, tone, icon, title, sub, onClick, index = 0 }: AttentionTileProps) {
  return (
    <button type="button" className={`pp-attn pp-spot ${toneClass(tone)}`} data-testid={testId} style={{ '--i': Math.min(index, 8) } as CSSProperties} onClick={onClick}>
      <span className="pp-attn__icon" aria-hidden="true">{icon}</span>
      <span className="pp-attn__text">
        <strong>{title}</strong>
        {sub && <span>{sub}</span>}
      </span>
      <RightOutlined className="pp-attn__chev" aria-hidden="true" />
    </button>
  );
}
