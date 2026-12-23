import { useRef, type MouseEvent } from 'react';
import {
  FileExcelOutlined, FileImageOutlined, FileOutlined, FilePdfOutlined, FileTextOutlined, FileWordOutlined, FileZipOutlined,
  FolderOutlined, MoreOutlined, RightOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import type { FileKind } from '../../utils/docVault/docFormat';

export const LONG_PRESS_MS = 500;

const ICONS: Record<FileKind | 'folder', React.ReactNode> = {
  folder: <FolderOutlined />, pdf: <FilePdfOutlined />, image: <FileImageOutlined />, doc: <FileWordOutlined />,
  sheet: <FileExcelOutlined />, text: <FileTextOutlined />, archive: <FileZipOutlined />, other: <FileOutlined />,
};

/**
 * One list row: icon by type, name, one meta line, and a 44px "more" button. Long press (or right click) also opens
 * the actions, so nothing depends on swiping.
 */
export default function DocRow({ icon, name, meta, onOpen, onMore, testId = 'dv-row' }: {
  icon: FileKind | 'folder';
  name: string;
  meta: string;
  onOpen: () => void;
  onMore: () => void;
  testId?: string;
}) {
  const { t } = useTranslation();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const start = () => {
    fired.current = false;
    cancel();
    timer.current = setTimeout(() => { fired.current = true; onMore(); }, LONG_PRESS_MS);
  };
  const click = () => { cancel(); if (fired.current) { fired.current = false; return; } onOpen(); };
  const context = (e: MouseEvent) => { e.preventDefault(); cancel(); onMore(); };
  return (
    <li className="dv-item" data-testid={testId}>
      <button type="button" className="dv-row pp-press" onClick={click} onPointerDown={start} onPointerUp={cancel}
        onPointerLeave={cancel} onPointerCancel={cancel} onContextMenu={context}>
        <span className={`dv-row__icon dv-row__icon--${icon}`} aria-hidden="true">{ICONS[icon]}</span>
        <span className="dv-row__main">
          <span className="dv-row__name">{name}</span>
          <span className="dv-row__meta">{meta}</span>
        </span>
        {icon === 'folder' && <RightOutlined className="dv-row__chev" aria-hidden="true" />}
      </button>
      <button type="button" className="dv-more pp-press" aria-label={t('documents.more', { name })} onClick={onMore} data-testid={`${testId}-more`}>
        <MoreOutlined />
      </button>
    </li>
  );
}
