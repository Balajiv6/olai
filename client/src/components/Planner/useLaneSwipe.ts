import { useEffect, useRef, type RefObject } from 'react';
import { BOARD_COLUMNS, stepColumn, type BoardColumn } from '../../utils/todoView';

const MIN_DX = 56;

/** Direction of a horizontal swipe (+1 = next lane), 0 when it is too short or too vertical. RTL flips the direction. Pure. */
export function swipeStep(dx: number, dy: number, rtl = false): 1 | -1 | 0 {
  if (Math.abs(dx) <= MIN_DX || Math.abs(dx) <= 2 * Math.abs(dy)) return 0;
  const forward = dx < 0; // finger moves left = next lane in LTR
  return (forward !== rtl ? 1 : -1);
}

/**
 * Touch swipe between lanes in the narrow board (design spec 18.4b). Only acts while a lane is `display:none`, i.e.
 * while the one-lane layout is active; vertical scrolling stays native.
 */
export function useLaneSwipe(rootRef: RefObject<HTMLElement | null>, active: BoardColumn, setActive: (c: BoardColumn) => void): void {
  const activeRef = useRef(active);
  activeRef.current = active;
  const setRef = useRef(setActive);
  setRef.current = setActive;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let start: { x: number; y: number; id: number } | null = null;
    const narrow = () => Array.from(root.querySelectorAll<HTMLElement>('[data-col]')).some((l) => getComputedStyle(l).display === 'none');

    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !narrow()) return;
      if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const up = (e: PointerEvent) => {
      if (!start || start.id !== e.pointerId) return;
      const step = swipeStep(e.clientX - start.x, e.clientY - start.y, getComputedStyle(root).direction === 'rtl');
      start = null;
      if (!step) return;
      const next = stepColumn(activeRef.current, step);
      if (next && BOARD_COLUMNS.includes(next)) setRef.current(next);
    };
    const cancel = () => { start = null; };
    root.addEventListener('pointerdown', down);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', cancel);
    return () => {
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('pointerup', up);
      root.removeEventListener('pointercancel', cancel);
    };
  }, [rootRef]);
}
