import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Button, Input } from 'antd';
import {
  CameraOutlined, DeleteOutlined, DragOutlined, EditOutlined, ExportOutlined, EyeOutlined, FolderAddOutlined, UploadOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import { MAX_NAME_LENGTH, type DocKind } from '../../utils/docVault/docIndex';
import { errorText } from './docText';

/** Nav-bar "+" menu: new folder, files from the device, camera. */
export function AddSheet({ open, onClose, onNewFolder, onFiles, onPickerOpening }: {
  open: boolean;
  onClose: () => void;
  onNewFolder: () => void;
  onFiles: (files: File[]) => void;
  onPickerOpening: () => void;
}) {
  const { t } = useTranslation();
  const filesRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const picked = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    onClose();
    if (files.length) onFiles(files);
  };
  const pick = (ref: React.RefObject<HTMLInputElement | null>) => { onPickerOpening(); ref.current?.click(); };
  return (
    <ResponsiveModal open={open} onClose={onClose} title={t('documents.addTitle')} size="sm" testId="dv-add-sheet">
      <div className="dv-actions">
        <Button icon={<FolderAddOutlined />} size="large" block onClick={() => { onClose(); onNewFolder(); }} data-testid="dv-add-folder">{t('documents.newFolder')}</Button>
        <Button icon={<UploadOutlined />} size="large" block onClick={() => pick(filesRef)} data-testid="dv-add-files">{t('documents.addFiles')}</Button>
        <Button icon={<CameraOutlined />} size="large" block onClick={() => pick(cameraRef)} data-testid="dv-add-photo">{t('documents.takePhoto')}</Button>
        <input ref={filesRef} type="file" multiple hidden data-testid="dv-input-files" onChange={picked} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden data-testid="dv-input-camera" onChange={picked} />
      </div>
    </ResponsiveModal>
  );
}

/** New folder or rename: one name field; vault errors are shown inline and keep the sheet open. */
interface NameSheetProps {
  open: boolean;
  title: string;
  initial: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}

/** Mounted only while open, so every opening starts from `initial` with no stale error. */
export function NameSheet(props: NameSheetProps) {
  return props.open ? <NameSheetBody {...props} /> : null;
}

function NameSheetBody({ title, initial, onClose, onSubmit }: NameSheetProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await onSubmit(name); onClose(); } catch (err) { setError(errorText(t, err)); } finally { setBusy(false); }
  };
  return (
    <ResponsiveModal open onClose={onClose} title={title} size="sm" testId="dv-name-sheet">
      <form className="dv-actions" onSubmit={submit} noValidate>
        <label className="dv-field">
          <span>{t('documents.name')}</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME_LENGTH} size="large" autoFocus data-testid="dv-name-input" />
        </label>
        {error && <p className="dv-error" role="alert" data-testid="dv-name-error">{error}</p>}
        <Button type="primary" htmlType="submit" size="large" block loading={busy} disabled={!name.trim()} data-testid="dv-name-save">{t('common.save')}</Button>
      </form>
    </ResponsiveModal>
  );
}

/** Row actions (more button or long press). */
export function ActionsSheet({ open, title, kind, onClose, onOpen, onRename, onMove, onDelete, onExport }: {
  open: boolean;
  title: string;
  kind: DocKind;
  onClose: () => void;
  onOpen: () => void;
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
  onExport: () => void;
}) {
  const { t } = useTranslation();
  const run = (fn: () => void) => () => { onClose(); fn(); };
  return (
    <ResponsiveModal open={open} onClose={onClose} title={title} size="sm" testId="dv-actions-sheet">
      <div className="dv-actions">
        <Button icon={<EyeOutlined />} size="large" block onClick={run(onOpen)} data-testid="dv-act-open">{t('documents.open')}</Button>
        <Button icon={<EditOutlined />} size="large" block onClick={run(onRename)} data-testid="dv-act-rename">{t('documents.rename')}</Button>
        <Button icon={<DragOutlined />} size="large" block onClick={run(onMove)} data-testid="dv-act-move">{t('documents.move')}</Button>
        {kind === 'file' && <Button icon={<ExportOutlined />} size="large" block onClick={run(onExport)} data-testid="dv-act-export">{t('documents.exportCopy')}</Button>}
        <Button danger icon={<DeleteOutlined />} size="large" block onClick={run(onDelete)} data-testid="dv-act-delete">{t('documents.delete')}</Button>
      </div>
    </ResponsiveModal>
  );
}

/** A yes/no sheet: delete confirmation and the "unencrypted copy" warning. */
export function ConfirmSheet({ open, title, body, confirmLabel, danger = false, onClose, onConfirm, testId }: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  testId: string;
}) {
  const { t } = useTranslation();
  return (
    <ResponsiveModal open={open} onClose={onClose} title={title} size="sm" testId={testId}
      footer={(
        <>
          <Button size="large" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="large" type="primary" danger={danger} onClick={() => { onClose(); onConfirm(); }} data-testid={`${testId}-ok`}>{confirmLabel}</Button>
        </>
      )}
    >
      <p className="dv-gate__text">{body}</p>
    </ResponsiveModal>
  );
}

/** Erase everything: the user types the confirmation word. */
interface EraseSheetProps { open: boolean; onClose: () => void; onErase: () => Promise<void> }

export function EraseSheet(props: EraseSheetProps) {
  return props.open ? <EraseSheetBody {...props} /> : null;
}

function EraseSheetBody({ onClose, onErase }: EraseSheetProps) {
  const { t } = useTranslation();
  const word = t('documents.eraseWord');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase();
  const erase = async () => {
    setBusy(true); setError(null);
    try { await onErase(); onClose(); } catch (err) { setError(errorText(t, err)); } finally { setBusy(false); }
  };
  return (
    <ResponsiveModal open onClose={onClose} title={t('documents.eraseTitle')} size="sm" testId="dv-erase-sheet">
      <div className="dv-actions">
        <p className="dv-gate__text">{t('documents.eraseBody')}</p>
        <label className="dv-field">
          <span>{t('documents.eraseType', { word })}</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} size="large" autoComplete="off" data-testid="dv-erase-input" />
        </label>
        {error && <p className="dv-error" role="alert">{error}</p>}
        <Button danger type="primary" size="large" block disabled={!ok} loading={busy} onClick={erase} data-testid="dv-erase-confirm">{t('documents.eraseAll')}</Button>
      </div>
    </ResponsiveModal>
  );
}
