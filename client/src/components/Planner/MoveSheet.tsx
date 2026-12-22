import type { ReactElement } from 'react';
import { CheckCircleOutlined, ClockCircleOutlined, DeleteOutlined, EditOutlined, InboxOutlined, StopOutlined, SyncOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import type { TodoItem } from '../../types';
import { BOARD_COLUMNS, columnOf, type BoardColumn } from '../../utils/todoView';

export const COLUMN_ICON: Record<BoardColumn, ReactElement> = {
  planned: <ClockCircleOutlined />,
  progress: <SyncOutlined />,
  done: <CheckCircleOutlined />,
};
export const COLUMN_LABEL: Record<BoardColumn, string> = {
  planned: 'todoPage.groupYetToStart',
  progress: 'todoPage.groupInProgress',
  done: 'todoPage.groupDone',
};

export interface MoveSheetProps {
  item: TodoItem | null;
  onClose: () => void;
  onMove: (id: string, to: BoardColumn) => void;
  onBlock: (id: string) => void;
  onArchive?: (item: TodoItem) => void;
  onEdit: (item: TodoItem) => void;
  onDelete: (item: TodoItem) => void;
}

/** Phone action sheet for one card: jump to any lane, block, edit, delete (design spec 18.3). */
export default function MoveSheet({ item, onClose, onMove, onBlock, onArchive, onEdit, onDelete }: MoveSheetProps) {
  const { t } = useTranslation();
  const current = item ? columnOf(item.status) : null;
  return (
    <ResponsiveModal open={!!item} onClose={onClose} title={item?.name ?? ''} size="sm" testId="move-sheet">
      {item && (
        <div className="pp-kb-sheet">
          {BOARD_COLUMNS.map((c) => (
            <button
              key={c}
              type="button"
              className="pp-menurow pp-menurow--lg pp-kb-sheet__row"
              disabled={c === current}
              aria-current={c === current ? 'true' : undefined}
              data-testid={`move-to-${c}`}
              onClick={() => { onMove(item.id, c); onClose(); }}
            >
              <span className="pp-menurow__icon" aria-hidden="true">{COLUMN_ICON[c]}</span>
              {t('planner.moveToItem', { column: t(COLUMN_LABEL[c]) })}
            </button>
          ))}
          {item.status !== 'done' && (
            <button type="button" className="pp-menurow pp-menurow--lg pp-kb-sheet__row" data-testid="menu-block" onClick={() => { onBlock(item.id); onClose(); }}>
              <span className="pp-menurow__icon" aria-hidden="true"><StopOutlined /></span>
              {t(item.status === 'blocked' ? 'planner.unblock' : 'planner.markBlocked')}
            </button>
          )}
          {item.status === 'done' && onArchive && (
            <button type="button" className="pp-menurow pp-menurow--lg pp-kb-sheet__row" data-testid="menu-archive" onClick={() => { onClose(); onArchive(item); }}>
              <span className="pp-menurow__icon" aria-hidden="true"><InboxOutlined /></span>{t('planner.archive')}
            </button>
          )}
          <button type="button" className="pp-menurow pp-menurow--lg pp-kb-sheet__row" data-testid="menu-edit" onClick={() => { onClose(); onEdit(item); }}>
            <span className="pp-menurow__icon" aria-hidden="true"><EditOutlined /></span>{t('common.edit')}
          </button>
          <button type="button" className="pp-menurow pp-menurow--lg pp-menurow--danger pp-kb-sheet__row" data-testid="menu-delete" onClick={() => { onClose(); onDelete(item); }}>
            <span className="pp-menurow__icon" aria-hidden="true"><DeleteOutlined /></span>{t('common.delete')}
          </button>
        </div>
      )}
    </ResponsiveModal>
  );
}
