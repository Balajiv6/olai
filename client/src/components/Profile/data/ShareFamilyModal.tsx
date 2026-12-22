import { useState } from 'react';
import { App, Button, Checkbox, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import type { AppData } from '../../../types';
import { SHARE_CATEGORIES, buildShareBundle, shareableCounts, type ShareCategory } from '../../../utils/shareBundle';
import { backupFileName, sealJson } from '../../../utils/backupCrypto';
import { brandSlug } from '../../../brand/brand';
import { fileStorage } from '../../../services/FileStorageService';
import { ResponsiveModal } from '../../ui';
import { Field } from '../forms';
import BackupPasswordFields from './BackupPasswordFields';
import { EMPTY_PASSWORD, resolvePassword, type PasswordState } from './passwordState';

const CAT_KEY: Record<ShareCategory, string> = {
  calendar: 'dataLife.catCalendar', todos: 'dataLife.catTodos', savings: 'dataLife.catSavings', household: 'dataLife.catHousehold', notes: 'dataLife.catNotes',
};

type Props = { open: boolean; data: AppData; defaultName: string; onClose: () => void };

/** Picker for "Share with family": choose categories (with counts), optional password, save a partial export file. */
export default function ShareFamilyModal(props: Props) {
  // Mounted only while open, so every opening starts from the defaults.
  return props.open ? <ShareDialog {...props} /> : null;
}

function ShareDialog({ open, data, defaultName, onClose }: Props) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const counts = shareableCounts(data);
  const [picked, setPicked] = useState<ShareCategory[]>(() => SHARE_CATEGORIES.filter((k) => counts[k] > 0));
  const [from, setFrom] = useState(defaultName);
  const [pw, setPw] = useState<PasswordState>(EMPTY_PASSWORD);
  const [busy, setBusy] = useState(false);

  const chosen = picked.filter((k) => counts[k] > 0);
  const { password, issue } = resolvePassword(pw);
  const canCreate = chosen.length > 0 && !issue && !busy;

  const create = async () => {
    if (!canCreate) return;
    setBusy(true);
    try {
      const bundle = buildShareBundle(data, chosen, from);
      const sealed = await sealJson(bundle, password);
      const name = backupFileName(brandSlug(), 'share', new Date().toISOString().slice(0, 10), sealed.encrypted);
      await fileStorage.saveTextBackup(sealed.text, name, sealed.mime);
      message.success(t('dataLife.shareSaved'));
      onClose();
    } catch {
      message.error(t('common.somethingWentWrong'));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (k: ShareCategory, on: boolean) => setPicked((p) => (on ? [...p.filter((x) => x !== k), k] : p.filter((x) => x !== k)));

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={t('dataLife.shareModalTitle')}
      size="md"
      detents="full"
      testId="share-modal"
      footer={(
        <div className="pp-modal-actions">
          <span className="pp-modal-actions__spacer" />
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="primary" disabled={!canCreate} loading={busy} onClick={() => { void create(); }} data-testid="share-create">{t('dataLife.shareCreate')}</Button>
        </div>
      )}
    >
      <div className="pp-form">
        <p className="pp-muted">{t('dataLife.shareIntro')}</p>
        <ul className="pp-cats" aria-label={t('dataLife.shareModalTitle')}>
          {SHARE_CATEGORIES.map((k) => (
            <li key={k} className="pp-cats__row">
              <Checkbox checked={chosen.includes(k)} disabled={counts[k] === 0} onChange={(e) => toggle(k, e.target.checked)} data-testid={`share-cat-${k}`}>
                {t(CAT_KEY[k])}
              </Checkbox>
              <span className="pp-muted" data-testid={`share-count-${k}`}>{t('dataLife.itemCount', { count: counts[k] })}</span>
            </li>
          ))}
        </ul>
        {chosen.length === 0 && <p className="pp-fielderr" role="alert">{t('dataLife.shareNeedsOne')}</p>}
        <Field label={t('dataLife.shareFrom')}>
          <Input value={from} onChange={(e) => setFrom(e.target.value)} maxLength={60} data-testid="share-from" />
        </Field>
        <BackupPasswordFields value={pw} onChange={setPw} />
      </div>
    </ResponsiveModal>
  );
}
