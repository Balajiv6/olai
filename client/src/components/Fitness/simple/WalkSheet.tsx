import { useEffect, useState } from 'react';
import { Button, InputNumber } from 'antd';
import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { ResponsiveModal } from '../../ui';
import StepsRing from '../../visuals/StepsRing';
import { useWalkTracker } from '../useWalkTracker';
import type { FitnessModel } from '../useFitnessModel';
import { formatInt } from './format';

/** Today's steps from Apple Health. The plugin names the sample `stepCount`, not the HealthKit identifier. */
export async function readHealthSteps(dateKey: string): Promise<number> {
  const { CapacitorHealthkit } = await import('@perfood/capacitor-healthkit');
  await CapacitorHealthkit.requestAuthorization({ all: [], read: ['steps'], write: [] });
  const result = await CapacitorHealthkit.queryHKitSampleType<{ value?: number }>({
    sampleName: 'stepCount',
    startDate: dayjs(dateKey).startOf('day').toISOString(),
    endDate: dayjs(dateKey).endOf('day').toISOString(),
    limit: 10000,
  });
  return Math.round((result.resultData || []).reduce((sum, e) => sum + (e.value || 0), 0));
}

const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

/** Start the tracker or type the steps; nothing else. */
export default function WalkSheet({ m, locale, onClose }: { m: FitnessModel; locale: string; onClose: () => void }) {
  const { t } = useTranslation();
  const isIos = Capacitor.getPlatform() === 'ios';
  const connected = isIos && !!m.prefs.healthConnected;
  const [healthError, setHealthError] = useState('');
  const [manual, setManual] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  const latestKg = m.entries.filter((e) => e.weight).sort((a, b) => b.date.localeCompare(a.date))[0]?.weight ?? 70;

  const sync = async (): Promise<boolean> => {
    try {
      const steps = await readHealthSteps(m.key);
      setHealthError('');
      await m.setDay(m.key, { healthSteps: steps });
      return true;
    } catch (err) {
      setHealthError(`${t('fitGoal.healthFailed')} ${(err as Error)?.message || ''}`.trim());
      return false;
    }
  };
  const tracker = useWalkTracker(latestKg, () => { if (connected) void sync(); });

  useEffect(() => {
    if (connected) void sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once when the sheet opens
  }, []);

  const connect = async () => { if (await sync()) await m.setPrefs({ healthConnected: true }); };
  const fromHealth = typeof m.dayLog?.healthSteps === 'number';
  const saveManual = () => {
    if (manual === null) return;
    void m.setDay(m.key, { steps: manual });
    setTyping(false);
  };

  return (
    <ResponsiveModal open onClose={onClose} title={tracker.isTracking ? t('fitGoal.walking') : t('fitGoal.walk')} size="md" detents="full" testId="walk-sheet">
      <div className="fs-sheet fs-center">
        {tracker.isTracking ? (
          <>
            <div className="fs-big" data-testid="walk-duration">{clock(tracker.durationSec)}</div><div className="ft-muted">{t('fitGoal.time')}</div>
            <div className="fs-big">{formatInt(tracker.steps, locale)}</div><div className="ft-muted">{t('fitGoal.steps')}</div>
            <div className="fs-big">{tracker.distanceKm.toFixed(2)} km</div><div className="ft-muted">{t('fitGoal.distance')}</div>
            {tracker.error && <div className="pp-fit__warn" role="alert">{tracker.error}</div>}
            <Button danger type="primary" size="large" block onClick={tracker.stop} data-testid="walk-stop">{t('fitGoal.stop')}</Button>
          </>
        ) : (
          <>
            <StepsRing steps={m.steps.steps} goal={m.stepGoal} />
            <Button type="primary" size="large" block onClick={tracker.start} data-testid="walk-start">{t('fitGoal.startTracker')}</Button>
            {!fromHealth && !typing && <Button size="large" block onClick={() => setTyping(true)} data-testid="walk-manual">{t('fitGoal.enterSteps')}</Button>}
            {!fromHealth && typing && (
              <div className="fs-inline">
                <InputNumber className="fs-input" min={0} max={100000} step={500} value={manual} inputMode="numeric" autoFocus aria-label={t('fitGoal.steps')} data-testid="walk-manual-input" onChange={(v) => setManual(typeof v === 'number' ? v : null)} />
                <Button type="primary" disabled={manual === null} onClick={saveManual} data-testid="walk-manual-save">{t('fitGoal.save')}</Button>
              </div>
            )}
            {isIos && !connected && <Button type="link" onClick={connect} data-testid="health-connect">{t('fitGoal.connectHealth')}</Button>}
            {healthError && <div className="pp-fit__warn" role="alert">{healthError}</div>}
          </>
        )}
      </div>
    </ResponsiveModal>
  );
}
