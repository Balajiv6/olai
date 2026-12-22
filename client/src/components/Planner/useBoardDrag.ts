import { useEffect, useRef, useState, type RefObject } from 'react';
import { BOARD_COLUMNS, type BoardColumn } from '../../utils/todoView';

export interface BoardDragOptions {
  rootRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  onMove: (id: string, to: BoardColumn) => void;
}

const THRESHOLD = 6;
const EDGE = 56;
const SCROLL_STEP = 12;
const SPRING_BACK_MS = 220;

/**
 * Desktop pointer drag between board lanes (design spec 18.4a). Mouse and pen only; touch uses the status ring, the menu
 * and the lane swipe. Cards are found by `.pp-kb-card[data-flip-id]` inside `[data-col]` lanes. The `li` keeps its place
 * (it is the placeholder); its first child gets the `translate`. All timers are setTimeout and are cleared on unmount.
 */
export function useBoardDrag({ rootRef, enabled, onMove }: BoardDragOptions): { draggingId: string | null; overCol: BoardColumn | null } {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<BoardColumn | null>(null);
  const moveRef = useRef(onMove);
  moveRef.current = onMove;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enabled) return undefined;

    interface Drag {
      id: string; card: HTMLElement; inner: HTMLElement; from: BoardColumn; pointerId: number;
      x0: number; y0: number; started: boolean; over: BoardColumn | null; rects: Array<[BoardColumn, DOMRect]>; y: number;
    }
    let drag: Drag | null = null;
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    let backTimer: ReturnType<typeof setTimeout> | undefined;
    let swallowTimer: ReturnType<typeof setTimeout> | undefined;

    const cacheRects = () => {
      if (!drag) return;
      drag.rects = BOARD_COLUMNS.flatMap((c) => {
        const lane = root.querySelector<HTMLElement>(`[data-col="${c}"]`);
        return lane ? [[c, lane.getBoundingClientRect()] as [BoardColumn, DOMRect]] : [];
      });
    };

    const stopScroll = () => { if (scrollTimer) clearTimeout(scrollTimer); scrollTimer = undefined; };
    const tickScroll = () => {
      stopScroll();
      if (!drag || !drag.started) return;
      const h = window.innerHeight;
      const step = drag.y < EDGE ? -SCROLL_STEP : drag.y > h - EDGE ? SCROLL_STEP : 0;
      if (step) {
        window.scrollBy(0, step);
        cacheRects();
        scrollTimer = setTimeout(tickScroll, 16);
      }
    };

    const clearVisual = (springBack: boolean) => {
      if (!drag) return;
      const { inner } = drag;
      inner.classList.remove('is-dragging');
      if (springBack) {
        inner.style.transition = `translate ${SPRING_BACK_MS - 20}ms var(--pp-ease)`;
        inner.style.translate = '0 0';
        const el = inner;
        backTimer = setTimeout(() => { el.style.transition = ''; el.style.translate = ''; }, SPRING_BACK_MS);
      } else {
        inner.style.translate = '';
      }
      delete root.dataset.dragging;
    };

    const end = (commit: boolean) => {
      const d = drag;
      if (!d) return;
      stopScroll();
      try { d.card.releasePointerCapture?.(d.pointerId); } catch { /* pointer already gone */ }
      window.removeEventListener('keydown', onKey, true);
      if (d.started) {
        // swallow the click that follows the drag
        const swallow = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
        root.addEventListener('click', swallow, true);
        swallowTimer = setTimeout(() => root.removeEventListener('click', swallow, true), 0);
      }
      const target = d.over;
      const moved = commit && d.started && target && target !== d.from;
      clearVisual(!moved);
      drag = null;
      setDraggingId(null);
      setOverCol(null);
      if (moved && target) moveRef.current(d.id, target);
    };

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && drag) { e.preventDefault(); end(false); }
    }

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType === 'touch' || drag) return;
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('.pp-kb-ring, .pp-kb-menu')) return;
      const card = target.closest<HTMLElement>('.pp-kb-card');
      const lane = card?.closest<HTMLElement>('[data-col]');
      const inner = card?.firstElementChild as HTMLElement | null;
      if (!card || !lane || !inner || !card.dataset.flipId) return;
      drag = {
        id: card.dataset.flipId, card, inner, from: lane.dataset.col as BoardColumn, pointerId: e.pointerId,
        x0: e.clientX, y0: e.clientY, started: false, over: null, rects: [], y: e.clientY,
      };
      try { card.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
      window.addEventListener('keydown', onKey, true);
    };

    const onMoveEvt = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (!drag.started) {
        if (Math.hypot(dx, dy) <= THRESHOLD) return;
        drag.started = true;
        if (backTimer) clearTimeout(backTimer);
        drag.inner.style.transition = 'none';
        drag.inner.classList.add('is-dragging');
        root.dataset.dragging = 'true';
        cacheRects();
        setDraggingId(drag.id);
      }
      drag.inner.style.translate = `${dx}px ${dy}px`;
      drag.y = e.clientY;
      const hit = drag.rects.find(([, r]) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
      const over = hit ? hit[0] : null;
      if (over !== drag.over) { drag.over = over; setOverCol(over); }
      tickScroll();
    };

    const onUp = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointerId) end(true); };
    const onCancel = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointerId) end(false); };
    const onGeometry = () => cacheRects();

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMoveEvt);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onCancel);
    window.addEventListener('scroll', onGeometry, { passive: true });
    window.addEventListener('resize', onGeometry);
    return () => {
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMoveEvt);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('scroll', onGeometry);
      window.removeEventListener('resize', onGeometry);
      window.removeEventListener('keydown', onKey, true);
      stopScroll();
      if (backTimer) clearTimeout(backTimer);
      if (swallowTimer) clearTimeout(swallowTimer);
      const live = drag as Drag | null;
      if (live) { live.inner.classList.remove('is-dragging'); live.inner.style.translate = ''; live.inner.style.transition = ''; }
      delete root.dataset.dragging;
    };
  }, [rootRef, enabled]);

  return { draggingId, overCol };
}
