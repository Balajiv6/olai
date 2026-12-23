import { useState } from 'react';
import { Button } from 'antd';
import { FolderOutlined, RightOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import { childrenOf, sortEntries, subtreeIds, type DocIndex, type DocKind } from '../../utils/docVault/docIndex';
import Breadcrumb from './Breadcrumb';
import { errorText } from './docText';

export interface MoveTarget { kind: DocKind; id: string; name: string; parentId: string | null }

interface MoveSheetProps {
  index: DocIndex;
  item: MoveTarget | null;
  onClose: () => void;
  onMove: (targetId: string | null) => Promise<void>;
}

/** Folder picker: browse the tree and move the item into the folder being shown. Starts in the item's folder. */
export default function MoveSheet(props: MoveSheetProps) {
  return props.item ? <MoveSheetBody key={`${props.item.kind}-${props.item.id}`} {...props} item={props.item} /> : null;
}

function MoveSheetBody({ index, item, onClose, onMove }: MoveSheetProps & { item: MoveTarget }) {
  const { t } = useTranslation();
  const [at, setAt] = useState<string | null>(item.parentId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A folder can never be a target for itself or anything below it.
  const blocked = item.kind === 'folder' ? subtreeIds(index, item.id) : new Set<string>();
  const folders = sortEntries(childrenOf(index, at).folders, 'name').filter((f) => !blocked.has(f.id));
  const move = async () => {
    setBusy(true); setError(null);
    try { await onMove(at); onClose(); } catch (err) { setError(errorText(t, err)); } finally { setBusy(false); }
  };
  return (
    <ResponsiveModal open onClose={onClose} title={t('documents.moveTitle', { name: item.name })} size="sm" detents="half" testId="dv-move-sheet"
      footer={<Button type="primary" size="large" block disabled={at === item.parentId} loading={busy} onClick={move} data-testid="dv-move-here">{t('documents.moveHere')}</Button>}
    >
      <Breadcrumb index={index} folderId={at} onGo={setAt} testId="dv-move-crumbs" />
      <ul className="dv-list" role="list">
        {folders.map((f) => (
          <li key={f.id}>
            <button type="button" className="dv-row dv-row--plain pp-press" onClick={() => setAt(f.id)} data-testid="dv-move-folder">
              <span className="dv-row__icon dv-row__icon--folder" aria-hidden="true"><FolderOutlined /></span>
              <span className="dv-row__main"><span className="dv-row__name">{f.name}</span></span>
              <RightOutlined className="dv-row__chev" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {folders.length === 0 && <p className="dv-note">{t('documents.noSubfolders')}</p>}
      {error && <p className="dv-error" role="alert" data-testid="dv-move-error">{error}</p>}
    </ResponsiveModal>
  );
}
