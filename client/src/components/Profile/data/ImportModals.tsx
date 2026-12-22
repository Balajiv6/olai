import { useState } from 'react';
import { Button, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { BackupError } from '../../../utils/backupCrypto';
import { SHARE_CATEGORIES, bundleCounts, totalCount, type ShareBundle, type ShareCategory } from '../../../utils/shareBundle';
import { Chip, ResponsiveModal } from '../../ui';
import { Field } from '../forms';

const ERROR_KEY: Record<string, string> = {
  'wrong-password': 'dataLife.wrongPassword', corrupt: 'dataLife.fileCorrupt', 'unsupported-version': 'dataLife.unsupportedVersion', invalid: 'profileMsg.importInvalid',
};

/** Asks for the password of an encrypted file; `onSubmit` throws a BackupError, which is shown inline so the user can retry. */
type PasswordProps = { open: boolean; onSubmit: (password: string) => Promise<void>; onClose: () => void };

export function ImportPasswordModal(props: PasswordProps) {
  // Mounted only while open, so a typed password or an old error never carries over.
  return props.open ? <PasswordDialog {...props} /> : null;
}

function PasswordDialog({ open, onSubmit, onClose }: PasswordProps) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(password);
    } catch (e) {
      setError(ERROR_KEY[e instanceof BackupError ? e.code : 'invalid'] ?? ERROR_KEY.invalid);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={t('dataLife.importPasswordTitle')}
      size="sm"
      testId="import-password-modal"
      footer={(
        <div className="pp-modal-actions">
          <span className="pp-modal-actions__spacer" />
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" loading={busy} disabled={!password} onClick={() => { void submit(); }} data-testid="import-password-submit">{busy ? t('dataLife.decrypting') : t('dataLife.unlock')}</Button>
        </div>
      )}
    >
      <div className="pp-form">
        <p className="pp-muted">{t('dataLife.importPasswordHint')}</p>
        <Field label={t('dataLife.passwordLabel')}>
          <Input.Password value={password} onChange={(e) => setPassword(e.target.value)} onPressEnter={() => { void submit(); }} autoFocus autoComplete="off" data-testid="import-password-input" />
        </Field>
        {error && <p className="pp-fielderr" role="alert" data-testid="import-password-error">{t(error)}</p>}
      </div>
    </ResponsiveModal>
  );
}

export interface PendingBackup { counts: Record<string, number>; encrypted: boolean; dropped: number }

/** Confirmation before a full backup replaces the stored data: what is inside, that it replaces everything, a backup offer. */
export function BackupImportModal({ pending, onConfirm, onBackupFirst, onClose }: { pending: PendingBackup | null; onConfirm: () => void; onBackupFirst: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const rows = pending ? Object.entries(pending.counts).filter(([, n]) => n > 0) : [];
  return (
    <ResponsiveModal
      open={!!pending}
      onClose={onClose}
      title={t('dataLife.importConfirmTitle')}
      size="sm"
      testId="backup-import-modal"
      footer={(
        <div className="pp-modal-actions">
          <Button onClick={onBackupFirst} data-testid="backup-import-backup-first">{t('dataLife.importBackupFirst')}</Button>
          <span className="pp-modal-actions__spacer" />
          <Button onClick={onClose} data-testid="backup-import-cancel">{t('common.cancel')}</Button>
          <Button danger type="primary" onClick={onConfirm} data-testid="backup-import-confirm">{t('dataLife.importReplaceNow')}</Button>
        </div>
      )}
    >
      {pending && (
        <div className="pp-form">
          <p><strong>{t('dataLife.importConfirmBody')}</strong></p>
          {!pending.encrypted && <p className="pp-fielderr" role="alert" data-testid="backup-import-unencrypted">{t('dataLife.importUnencrypted')}</p>}
          <p className="pp-muted">{t('dataLife.importConfirmItems')}</p>
          <ul className="pp-cats" data-testid="backup-import-counts">
            {rows.map(([k, n]) => (
              <li key={k} className="pp-cats__row" data-testid={`backup-import-${k}`}>
                <span>{k}</span>
                <span className="pp-muted">{t('dataLife.itemCount', { count: n })}</span>
              </li>
            ))}
          </ul>
          {pending.dropped > 0 && <p className="pp-muted">{t('dataLife.importDropped', { count: pending.dropped })}</p>}
        </div>
      )}
    </ResponsiveModal>
  );
}

const CAT_KEY: Record<ShareCategory, string> = {
  calendar: 'dataLife.catCalendar', todos: 'dataLife.catTodos', savings: 'dataLife.catSavings', household: 'dataLife.catHousehold', notes: 'dataLife.catNotes',
};

/** Preview of a received share: what will be added. Merging only ever adds new items. */
export function SharePreviewModal({ bundle, onConfirm, onClose }: { bundle: ShareBundle | null; onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const counts = bundle ? bundleCounts(bundle) : null;
  const total = counts ? totalCount(counts) : 0;
  return (
    <ResponsiveModal
      open={!!bundle}
      onClose={onClose}
      title={t('dataLife.previewTitle')}
      size="sm"
      testId="share-preview-modal"
      footer={(
        <div className="pp-modal-actions">
          <span className="pp-modal-actions__spacer" />
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" disabled={total === 0} onClick={onConfirm} data-testid="share-preview-confirm">{t('dataLife.previewAdd', { count: total })}</Button>
        </div>
      )}
    >
      {bundle && counts && (
        <div className="pp-form">
          {bundle.from && <Chip tone="accent" size="sm">{t('dataLife.previewFrom', { name: bundle.from })}</Chip>}
          <p className="pp-muted">{t('dataLife.previewIntro')}</p>
          {total === 0 ? <p className="pp-muted" data-testid="share-preview-empty">{t('dataLife.previewEmpty')}</p> : (
            <ul className="pp-cats">
              {SHARE_CATEGORIES.filter((k) => counts[k] > 0).map((k) => (
                <li key={k} className="pp-cats__row" data-testid={`share-preview-${k}`}>
                  <span>{t(CAT_KEY[k])}</span>
                  <span className="pp-muted">{t('dataLife.itemCount', { count: counts[k] })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </ResponsiveModal>
  );
}
