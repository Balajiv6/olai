import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Input, Spin } from 'antd';
import { FolderOpenOutlined, LockOutlined, PlusOutlined, SearchOutlined, SettingOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, GlassHeader, SegmentedTabs } from '../ui';
import type { DocVault } from '../../utils/docVault/docVault';
import {
  childrenOf, findFolder, folderPath, searchEntries, sortEntries, subtreeCounts, totalBytes,
  type DocFile, type DocFolder, type DocKind, type SortKey,
} from '../../utils/docVault/docIndex';
import { fileKind, formatBytes, guessMime } from '../../utils/docVault/docFormat';
import { useDocVault } from './useDocVault';
import { VaultSetup, VaultUnlock } from './VaultGate';
import { ActionsSheet, AddSheet, ConfirmSheet, EraseSheet, NameSheet } from './DocSheets';
import { errorText } from './docText';
import MoveSheet, { type MoveTarget } from './MoveSheet';
import PreviewSheet from './PreviewSheet';
import VaultSettingsSheet from './VaultSettingsSheet';
import Breadcrumb from './Breadcrumb';
import DocRow from './DocRow';
import './documents.css';

export type Exporter = (bytes: Uint8Array, name: string, mime: string) => Promise<void>;

type Entry = { kind: DocKind; id: string };
type NameState = { mode: 'new' } | { mode: 'rename'; kind: DocKind; id: string; initial: string };

/** The documents screen for one vault: gate (setup / unlock) and the file manager. */
export default function DocumentsView({ vault, demo = false, exporter }: { vault: DocVault | null; demo?: boolean; exporter: Exporter }) {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const { status, index, pickerOpening, pickerClosed } = useDocVault(vault, !demo);
  const [openFolderId, setFolderId] = useState<string | null>(null);
  // Back to the root when the open folder disappears (deleted elsewhere, vault locked or erased).
  const folderId = index && openFolderId && findFolder(index, openFolderId) ? openFolderId : null;
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('name');
  const [addOpen, setAddOpen] = useState(false);
  const [nameSheet, setNameSheet] = useState<NameState | null>(null);
  const [actions, setActions] = useState<Entry | null>(null);
  const [moveItem, setMoveItem] = useState<MoveTarget | null>(null);
  const [toDelete, setToDelete] = useState<Entry | null>(null);
  const [toExport, setToExport] = useState<DocFile | null>(null);
  const [preview, setPreview] = useState<DocFile | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [retryInMs, setRetryInMs] = useState(0);
  const [adding, setAdding] = useState(false);

  const dateFmt = useMemo(() => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }), [i18n.language]);

  // On lock: close everything that shows vault content and refresh the persisted back-off for the unlock screen.
  useEffect(() => {
    if (!vault) return undefined;
    const sync = () => {
      if (!vault.isUnlocked()) {
        setPreview(null); setActions(null); setMoveItem(null); setToExport(null); setToDelete(null);
        setNameSheet(null); setAddOpen(false); setSettingsOpen(false);
      }
      vault.retryInMs().then(setRetryInMs, () => setRetryInMs(0));
    };
    vault.retryInMs().then(setRetryInMs, () => setRetryInMs(0));
    return vault.onChange(sync);
  }, [vault]);

  const fail = useCallback((err: unknown) => { void message.error(errorText(t, err, vault?.maxFileBytes)); }, [message, t, vault]);
  const load = useCallback((id: string) => vault!.readFile(id), [vault]);

  const entryOf = (e: Entry | null): DocFolder | DocFile | undefined => {
    if (!e || !index) return undefined;
    return e.kind === 'folder' ? findFolder(index, e.id) : index.files.find((f) => f.id === e.id);
  };

  const addFiles = async (files: File[]) => {
    pickerClosed();
    if (!vault) return;
    setAdding(true);
    let added = 0;
    for (const file of files) {
      if (file.size > vault.maxFileBytes) { void message.error(t('documents.tooLargeFile', { size: formatBytes(vault.maxFileBytes, i18n.language), name: file.name })); continue; }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await vault.addFile(folderId, { name: file.name, mime: guessMime(file.name, file.type), bytes });
        added += 1;
      } catch (err) { fail(err); }
    }
    setAdding(false);
    if (added) void message.success(t('documents.added', { count: added }));
  };

  const exportFile = async (file: DocFile) => {
    try { await exporter(await vault!.readFile(file.id), file.name, file.mime); } catch (err) { fail(err); }
  };

  const remove = async (e: Entry) => {
    try { await vault!.remove(e.kind, e.id); } catch (err) { fail(err); }
  };

  const header = (
    <GlassHeader
      title={t('documents.title')}
      testId="dv-header"
      actions={status === 'unlocked' && (
        <>
          {!demo && (
            <button type="button" className="dv-hdrbtn pp-press" aria-label={t('documents.lockNow')} title={t('documents.lockNow')} onClick={() => vault?.lock()} data-testid="dv-lock">
              <LockOutlined />
            </button>
          )}
          {!demo && (
            <button type="button" className="dv-hdrbtn pp-press" aria-label={t('documents.settings')} title={t('documents.settings')} onClick={() => setSettingsOpen(true)} data-testid="dv-settings-open">
              <SettingOutlined />
            </button>
          )}
          <button type="button" className="dv-hdrbtn dv-hdrbtn--primary pp-press" aria-label={t('documents.add')} title={t('documents.add')} aria-haspopup="dialog" onClick={() => setAddOpen(true)} data-testid="dv-add">
            <PlusOutlined />
          </button>
        </>
      )}
    />
  );

  const fileMeta = (f: DocFile) => `${formatBytes(f.size, i18n.language)} · ${dateFmt.format(new Date(f.createdAt))}`;
  const rowsFor = (folders: DocFolder[], files: DocFile[], withPath: boolean) => (
    <ul className="dv-list" role="list" data-testid="dv-list">
      {folders.map((f) => {
        const c = subtreeCounts(index!, f.id);
        const where = withPath ? `${folderPath(index!, f.parentId).map((p) => p.name).join(' / ') || t('documents.root')} · ` : '';
        return (
          <DocRow key={f.id} icon="folder" name={f.name} meta={`${where}${t('documents.folderMeta', { folders: c.folders, files: c.files })}`} testId="dv-folder"
            onOpen={() => { setQuery(''); setFolderId(f.id); }} onMore={() => setActions({ kind: 'folder', id: f.id })} />
        );
      })}
      {files.map((f) => {
        const where = withPath ? `${folderPath(index!, f.parentId).map((p) => p.name).join(' / ') || t('documents.root')} · ` : '';
        return (
          <DocRow key={f.id} icon={fileKind(f.mime, f.name)} name={f.name} meta={`${where}${fileMeta(f)}`} testId="dv-file"
            onOpen={() => setPreview(f)} onMore={() => setActions({ kind: 'file', id: f.id })} />
        );
      })}
    </ul>
  );

  const browser = () => {
    if (!index) return null;
    const searching = query.trim().length > 0;
    const found = searching ? searchEntries(index, query) : childrenOf(index, folderId);
    const folders = sortEntries(found.folders, sort);
    const files = sortEntries(found.files, sort);
    const empty = folders.length + files.length === 0;
    return (
      <>
        {demo && <p className="dv-banner" role="status" data-testid="dv-demo">{t('documents.demoNote')}</p>}
        <div className="dv-tools">
          <Input allowClear prefix={<SearchOutlined aria-hidden="true" />} placeholder={t('documents.search')} aria-label={t('documents.search')}
            value={query} onChange={(e) => setQuery(e.target.value)} size="large" data-testid="dv-search" />
          <SegmentedTabs size="sm" ariaLabel={t('documents.sortBy')} value={sort} onChange={(v) => setSort(v as SortKey)}
            options={[
              { value: 'name', label: t('documents.sortName'), testId: 'dv-sort-name' },
              { value: 'date', label: t('documents.sortDate'), testId: 'dv-sort-date' },
              { value: 'size', label: t('documents.sortSize'), testId: 'dv-sort-size' },
            ]} />
        </div>
        {!searching && <Breadcrumb index={index} folderId={folderId} onGo={setFolderId} />}
        {adding && <p className="dv-note" role="status" data-testid="dv-adding"><Spin size="small" /> {t('documents.working')}</p>}
        {empty
          ? (searching
            ? <p className="dv-note" data-testid="dv-no-results">{t('documents.noResults')}</p>
            : <EmptyState icon={<FolderOpenOutlined />} title={t('documents.emptyTitle')} description={t('documents.emptyHint')} actionLabel={t('documents.add')} onAction={() => setAddOpen(true)} />)
          : rowsFor(folders, files, searching)}
        <p className="dv-footer" data-testid="dv-storage">{t('documents.storageUsed', { size: formatBytes(totalBytes(index), i18n.language), count: index.files.length })}</p>
        <p className="dv-note">{t('documents.notInBackup')}</p>
      </>
    );
  };

  const current = entryOf(actions);
  const deleting = entryOf(toDelete);
  const deleteCounts = toDelete?.kind === 'folder' && index && deleting ? subtreeCounts(index, toDelete.id) : null;

  return (
    <div className="dv-page" data-testid="documents-page">
      {header}
      {(status === 'loading' || !vault) && <div className="dv-wait" aria-busy="true"><Spin /></div>}
      {status === 'error' && <ErrorState message={t('documents.err.unsupported')} />}
      {status === 'absent' && vault && <VaultSetup onCreate={(pw) => vault.create(pw)} />}
      {status === 'locked' && vault && <VaultUnlock key={retryInMs} onUnlock={(pw) => vault.unlock(pw)} onForgot={() => setEraseOpen(true)} retryInMs={retryInMs} />}
      {status === 'unlocked' && browser()}

      <AddSheet open={addOpen} onClose={() => setAddOpen(false)} onNewFolder={() => setNameSheet({ mode: 'new' })}
        onFiles={(files) => { void addFiles(files); }} onPickerOpening={pickerOpening} />
      <NameSheet open={nameSheet !== null}
        title={nameSheet?.mode === 'rename' ? t('documents.rename') : t('documents.newFolder')}
        initial={nameSheet?.mode === 'rename' ? nameSheet.initial : ''}
        onClose={() => setNameSheet(null)}
        onSubmit={async (name) => {
          if (!vault || !nameSheet) return;
          if (nameSheet.mode === 'new') await vault.createFolder(folderId, name);
          else await vault.rename(nameSheet.kind, nameSheet.id, name);
        }} />
      <ActionsSheet open={!!current} title={current?.name ?? ''} kind={actions?.kind ?? 'file'} onClose={() => setActions(null)}
        onOpen={() => { if (!current || !actions) return; if (actions.kind === 'folder') { setQuery(''); setFolderId(current.id); } else setPreview(current as DocFile); }}
        onRename={() => { if (current && actions) setNameSheet({ mode: 'rename', kind: actions.kind, id: current.id, initial: current.name }); }}
        onMove={() => { if (current && actions) setMoveItem({ kind: actions.kind, id: current.id, name: current.name, parentId: current.parentId }); }}
        onDelete={() => setToDelete(actions)}
        onExport={() => { if (current && actions?.kind === 'file') setToExport(current as DocFile); }} />
      {index && <MoveSheet index={index} item={moveItem} onClose={() => setMoveItem(null)} onMove={(target) => vault!.move(moveItem!.kind, moveItem!.id, target)} />}
      <ConfirmSheet open={!!deleting} testId="dv-delete"
        title={toDelete?.kind === 'folder' ? t('documents.deleteFolderTitle') : t('documents.deleteFileTitle')}
        body={deleteCounts ? t('documents.deleteFolderBody', { name: deleting?.name, folders: deleteCounts.folders, files: deleteCounts.files }) : t('documents.deleteBody', { name: deleting?.name })}
        confirmLabel={t('documents.delete')} danger onClose={() => setToDelete(null)} onConfirm={() => { if (toDelete) void remove(toDelete); }} />
      <ConfirmSheet open={!!toExport} testId="dv-export" title={t('documents.exportWarnTitle')} body={t('documents.exportWarnBody')}
        confirmLabel={t('documents.exportConfirm')} onClose={() => setToExport(null)} onConfirm={() => { if (toExport) void exportFile(toExport); }} />
      <PreviewSheet file={preview} load={load} onClose={() => setPreview(null)} onExport={(f) => { setPreview(null); setToExport(f); }} />
      <VaultSettingsSheet open={settingsOpen} idleMinutes={Math.round((vault?.idleMs ?? 0) / 60_000)} maxFileLabel={formatBytes(vault?.maxFileBytes ?? 0, i18n.language)}
        onClose={() => setSettingsOpen(false)} onChangePassword={(cur, next) => vault!.changePassword(cur, next)} onErase={() => setEraseOpen(true)} />
      <EraseSheet open={eraseOpen} onClose={() => setEraseOpen(false)}
        onErase={async () => { await vault!.eraseAll(); setFolderId(null); void message.success(t('documents.erased')); }} />
    </div>
  );
}
