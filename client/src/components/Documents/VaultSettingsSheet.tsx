import { useState, type FormEvent } from 'react';
import { Button, Input } from 'antd';
import { DeleteOutlined, KeyOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import { passwordProblem } from '../../utils/docVault/docCrypto';
import { formatRemaining } from '../../utils/pinSecurity';
import { DocVaultError } from '../../utils/docVault/docErrors';
import { errorText, usePasswordProblemText } from './docText';
import { StrengthHint } from './VaultGate';

interface VaultSettingsSheetProps {
  open: boolean;
  idleMinutes: number;
  maxFileLabel: string;
  onClose: () => void;
  onChangePassword: (current: string, next: string) => Promise<void>;
  onErase: () => void;
}

/** Vault facts, change password, erase everything. Mounted only while open, so typed passwords never linger. */
export default function VaultSettingsSheet(props: VaultSettingsSheetProps) {
  return props.open ? <SettingsBody {...props} /> : null;
}

function SettingsBody({ idleMinutes, maxFileLabel, onClose, onChangePassword, onErase }: VaultSettingsSheetProps) {
  const { t } = useTranslation();
  const problemText = usePasswordProblemText();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const reset = () => { setCur(''); setNext(''); setConfirm(''); setTouched(false); setError(null); };
  const problem = passwordProblem(next, confirm);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true); setDone(false);
    if (problem || !cur) return;
    setBusy(true); setError(null);
    try {
      await onChangePassword(cur, next);
      reset(); setDone(true);
    } catch (err) {
      setCur('');
      setError(err instanceof DocVaultError && err.code === 'rate-limited'
        ? t('documents.rateLimited', { time: formatRemaining(err.retryInMs) })
        : errorText(t, err));
    } finally { setBusy(false); }
  };

  return (
    <ResponsiveModal open onClose={onClose} title={t('documents.settings')} size="sm" testId="dv-settings">
      <ul className="dv-facts">
        <li>{t('documents.autoLockNote', { minutes: idleMinutes })}</li>
        <li>{t('documents.notInBackup')}</li>
        <li>{t('documents.limitNote', { size: maxFileLabel })}</li>
        <li>{t('documents.biometricNote')}</li>
      </ul>
      <form className="dv-actions" onSubmit={submit} noValidate data-testid="dv-change-form">
        <h3 className="dv-subtitle"><KeyOutlined aria-hidden="true" /> {t('documents.changePassword')}</h3>
        <label className="dv-field">
          <span>{t('documents.currentPassword')}</span>
          <Input.Password value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" size="large" data-testid="dv-change-current" />
        </label>
        <label className="dv-field">
          <span>{t('documents.newPassword')}</span>
          <Input.Password value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" size="large" data-testid="dv-change-new" />
        </label>
        <StrengthHint password={next} />
        <label className="dv-field">
          <span>{t('documents.confirmPassword')}</span>
          <Input.Password value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" size="large" data-testid="dv-change-confirm" />
        </label>
        {touched && problem && <p className="dv-error" role="alert">{problemText(problem)}</p>}
        {error && <p className="dv-error" role="alert" data-testid="dv-change-error">{error}</p>}
        {done && <p className="dv-ok" role="status" data-testid="dv-change-done">{t('documents.passwordChanged')}</p>}
        <Button htmlType="submit" size="large" block loading={busy} disabled={!cur || !next} data-testid="dv-change-submit">{t('documents.changePassword')}</Button>
      </form>
      <div className="dv-actions dv-actions--danger">
        <Button danger icon={<DeleteOutlined />} size="large" block onClick={() => { onClose(); onErase(); }} data-testid="dv-erase-open">{t('documents.eraseAll')}</Button>
      </div>
    </ResponsiveModal>
  );
}
