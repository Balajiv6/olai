import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useResponsive } from '../../hooks/useResponsive';

export interface ResponsiveModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  detents?: 'auto' | 'half' | 'full';
  testId?: string;
  /** Receives the header slot (between title and close) so a child can portal its action icons into the fixed header. */
  headerSlotRef?: (el: HTMLElement | null) => void;
}

const DISMISS_DISTANCE = 80;
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let openCount = 0;
let sheetCount = 0;

/** Bottom sheet on phones/tablets (<= 768px), centred modal on desktop. */
export default function ResponsiveModal({ open, onClose, title, children, footer, size = 'md', detents = 'auto', testId = 'responsive-modal', headerSlotRef }: ResponsiveModalProps) {
  const { t } = useTranslation();
  const { isTablet } = useResponsive();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const dragStart = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    opener.current = document.activeElement;
    openCount += 1;
    document.body.dataset.ppModal = 'true';
    panelRef.current?.focus();
    if (isTablet) { sheetCount += 1; document.body.classList.add('pp-sheet-open'); }
    return () => {
      if (isTablet) { sheetCount = Math.max(0, sheetCount - 1); if (sheetCount === 0) document.body.classList.remove('pp-sheet-open'); }
      openCount -= 1;
      if (openCount <= 0) { openCount = 0; delete document.body.dataset.ppModal; }
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, [open, isTablet]);

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Tab' || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panelRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };

  const onDown = (e: PointerEvent) => { dragStart.current = e.clientY; };
  const onMove = (e: PointerEvent) => {
    if (dragStart.current === null) return;
    setDragY(Math.max(0, e.clientY - dragStart.current));
  };
  const onUp = () => {
    const far = dragY > DISMISS_DISTANCE;
    dragStart.current = null;
    setDragY(0);
    if (far) onClose();
  };

  const cls = ['pp-modal', `pp-modal--${size}`, isTablet ? `pp-modal--sheet pp-modal--${detents}` : ''].filter(Boolean).join(' ');

  return createPortal(
    <div className={cls} data-testid={testId} onKeyDown={onKeyDown}>
      <div className="pp-modal__scrim" data-testid={`${testId}-scrim`} onClick={onClose} />
      <div
        ref={panelRef}
        className={`pp-modal__panel${dragY > 0 ? ' dragging' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {isTablet && (
          <div className="pp-modal__grab-zone" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <div className="pp-modal__grabber" data-testid={`${testId}-grabber`} aria-hidden="true" title={t('ui.dragToDismiss')} />
          </div>
        )}
        <div className="pp-modal__head">
          <h2 id={titleId} className="pp-modal__title">{title}</h2>
          {headerSlotRef && <div className="pp-modal__actions" ref={headerSlotRef} />}
          <button type="button" className="pp-modal__close" data-testid={`${testId}-close`} aria-label={t('common.close')} onClick={onClose}>
            <CloseOutlined />
          </button>
        </div>
        <div className="pp-modal__body">{children}</div>
        {footer && <div className="pp-modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
