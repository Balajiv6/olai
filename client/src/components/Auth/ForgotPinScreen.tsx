/**
 * ForgotPinScreen
 *
 * 3-step email OTP flow for PIN recovery:
 *   Step 1 — Enter recovery email
 *   Step 2 — Enter 6-digit OTP sent to that email
 *   Step 3 — Enter + confirm new PIN (delegates to PinInput confirmMode)
 *
 * On the phone app (no server) a user without a recovery email must prove they own the phone
 * (Face ID / Touch ID / device passcode) before choosing a new PIN. If the phone cannot verify
 * its owner, the only option is to erase all data and start over. The web app has no such path:
 * recovery there only works through the e-mailed code.
 */

import { useEffect, useState } from 'react';
import { Alert, App as AntApp, Button, Input } from 'antd';
import { MailOutlined, LockOutlined, LeftOutlined, SafetyOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import PinInput from './PinInput';
import './auth.css';

interface Props {
  onSuccess: () => void;   // called after PIN reset — triggers app re-auth
  onCancel: () => void;    // back to login
}

type Step = 'email' | 'otp' | 'new-pin' | 'local' | 'local-reset';
const STEP_NUMBER: Record<Step, number> = { email: 1, otp: 2, 'new-pin': 3, local: 1, 'local-reset': 1 };

export default function ForgotPinScreen({ onSuccess, onCancel }: Props) {
  const { requestOtp, verifyOtp, resetPin, isLocalAuth, canVerifyDeviceOwner, verifyDeviceOwnerForReset, eraseAllData } = useAuth();
  const { t } = useTranslation();
  const { modal, message } = AntApp.useApp();
  const [deviceAuthOk, setDeviceAuthOk] = useState<boolean | null>(null);

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [verifiedUserName, setVerifiedUserName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ── Step 1: Email entry ───────────────────────────────────────────
  const handleEmailSubmit = async () => {
    setError('');
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError(t('authUi.errEmail'));
      return;
    }
    setLoading(true);
    const result = await requestOtp(trimmed);
    setLoading(false);
    if (!result.success) {
      setError(result.error || t('authUi.errSendCode'));
      return;
    }
    // Always advance to OTP step (server returns 200 even if email not found,
    // to avoid leaking registration status)
    setStep('otp');
  };

  // ── Step 2: OTP entry ─────────────────────────────────────────────
  const handleOtpSubmit = async () => {
    setError('');
    const trimmed = otp.trim();
    if (trimmed.length !== 6 || !/^\d{6}$/.test(trimmed)) {
      setError(t('authUi.errOtpFormat'));
      return;
    }
    setLoading(true);
    const result = await verifyOtp(email.trim().toLowerCase(), trimmed);
    setLoading(false);
    if (!result.success) {
      setError(result.error || t('authUi.errOtp'));
      return;
    }
    setVerifiedUserName(result.userName || '');
    setStep('new-pin');
  };

  // ── Phone only: no recovery email ─────────────────────────────────
  useEffect(() => {
    if (step !== 'local') return;
    let alive = true;
    canVerifyDeviceOwner().then((ok) => { if (alive) setDeviceAuthOk(ok); });
    return () => { alive = false; };
  }, [step, canVerifyDeviceOwner]);

  const handleDeviceVerify = async () => {
    setError('');
    setLoading(true);
    const ok = await verifyDeviceOwnerForReset(t('authUi.deviceAuthReason'));
    setLoading(false);
    if (!ok) { setError(t('authUi.deviceAuthFailed')); return; }
    setStep('local-reset');
  };

  const handleErase = () => {
    modal.confirm({
      title: t('authUi.eraseConfirmTitle'),
      content: t('authUi.eraseWarning'),
      okText: t('authUi.eraseConfirmButton'),
      okButtonProps: { danger: true },
      cancelText: t('common.cancel'),
      onOk: async () => {
        // A partial wipe throws; the user stays on this screen so they can try again.
        try { if (await eraseAllData()) onSuccess(); } catch { message.error(t('dataLife.eraseFailedRemain', { items: 'data' })); }
      },
    });
  };

  // ── Step 3 / local reset: new PIN (PinInput confirmMode) ──────────
  const handlePinReset = async (newPin: string) => {
    const result = await resetPin(newPin);
    if (result.success) {
      onSuccess();
    }
    return result;
  };

  if (step === 'new-pin') {
    return (
      <PinInput
        onSubmit={handlePinReset}
        title={verifiedUserName ? t('authUi.welcomeBackName', { name: verifiedUserName }) : t('authUi.setNewPin')}
        subtitle={t('authUi.chooseNewPin')}
        confirmMode
        onCancel={() => setStep('otp')}
      />
    );
  }

  if (step === 'local-reset') {
    return (
      <PinInput
        onSubmit={handlePinReset}
        title={t('authUi.resetPin')}
        subtitle={t('authUi.resetPinHint')}
        confirmMode
        onCancel={onCancel}
      />
    );
  }

  if (step === 'local') {
    return (
      <div className="pp-auth" data-testid="forgot-pin-screen">
        <div className="pp-auth__panel pp-auth__panel--wide">
          <h1 className="pp-auth__title">{t('authUi.forgotTitle')}</h1>
          <p className="pp-auth__sub">{deviceAuthOk === false ? t('authUi.noDeviceAuth') : t('authUi.forgotDeviceBody')}</p>
          {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
          <div className="pp-auth__form">
            {deviceAuthOk && (
              <Button type="primary" size="large" block loading={loading} onClick={handleDeviceVerify} data-testid="forgot-device-verify">
                {t('authUi.verifyDevice')}
              </Button>
            )}
            <Button danger size="large" block onClick={handleErase} data-testid="forgot-erase">
              {t('authUi.eraseStartOver')}
            </Button>
            <Button type="link" icon={<LeftOutlined />} onClick={onCancel} style={{ padding: 0 }} data-testid="forgot-back">
              {t('auth.backToLogin')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pp-auth" data-testid="forgot-pin-screen">
      <div className="pp-auth__panel pp-auth__panel--wide">
        <div className="pp-steps" role="img" aria-label={t('authUi.stepOf', { current: STEP_NUMBER[step], total: 3 })} data-testid="forgot-steps">
          {[1, 2, 3].map((n) => (
            <span key={n} className="pp-steps__dot" data-testid={`forgot-step-${n}`} data-active={n === STEP_NUMBER[step] ? 'true' : 'false'} />
          ))}
        </div>

        <h1 className="pp-auth__title">{t('authUi.forgotTitle')}</h1>
        <p className="pp-auth__sub">{step === 'email' ? t('authUi.forgotEmailHint') : t('authUi.forgotOtpHint')}</p>

        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}

        <div className="pp-auth__form">
          {step === 'email' && (
            <>
              <Input
                size="large"
                prefix={<MailOutlined />}
                aria-label={t('authUi.emailPlaceholder')}
                placeholder={t('authUi.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onPressEnter={handleEmailSubmit}
                autoFocus
                type="email"
                autoComplete="email"
                data-testid="forgot-email"
              />
              <Button type="primary" size="large" block loading={loading} onClick={handleEmailSubmit} data-testid="auth-continue">
                {t('authUi.sendCode')}
              </Button>
            </>
          )}

          {step === 'otp' && (
            <>
              <p className="pp-auth__hint">
                <SafetyOutlined aria-hidden="true" /> {t('authUi.sentTo', { email })}
              </p>
              <div className="pp-auth__otp">
                <Input
                  size="large"
                  prefix={<LockOutlined />}
                  aria-label={t('authUi.otpPlaceholder')}
                  placeholder={t('authUi.otpPlaceholder')}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onPressEnter={handleOtpSubmit}
                  autoFocus
                  inputMode="numeric"
                  maxLength={6}
                  data-testid="forgot-otp"
                />
              </div>
              <Button type="primary" size="large" block loading={loading} disabled={otp.length !== 6} onClick={handleOtpSubmit} data-testid="auth-continue">
                {t('authUi.verifyCode')}
              </Button>
              <Button type="link" block onClick={() => { setOtp(''); handleEmailSubmit(); }}>
                {t('authUi.resendCode')}
              </Button>
            </>
          )}

          {step === 'email' && !isLocalAuth && <p className="pp-auth__hint" data-testid="forgot-web-hint">{t('authUi.forgotWebHint')}</p>}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button type="link" icon={<LeftOutlined />} onClick={step === 'otp' ? () => { setStep('email'); setError(''); } : onCancel} style={{ padding: 0 }} data-testid="forgot-back">
              {step === 'otp' ? t('authUi.changeEmail') : t('auth.backToLogin')}
            </Button>
            {step === 'email' && isLocalAuth && (
              <Button type="link" onClick={() => setStep('local')} style={{ padding: 0 }} data-testid="forgot-local">
                {t('authUi.noRecoveryEmail')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
