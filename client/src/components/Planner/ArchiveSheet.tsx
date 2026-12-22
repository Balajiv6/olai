import { useEffect, useMemo, useRef, useState } from 'react';
import { App, Button, Input } from 'antd';
import { DeleteOutlined, InboxOutlined, UndoOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Chip, EmptyState, ResponsiveModal, SegmentedTabs } from '../ui';
import { archiveGroups } from '../../utils/todoView';
import type { TodoItem } from '../../types';

export const AUTO_ARCHIVE_OPTIONS = [0, 7, 14, 30, 90] as const;
const SEARCH_MIN = 8;

export interface ArchiveSheetProps {
  open: boolean;
  kind: 'task' | 'appointment';
  onKindChange: (k: 'task' | 'appointment') => void;
  /** Archived items of `kind` (see `archivedOf`). */
  items: TodoItem[];
  counts: { task: number; appointment: number };
  locale: string;
  /** Short date text for an ISO date. */
  format: (date: string) => string;
  autoDays: number;
  onAutoDaysChange: (n: number) => void;
  onRestore: (ids: string[]) => void;
  onDelete: (ids: string[]) => void;
  onClose: () => void;
}

/** Archived tasks or appointments: restore, delete, empty, auto-archive setting (design spec 20.A.3). */
export default function ArchiveSheet({
  open, kind, onKindChange, items, counts, locale, format, autoDays, onAutoDaysChange, onRestore, onDelete, onClose,
}: ArchiveSheetProps) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const [query, setQuery] = useState('');
  const [leaving, setLeaving] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { const list = timers.current; return () => list.forEach(clearTimeout); }, []);
  useEffect(() => { if (!open) setQuery(''); }, [open]);
  useEffect(() => { setQuery(''); }, [kind]);

  const searchable = items.length > SEARCH_MIN;
  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => (searchable && needle ? items.filter((i) => `${i.name} ${i.category || ''}`.toLowerCase().includes(needle)) : items),
    [items, needle, searchable],
  );
  const groups = useMemo(() => archiveGroups(visible, locale), [visible, locale]);

  const restore = (id: string) => {
    setLeaving(id);
    timers.current.push(setTimeout(() => { setLeaving(null); onRestore([id]); }, 180));
  };
  const confirmDelete = (item: TodoItem) => {
    modal.confirm({
      title: t('planner.deleteConfirm', { name: item.name }),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => onDelete([item.id]),
    });
  };
  const confirmEmpty = () => {
    modal.confirm({
      title: t('planner.emptyArchiveConfirm', { count: items.length }),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => onDelete(items.map((i) => i.id)),
    });
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={t(kind === 'task' ? 'planner.archiveTitleTask' : 'planner.archiveTitleAppt')}
      size="lg"
      testId="archive-sheet"
      footer={(
        <div className="pp-ar-foot">
          <div className="pp-ar-foot__auto">
            <span id="pp-ar-auto-label" className="pp-ar-foot__label">{t('planner.autoArchive')}</span>
            <div data-testid="archive-auto">
              <SegmentedTabs
                size="sm"
                ariaLabel={t('planner.autoArchive')}
                value={String(autoDays)}
                onChange={(v) => onAutoDaysChange(Number(v))}
                options={AUTO_ARCHIVE_OPTIONS.map((n) => ({
                  value: String(n),
                  testId: `archive-auto-${n}`,
                  label: n === 0 ? t('planner.autoOff') : t('planner.autoDays', { count: n }),
                }))}
              />
            </div>
            <p className="pp-ar-foot__hint">{t('planner.autoArchiveHint')}</p>
          </div>
          <Button danger type="text" icon={<DeleteOutlined />} disabled={items.length === 0} data-testid="archive-empty-btn" onClick={confirmEmpty}>
            {t('planner.emptyArchive')}
          </Button>
        </div>
      )}
    >
      <div className="pp-ar">
        <p className="pp-ar__sub" data-testid="archive-sub">{t('planner.archiveSub', { count: items.length })}</p>
        <SegmentedTabs
          size="sm"
          ariaLabel={t('planner.archiveKindsAria')}
          value={kind}
          onChange={(v) => onKindChange(v as 'task' | 'appointment')}
          options={[
            { value: 'task', testId: 'archive-kind-task', label: <span className="pp-kb-sw">{t('todoPage.tasks')}<span className="pp-kb-count">{counts.task}</span></span> },
            { value: 'appointment', testId: 'archive-kind-appointment', label: <span className="pp-kb-sw">{t('todoPage.appointments')}<span className="pp-kb-count">{counts.appointment}</span></span> },
          ]}
        />
        {searchable && (
          <Input.Search
            className="pp-ar__search"
            allowClear
            size="large"
            placeholder={t('planner.searchArchive')}
            aria-label={t('planner.searchArchive')}
            data-testid="archive-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        {items.length === 0 ? (
          <EmptyState icon={<InboxOutlined />} title={t('planner.archiveEmptyTitle')} description={t('planner.archiveEmptyDesc')} />
        ) : (
          groups.map((g) => (
            <section key={g.key} className="pp-ar-group" data-testid={`archive-group-${g.key}`} aria-labelledby={`pp-ar-h-${g.key}`}>
              <h3 id={`pp-ar-h-${g.key}`} className="pp-ar-group__head">{g.label}</h3>
              <ul role="list" className="pp-ar-list">
                {g.items.map((item) => (
                  <li key={item.id} className="pp-ar-row" data-leaving={leaving === item.id ? 'true' : undefined} data-testid={`archive-row-${item.id}`}>
                    <div className="pp-ar-row__main">
                      <span className="pp-ar-row__title">{item.name}</span>
                      <span className="pp-ar-row__meta">
                        {item.completedAt && <span>{t('planner.completedOn', { date: format(item.completedAt) })}</span>}
                        <span>{t('planner.archivedOn', { date: format(item.archivedAt || '') })}</span>
                      </span>
                      <span className="pp-kb-chips">
                        {kind === 'appointment' && item.appointmentDate && <Chip size="sm">{format(item.appointmentDate)}</Chip>}
                        {item.category && <Chip size="sm">{item.category}</Chip>}
                        {item.priority === 'high' && <Chip size="sm" tone="bad">{t('todoPage.priorityHigh')}</Chip>}
                      </span>
                    </div>
                    <div className="pp-ar-row__actions">
                      <button type="button" className="pp-ar-btn" data-testid={`archive-restore-${item.id}`} aria-label={t('planner.restoreAria', { name: item.name })} onClick={() => restore(item.id)}>
                        <UndoOutlined aria-hidden="true" />{t('planner.restore')}
                      </button>
                      <button type="button" className="pp-ar-btn pp-ar-btn--bad" data-testid={`archive-delete-${item.id}`} aria-label={t('planner.deleteAria', { name: item.name })} onClick={() => confirmDelete(item)}>
                        <DeleteOutlined aria-hidden="true" />{t('common.delete')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </ResponsiveModal>
  );
}
