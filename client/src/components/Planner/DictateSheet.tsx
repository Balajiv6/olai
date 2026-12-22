import { useEffect, useRef, useState } from 'react';
import { Button, Input } from 'antd';
import { AudioOutlined, CheckOutlined, ExclamationCircleOutlined, LoadingOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { ResponsiveModal } from '../ui';
import { useDictation, type DictationState } from '../../hooks/useDictation';
import { VOICE_ERROR_KEY } from './voiceErrors';

const { TextArea } = Input;
const UNDERSTOOD_MS = 400;

export interface DictateSheetProps {
  open: boolean;
  onClose: () => void;
  /** BCP 47 recognition language. */
  lang: string;
  /** Receives the heard or typed sentence. Return false when nothing could be made of it (the sheet stays open). */
  onSubmit: (text: string) => boolean;
  /** True while the microphone is listening (header Dictate button ring). */
  onLive?: (live: boolean) => void;
  /** True when the app language has no parsing lexicon yet. */
  partialLanguage?: boolean;
}

function Body({ onClose, lang, onSubmit, onLive, partialLanguage }: Omit<DictateSheetProps, 'open'>) {
  const { t } = useTranslation();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [understood, setUnderstood] = useState(false);
  const [nothing, setNothing] = useState(false);
  const [typed, setTyped] = useState('');
  const submitRef = useRef(onSubmit);
  submitRef.current = onSubmit;
  const cancelRef = useRef<() => void>(() => undefined);

  const { state, transcript, error, supported, start, stop, cancel } = useDictation({
    lang,
    onFinal: (text) => {
      setNothing(false);
      setUnderstood(true);
      timers.current.push(setTimeout(() => {
        const ok = submitRef.current(text);
        if (!ok) { setUnderstood(false); setNothing(true); cancelRef.current(); }
      }, UNDERSTOOD_MS));
    },
  });
  cancelRef.current = cancel;
  const [typing, setTyping] = useState(!supported);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    onLive?.(state === 'listening');
    return () => onLive?.(false);
  }, [state, onLive]);

  // Listening starts at once (the permission prompt appears over the sheet) unless typing is the only option.
  useEffect(() => {
    if (supported) void start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown: DictationState | 'understood' = understood ? 'understood' : state;
  const wordKey: Record<string, string> = { idle: 'planner.idle', asking: 'planner.asking', listening: 'planner.listening', processing: 'planner.processing', understood: 'planner.understood' };
  const icon = shown === 'asking' || shown === 'processing' ? <LoadingOutlined spin /> : shown === 'understood' ? <CheckOutlined /> : shown === 'error' ? <ExclamationCircleOutlined /> : <AudioOutlined />;

  const submitTyped = () => {
    const text = typed.trim();
    if (!text) { setNothing(true); return; }
    setNothing(!submitRef.current(text));
  };
  const toggleTyping = () => {
    if (!typing) { cancel(); setTyping(true); return; }
    setTyping(false);
    void start();
  };

  return (
    <div className="pp-dictate" data-testid="dictate-body">
      {!typing && (
        <>
          <button
            type="button"
            className={`pp-orb pp-orb--${shown}`}
            data-state={shown}
            data-testid="dictate-orb"
            aria-label={t('planner.dictate')}
            onClick={() => { if (state === 'idle' || state === 'error') void start(); else if (state === 'listening') stop(); }}
          >
            <span className="pp-orb__ring" aria-hidden="true" />
            <span className="pp-orb__ring pp-orb__ring--2" aria-hidden="true" />
            <span className="pp-orb__icon" aria-hidden="true">{icon}</span>
          </button>
          <p className="pp-dictate__state" data-testid="dictate-state">{shown === 'error' ? '' : t(wordKey[shown] ?? 'planner.idle')}</p>
          <p className="pp-dictate__transcript" aria-live="polite" data-testid="dictate-transcript">{transcript}</p>
          {state === 'error' && error && (
            <div className="pp-dictate__error" role="alert" data-testid="dictate-error">
              <p>{t(VOICE_ERROR_KEY[error])}</p>
              {error !== 'lang' && error !== 'unsupported' && error !== 'denied' && (
                <Button onClick={() => { void start(); }} data-testid="dictate-retry">{t('planner.tryAgain')}</Button>
              )}
            </div>
          )}
        </>
      )}
      {typing && (
        <div className="pp-dictate__typing">
          {!supported && <p className="pp-dictate__error-line" role="status" data-testid="dictate-unsupported">{t('planner.voiceUnsupported')}</p>}
          <TextArea
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={t('planner.typePlaceholder')}
            aria-label={t('planner.typePlaceholder')}
            rows={3}
            autoFocus
            data-testid="dictate-text"
          />
        </div>
      )}
      {nothing && <p className="pp-dictate__error-line" role="status" data-testid="dictate-nothing">{t('planner.voiceNothing')}</p>}
      {!typing && <p className="pp-dictate__example">{t('planner.example')}</p>}
      {partialLanguage && <p className="pp-dictate__example" data-testid="dictate-english-only">{t('planner.voiceEnglishOnly')}</p>}
      <p className="pp-dictate__privacy" data-testid="dictate-privacy">{t('planner.voicePrivacy')}</p>
      <div className="pp-dictate__foot">
        {supported ? (
          <Button type="link" data-testid="dictate-type-toggle" onClick={toggleTyping}>{typing ? t('planner.dictate') : t('planner.typeInstead')}</Button>
        ) : (
          !typing && <Button type="link" data-testid="dictate-type-toggle" onClick={() => setTyping(true)}>{t('planner.typeInstead')}</Button>
        )}
        <span className="pp-dictate__spacer" />
        <Button onClick={() => { cancel(); onClose(); }} data-testid="dictate-cancel">{t('common.cancel')}</Button>
        {typing ? (
          <Button type="primary" onClick={submitTyped} data-testid="dictate-go">{t('planner.fillForm')}</Button>
        ) : (
          <Button type="primary" onClick={stop} disabled={state !== 'listening'} data-testid="dictate-stop">{t('planner.done')}</Button>
        )}
      </div>
    </div>
  );
}

/** "Say it, I will fill the form": listens (or takes typed text) and hands the sentence to the page (design spec 18.10). */
export default function DictateSheet({ open, ...rest }: DictateSheetProps) {
  const { t } = useTranslation();
  return (
    <ResponsiveModal open={open} onClose={rest.onClose} title={t('planner.dictateTitle')} size="sm" testId="dictate-sheet">
      {open && <Body {...rest} />}
    </ResponsiveModal>
  );
}
