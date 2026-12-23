import { useEffect, useState, type FormEvent } from 'react';
import { Button, Input } from 'antd';
import { LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { formatRemaining } from '../../utils/pinSecurity';
import { passwordProblem, passwordStrength } from '../../utils/docVault/docCrypto';
import { DocVaultError, vaultErrorCode } from '../../utils/docVault/docErrors';
import { usePasswordProblemText } from './docText';

export function StrengthHint({ password }: { password: string }) {
  const { t } = useTranslation();
  if (!password) return null;
  const level = passwordStrength(password);
  return (
    <div className={`dv-strength dv-strength--${level}`} data-testid="dv-strength" aria-live="polite">
      <span className="dv-strength__bar" aria-hidden="true"><span /></span>
      <span>{t('documents.strength', { level: t(`documents.strength${level}`) })}</span>
    </div>
  );
}

/** First use: choose the documents password. */
export function VaultSetup({ onCreate }: { onCreate: (password: string) => Promise<void> }) {
  const { t } = useTranslation();
  const problemText = usePasswordProblemText();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = passwordProblem(pw, confirm);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem) return;
    setBusy(true); setError(null);
    try { await onCreate(pw); } catch (err) { setError(t(`documents.err.${vaultErrorCode(err)}`)); } finally { setBusy(false); }
  };

  return (
    <form className="dv-gate" onSubmit={submit} data-testid="dv-setup" noValidate>
      <span className="dv-gate__icon" aria-hidden="true"><SafetyCertificateOutlined /></span>
      <h2 className="dv-gate__title">{t('documents.setupTitle')}</h2>
      <p className="dv-gate__text">{t('documents.setupIntro')}</p>
      <label className="dv-field">
        <span>{t('documents.password')}</span>
        <Input.Password value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" size="large" data-testid="dv-setup-password" />
      </label>
      <StrengthHint password={pw} />
      <label className="dv-field">
        <span>{t('documents.confirmPassword')}</span>
        <Input.Password value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" size="large" data-testid="dv-setup-confirm" />
      </label>
      {touched && problem && <p className="dv-error" role="alert" data-testid="dv-setup-problem">{problemText(problem)}</p>}
      {error && <p className="dv-error" role="alert">{error}</p>}
      <Button type="primary" htmlType="submit" size="large" block loading={busy} data-testid="dv-setup-create">{t('documents.create')}</Button>
      <p className="dv-note">{t('documents.noRecovery')}</p>
      <p className="dv-note">{t('documents.notInBackup')}</p>
    </form>
  );
}

/**
 * Locked: ask for the documents password, with the wrong-attempt back-off shown as a countdown.
 * The parent remounts it (key) when the persisted lock-out changes.
 */
export function VaultUnlock({ onUnlock, onForgot, retryInMs }: {
  onUnlock: (password: string) => Promise<void>;
  onForgot: () => void;
  /** Lock-out left when the screen opens (from the persisted counter). */
  retryInMs: number;
}) {
  const { t } = useTranslation();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [until, setUntil] = useState(() => (retryInMs > 0 ? Date.now() + retryInMs : 0));

  useEffect(() => {
    if (until <= now) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [until, now]);

  const wait = Math.max(0, until - now);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pw || wait > 0) return;
    setBusy(true); setError(null);
    try {
      await onUnlock(pw);
    } catch (err) {
      const code = vaultErrorCode(err);
      if (code === 'rate-limited') { const at = Date.now(); setNow(at); setUntil(at + (err as DocVaultError).retryInMs); }
      else setError(t(`documents.err.${code}`));
    } finally {
      setPw(''); // never keep a typed password around
      setBusy(false);
    }
  };

  return (
    <form className="dv-gate" onSubmit={submit} data-testid="dv-unlock" noValidate>
      <span className="dv-gate__icon" aria-hidden="true"><LockOutlined /></span>
      <h2 className="dv-gate__title">{t('documents.lockedTitle')}</h2>
      <p className="dv-gate__text">{t('documents.lockedIntro')}</p>
      <label className="dv-field">
        <span>{t('documents.password')}</span>
        <Input.Password value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" size="large" autoFocus data-testid="dv-unlock-password" />
      </label>
      {wait > 0 && <p className="dv-error" role="alert" data-testid="dv-rate-limited">{t('documents.rateLimited', { time: formatRemaining(wait) })}</p>}
      {error && <p className="dv-error" role="alert" data-testid="dv-unlock-error">{error}</p>}
      <Button type="primary" htmlType="submit" size="large" block loading={busy} disabled={wait > 0 || !pw} data-testid="dv-unlock-submit">{t('documents.unlock')}</Button>
      <button type="button" className="dv-link" onClick={onForgot} data-testid="dv-forgot">{t('documents.forgot')}</button>
      <p className="dv-note">{t('documents.biometricNote')}</p>
    </form>
  );
}
