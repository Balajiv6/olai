import { useRef, type HTMLAttributes, type ReactNode } from 'react';
import { useFlipList } from '../../hooks/useFlipList';

export interface FlipListProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Changes whenever the visual order changes (e.g. ids joined). */
  orderKey: string;
  /** Direct children must carry `data-flip-id`. */
  children: ReactNode;
}

/** A div whose children glide to their new place when `orderKey` changes. */
export default function FlipList({ orderKey, children, ...rest }: FlipListProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFlipList(ref, orderKey);
  return <div ref={ref} {...rest}>{children}</div>;
}
