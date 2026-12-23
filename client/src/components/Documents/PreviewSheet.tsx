import { useEffect, useState } from 'react';
import { Button, Spin } from 'antd';
import { ExportOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import type { DocFile } from '../../utils/docVault/docIndex';
import { formatBytes, previewKind } from '../../utils/docVault/docFormat';
import { errorText } from './docText';

interface PreviewSheetProps {
  file: DocFile | null;
  load: (id: string) => Promise<Uint8Array>;
  onClose: () => void;
  onExport: (file: DocFile) => void;
}

/**
 * Shows an image or PDF. The decrypted bytes become an in-memory Blob URL that is revoked when the sheet closes or
 * the file changes; nothing decrypted is written anywhere. Other types only offer "Export a copy" (not decrypted here).
 */
export default function PreviewSheet(props: PreviewSheetProps) {
  return props.file ? <PreviewBody key={props.file.id} {...props} file={props.file} /> : null;
}

function PreviewBody({ file, load, onClose, onExport }: PreviewSheetProps & { file: DocFile }) {
  const { t, i18n } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kind = previewKind(file.mime);

  useEffect(() => {
    if (!kind) return undefined;
    let cancelled = false;
    let made: string | null = null;
    load(file.id).then((bytes) => {
      if (cancelled) return;
      // The type is forced from the index, so a disguised file is still treated as an image or a PDF.
      made = URL.createObjectURL(new Blob([bytes as BlobPart], { type: kind === 'pdf' ? 'application/pdf' : file.mime }));
      setUrl(made);
    }).catch((err) => { if (!cancelled) setError(errorText(t, err)); });
    return () => { cancelled = true; if (made) URL.revokeObjectURL(made); };
  }, [file, kind, load, t]);

  return (
    <ResponsiveModal open onClose={onClose} title={file.name} size="lg" detents="full" testId="dv-preview"
      footer={<Button icon={<ExportOutlined />} size="large" onClick={() => onExport(file)} data-testid="dv-preview-export">{t('documents.exportCopy')}</Button>}
    >
      <p className="dv-note">{formatBytes(file.size, i18n.language)}</p>
      {!kind && <p className="dv-gate__text" data-testid="dv-preview-none">{t('documents.previewUnavailable')}</p>}
      {kind && !url && !error && <div className="dv-preview__wait"><Spin /></div>}
      {error && <p className="dv-error" role="alert" data-testid="dv-preview-error">{error}</p>}
      {url && kind === 'image' && (
        <img className="dv-preview__img" src={url} alt={file.name} data-testid="dv-preview-img" onError={() => setError(t('documents.previewFailed'))} />
      )}
      {url && kind === 'pdf' && <iframe className="dv-preview__pdf" src={url} title={file.name} data-testid="dv-preview-pdf" />}
    </ResponsiveModal>
  );
}
