import { useState, useEffect, useRef } from 'react';
import { App } from 'antd';
import { LeftOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { APP_NAME } from '../../utils/appBrand';
import { useResponsive } from '../../hooks/useResponsive';
import './auth.css';
import { useAuth } from '../../context/AuthContext';

// Fingerprint icon (no antd equivalent — inline SVG from Material Icons)
const FingerprintIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.81 4.47c-.08 0-.16-.02-.23-.06C15.66 3.42 14 3 12.01 3c-1.98 0-3.86.47-5.57 1.41-.24.13-.54.04-.68-.2-.13-.24-.04-.55.2-.68C7.82 2.52 9.86 2 12.01 2c2.13 0 3.99.47 6.03 1.52.25.13.34.43.21.67-.09.18-.26.28-.44.28zm-5.8 5.29c-1.56.01-2.31 1.16-2.31 1.99 0 .67.23 1.45.71 1.75.13.09.22.24.22.41 0 .31-.27.56-.57.56-.1 0-.2-.03-.28-.08-.76-.5-1.08-1.41-1.08-2.64 0-1.76 1.16-2.99 3.32-2.99.32 0 .57.28.57.57s-.25.43-.58.43zm3.98-2.63A8.07 8.07 0 0 0 12.29 6c-4.39 0-7.5 2.72-7.5 7.18 0 .8.1 1.59.31 2.33.07.27-.08.56-.36.63-.27.07-.55-.08-.63-.36C4.05 14.98 4 14.09 4 13.18 4 8.02 7.52 5 12.29 5c1.45 0 2.78.35 3.94.97.24.13.33.43.2.67-.13.24-.43.32-.67.2zm-5.21 8.16c-.83.03-1.49.67-1.49 1.49 0 .46.27.93.69 1.18.26.15.35.48.21.73-.14.26-.47.35-.73.21-.73-.42-1.17-1.19-1.17-2.12 0-1.43 1.15-2.5 2.52-2.51.3 0 .53.24.53.54 0 .3-.25.48-.56.48zm8.08-6.41c-1.55-.97-3.35-1.49-5.2-1.49-5.35 0-9.18 3.79-9.18 9.04 0 .76.09 1.52.27 2.23.06.26-.09.53-.36.59-.26.06-.53-.09-.59-.36C3.63 18.44 3.57 17.7 3.57 17c0-5.81 4.2-10.04 10.18-10.04 2.02 0 3.98.55 5.67 1.6.23.14.3.44.16.66-.13.22-.43.29-.65.16zm-2.5 3.14c-1.1-.77-2.39-1.19-3.74-1.19-3.73 0-6.5 2.69-6.5 6.32 0 .95.18 1.92.52 2.83.1.26-.03.55-.29.66-.26.1-.55-.03-.66-.29-.38-1-.58-2.06-.58-3.2 0-4.16 3.18-7.32 7.5-7.32 1.52 0 2.98.47 4.23 1.35.23.16.28.47.12.7-.16.23-.47.28-.7.12z"/>
  </svg>
);

interface PinInputProps {
  onSubmit: (pin: string) => Promise<{ success: boolean; error?: string }>;
  title: string;
  subtitle?: string;
  confirmMode?: boolean;
  onForgotPin?: () => void;
  onCancel?: () => void;
}

export default function PinInput({ onSubmit, title, subtitle, confirmMode, onForgotPin, onCancel }: PinInputProps) {
  const { message } = App.useApp();
  const { biometricAvailable, biometricEnabled, biometricLogin, getBiometricType } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [shake, setShake] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricType, setBiometricType] = useState('Biometric');
  const { isMobile } = useResponsive();

  useEffect(() => {
    // Get the biometric type name for display
    if (biometricAvailable) {
      getBiometricType().then(type => setBiometricType(type));
    }
  }, [biometricAvailable, getBiometricType]);

  const currentPin = isConfirming ? confirmPin : pin;
  const maxLength = 4; // Fixed 4-digit PIN

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const biometricBusy = useRef(false);

  const handleBiometricAuth = async (auto = false) => {
    if (!biometricAvailable || !biometricEnabled || confirmMode || biometricBusy.current) return;
    biometricBusy.current = true;
    setLoading(true);
    try {
      const result = await biometricLogin();
      if (result.success) {
        // Navigate to dashboard so the user always lands on the main screen,
        // regardless of what URL was active when the app was locked.
        navigate('/dashboard', { replace: true });
      } else if (!auto) {
        message.error(result.error || t('auth.biometricFailed'));
        triggerShake();
      }
    } catch (error) {
      console.error('Biometric auth error:', error);
      if (!auto) {
        message.error(t('auth.biometricFailed'));
        triggerShake();
      }
    } finally {
      biometricBusy.current = false;
      setLoading(false);
    }
  };

  // Prompt Face ID / biometrics by itself as soon as the lock screen shows, and again when the app returns from the
  // background while still locked. Once per show: a cancelled prompt is not repeated; the keypad key retries.
  const autoPrompt = useRef(handleBiometricAuth);
  autoPrompt.current = handleBiometricAuth;
  const canAutoPrompt = biometricAvailable && biometricEnabled && !confirmMode;
  useEffect(() => {
    if (!canAutoPrompt) return;
    void autoPrompt.current(true);
    const onVisible = () => { if (document.visibilityState === 'visible') void autoPrompt.current(true); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [canAutoPrompt]);

  const handleDigit = async (digit: string) => {
    const newPin = currentPin + digit;
    if (newPin.length > maxLength) return;
    setErrorText('');

    if (isConfirming) {
      setConfirmPin(newPin);
      if (newPin.length >= 4) {
        // Auto-submit on matching length
        if (newPin.length === pin.length) {
          if (newPin === pin) {
            setLoading(true);
            const result = await onSubmit(newPin);
            setLoading(false);
            if (!result.success) {
              message.error(result.error);
              setErrorText(result.error || t('authUi.incorrectPin'));
              setConfirmPin('');
              triggerShake();
            }
          } else {
            message.error(t('auth.pinMismatch'));
            setErrorText(t('auth.pinMismatch'));
            setConfirmPin('');
            setIsConfirming(false);
            setPin('');
            triggerShake();
          }
        }
      }
    } else {
      setPin(newPin);
      
      // Auto-submit when 4 digits entered (for login on mobile)
      if (!confirmMode && isMobile && newPin.length === 4) {
        setLoading(true);
        const result = await onSubmit(newPin);
        setLoading(false);
        if (!result.success) {
          message.error(result.error);
          setErrorText(t('authUi.incorrectPin'));
          setPin('');
          triggerShake();
        }
      }
    }
  };

  const handleDelete = () => {
    if (isConfirming) {
      setConfirmPin(prev => prev.slice(0, -1));
    } else {
      setPin(prev => prev.slice(0, -1));
    }
  };

  const handleSubmit = async () => {
    if (confirmMode && !isConfirming) {
      if (pin.length !== 4) {
        message.error(t('auth.pinTooShort'));
        return;
      }
      setIsConfirming(true);
      return;
    }

    if (!confirmMode) {
      if (pin.length < 4) {
        message.error(t('auth.pinAtLeast4'));
        return;
      }
      setLoading(true);
      const result = await onSubmit(pin);
      setLoading(false);
      if (!result.success) {
        message.error(result.error);
        setErrorText(t('authUi.incorrectPin'));
        setPin('');
        triggerShake();
      }
    }
  };

  const displayPin = isConfirming ? confirmPin : pin;

  const confirmSubtitle = t('auth.confirmPIN');
  const autoLoginText = t('auth.autoLoginHint');
  const fingerprintHint = t('auth.tapFingerprintHint', { biometricType });
  const forgotPinText = t('auth.forgotPin');
  const backToLoginText = t('auth.backToLogin');
  const privacyText = t('auth.privacyTerms');
  const showBiometric = biometricAvailable && biometricEnabled && !confirmMode;

  const digitKey = (n: string) => (
    <button key={n} type="button" className="pp-key" data-testid={`pin-key-${n}`} disabled={loading} onClick={() => handleDigit(n)}>
      {n}
    </button>
  );

  return (
    <div className="pp-auth pp-auth--lock" data-testid="pin-screen">
      <div className="pp-auth__panel pp-auth__panel--lock">
        <div className="pp-auth__logo">
          <img src="/logo.png" alt={APP_NAME} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        </div>

        <h1 className="pp-auth__title">{title}</h1>
        {subtitle && <p className="pp-auth__sub">{isConfirming ? confirmSubtitle : subtitle}</p>}

        <div className={`pp-dots${shake ? ' pp-dots--shake' : ''}`} role="img" aria-label={`${displayPin.length} / ${maxLength}`}>
          {Array.from({ length: maxLength }).map((_, i) => (
            <span key={i} className="pp-dot" data-testid="pin-dot" data-filled={i < displayPin.length ? 'true' : 'false'} />
          ))}
        </div>
        <p className="pp-auth__error" role="alert" data-testid="pin-error">{errorText}</p>
        {isMobile && !confirmMode && <p className="pp-auth__hint">{autoLoginText}</p>}

        <div className="pp-keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digitKey)}

          {showBiometric ? (
            <button type="button" className="pp-key pp-key--ghost" data-testid="pin-key-biometric" disabled={loading} onClick={() => handleBiometricAuth()}
              title={t('authUi.biometricKey', { biometricType })} aria-label={t('authUi.biometricKey', { biometricType })}>
              <FingerprintIcon />
            </button>
          ) : (
            <span className="pp-key pp-key--spacer" aria-hidden="true" />
          )}

          {digitKey('0')}

          {!isMobile || confirmMode ? (
            <button type="button" className="pp-key pp-key--accent" data-testid="pin-key-ok" disabled={loading} onClick={handleSubmit}>OK</button>
          ) : (
            <button type="button" className="pp-key pp-key--ghost" data-testid="pin-key-delete" disabled={loading} onClick={handleDelete} aria-label={t('authUi.deleteKey')}>
              <LeftOutlined style={{ fontSize: 20 }} />
            </button>
          )}
        </div>

        {showBiometric && <p className="pp-auth__hint">{fingerprintHint}</p>}

        {onForgotPin && !confirmMode && (
          <button type="button" className="pp-auth__link" onClick={onForgotPin}>{forgotPinText}</button>
        )}
        {onCancel && confirmMode && (
          <button type="button" className="pp-auth__link pp-auth__link--muted" onClick={onCancel}>{backToLoginText}</button>
        )}
        <button type="button" className="pp-auth__link pp-auth__link--muted" onClick={() => navigate('/privacy-policy')}>{privacyText}</button>
      </div>
    </div>
  );
}
