import { useEffect, useState } from 'react';
import { BellOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { onReminder, type ReminderPayload } from '../../services/ReminderService';
import { useFitnessLog, useFitnessPrefs } from '../../hooks/useFitnessLog';
import { dayKey } from '../../utils/fitnessHub';
import { DEFAULT_GLASS_ML } from '../../constants/fitness';
import './reminderBanner.css';

type Shown = (ReminderPayload & { missed?: number }) | null;

/** Glass banner for web reminders (and the test reminder). One at a time; dismissible; a polite live region. */
export default function ReminderBanner() {
  const { t } = useTranslation();
  const { setDay } = useFitnessLog();
  const { prefs } = useFitnessPrefs();
  const [shown, setShown] = useState<Shown>(null);

  useEffect(() => onReminder((d) => setShown(d)), []);
  if (!shown) return null;

  const done = () => {
    if (shown.kind === 'water') {
      const key = dayKey(new Date());
      void setDay(key, (prev) => ({ waterMl: (prev.waterMl || 0) + (prefs.glassMl || DEFAULT_GLASS_ML) }));
    }
    setShown(null);
  };

  return (
    <div className="pp-remban pp-spot" role="status" data-testid="reminder-banner">
      <span className="pp-remban__icon" aria-hidden="true"><BellOutlined /></span>
      <div className="pp-remban__text">
        {shown.missed ? <strong>{t('fitnessHub.remMissed', { count: shown.missed })}</strong> : (
          <>
            <strong>{shown.title}</strong>
            <span>{shown.body}</span>
          </>
        )}
      </div>
      <div className="pp-remban__actions">
        {!shown.missed && <Button type="primary" onClick={done} data-testid="reminder-done">{t('fitnessHub.remDone')}</Button>}
        <Button onClick={() => setShown(null)} data-testid="reminder-later">{shown.missed ? t('common.close') : t('fitnessHub.remLater')}</Button>
      </div>
    </div>
  );
}
