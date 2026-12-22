import { useState, type ReactNode } from 'react';
import { Button, Input } from 'antd';
import { CloseCircleOutlined, InfoCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { ERASE_WORD, isEraseConfirmed } from '../../../utils/eraseAll';
import { ResponsiveModal } from '../../ui';
import { Field } from '../forms';

/** What goes depends on where the data lives: the app folder on a phone, the server and this browser on the web. */
const WILL_NATIVE = ['dataLife.eraseARemain', 'dataLife.eraseB', 'dataLife.eraseC', 'dataLife.eraseD'];
const WILL_WEB = ['dataLife.eraseAWeb', 'dataLife.eraseBWeb', 'dataLife.eraseC', 'dataLife.eraseD'];
const CANNOT = ['dataLife.cantA', 'dataLife.cantB', 'dataLife.cantC'];

function Group({ icon, title, keys, tone, testId }: { icon: ReactNode; title: string; keys: string[]; tone: 'bad' | 'info'; testId: string }) {
  const { t } = useTranslation();
  return (
    <section className={`pp-elist pp-elist--${tone}`} data-testid={testId}>
      <h3 className="pp-elist__title">{icon}{title}</h3>
      <ul>{keys.map((k) => <li key={k}>{t(k)}</li>)}</ul>
    </section>
  );
}

type Props = { open: boolean; onClose: () => void; onExportFirst: () => void; onConfirm: () => void };

/** Erase everything: says what goes and what stays, then needs the typed word before it enables the red button. */
export default function EraseModal(props: Props) {
  // Mounted only while open, so the typed word never survives a close.
  return props.open ? <EraseDialog {...props} /> : null;
}

function EraseDialog({ open, onClose, onExportFirst, onConfirm }: Props) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const ok = isEraseConfirmed(typed);
  const native = Capacitor.isNativePlatform();
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={t('dataLife.eraseModalTitle')}
      size="md"
      detents="full"
      testId="erase-modal"
      footer={(
        <div className="pp-modal-actions">
          <Button onClick={onExportFirst} data-testid="erase-export-first">{t('dataLife.eraseBackupFirst')}</Button>
          <span className="pp-modal-actions__spacer" />
          <Button onClick={onClose} data-testid="erase-keep">{t('dataLife.eraseKeep')}</Button>
          <Button danger type="primary" disabled={!ok} onClick={onConfirm} data-testid="erase-confirm">{t('dataLife.eraseNow')}</Button>
        </div>
      )}
    >
      <div className="pp-form">
        <p>{t(native ? 'dataLife.eraseModalBody' : 'dataLife.eraseModalBodyWeb')}</p>
        <Group icon={<CloseCircleOutlined aria-hidden="true" />} title={t('dataLife.willErase')} keys={native ? WILL_NATIVE : WILL_WEB} tone="bad" testId="erase-will" />
        <Group icon={<InfoCircleOutlined aria-hidden="true" />} title={t('dataLife.cannotTouch')} keys={CANNOT} tone="info" testId="erase-cannot" />
        <Field label={<><WarningOutlined aria-hidden="true" /> {t('dataLife.eraseTypeLabel')}</>}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={ERASE_WORD} autoComplete="off" autoCapitalize="characters" spellCheck={false} data-testid="erase-input" />
        </Field>
        <p className="pp-muted">{t('dataLife.eraseTypeHint')}</p>
        <p className="pp-muted">{t(native ? 'dataLife.eraseNext' : 'dataLife.eraseNextWeb')}</p>
      </div>
    </ResponsiveModal>
  );
}
