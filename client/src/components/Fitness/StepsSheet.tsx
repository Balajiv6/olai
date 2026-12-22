import { useEffect, useState } from 'react';
import { App, Button, InputNumber } from 'antd';
import { ShareAltOutlined, EnvironmentOutlined, ClockCircleOutlined, FireOutlined, DashboardOutlined, StopOutlined, LeftOutlined } from '@ant-design/icons';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import StepsRing from '../visuals/StepsRing';
import { Chip, EmptyState, ItemCard, ResponsiveModal, StatChip } from '../ui';
import { WalkingInCircleIcon } from './FitnessIcons';
import { useWalkTracker } from './useWalkTracker';
import type { FitnessModel } from './useFitnessModel';
import type { WalkPoint, WalkSession } from '../../types';
import { buildGoogleRouteUrl, buildRoutePolylinePoints, formatDuration } from '../../utils/walk';
import { formatInt } from '../../utils/format';
import { dayKey, stepsForDay } from '../../utils/fitnessHub';

export function RouteMap({ route, emptyText }: { route: WalkPoint[]; emptyText: string }) {
  return (
    <div className="pp-fit__route" data-testid="route-map">
      {route.length > 1 ? (
        <svg viewBox="0 0 700 220" role="img" aria-label="route">
          <polyline points={buildRoutePolylinePoints(route)} fill="none" stroke="var(--pp-a)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <div className="pp-fit__route-empty">{emptyText}</div>
      )}
    </div>
  );
}

interface Props { m: FitnessModel; dateKey: string; locale: string; onClose: () => void }

export default function StepsSheet({ m, dateKey, locale, onClose }: Props) {
  const { message, modal } = App.useApp();
  const { t } = useTranslation();
  const isIos = Capacitor.getPlatform() === 'ios';
  const latestWeightKg = m.profile.weightKg || 70;

  const [selected, setSelected] = useState<WalkSession | null>(null);
  const [manual, setManual] = useState<number | null>(null);
  const [healthAvailable, setHealthAvailable] = useState(false);
  const [healthAuthorized, setHealthAuthorized] = useState(false);
  const [healthError, setHealthError] = useState('');

  const writeHealth = (steps: number) => m.setDay(dateKey, { healthSteps: steps });

  const fetchSteps = async () => {
    try {
      const { CapacitorHealthkit } = await import('@perfood/capacitor-healthkit');
      const result = await CapacitorHealthkit.queryHKitSampleType<any>({
        sampleName: 'HKQuantityTypeIdentifierStepCount',
        startDate: dayjs(dateKey).startOf('day').toISOString(),
        endDate: dayjs(dateKey).endOf('day').toISOString(),
        limit: 1000,
      });
      const total = (result.resultData || []).reduce((sum: number, entry: any) => sum + (entry.value || 0), 0);
      setHealthError('');
      await writeHealth(Math.round(total));
    } catch (err: any) {
      setHealthError(err?.message || t('fitnessPage.sHealthReadFailed'));
    }
  };

  const tracker = useWalkTracker(latestWeightKg, () => { if (healthAuthorized) void fetchSteps(); });

  useEffect(() => {
    if (!isIos) return;
    (async () => {
      try {
        const { CapacitorHealthkit } = await import('@perfood/capacitor-healthkit');
        await CapacitorHealthkit.isAvailable();
        setHealthAvailable(true);
      } catch {
        setHealthAvailable(false);
      }
    })();
  }, [isIos]);

  const connect = async () => {
    try {
      const { CapacitorHealthkit } = await import('@perfood/capacitor-healthkit');
      await CapacitorHealthkit.requestAuthorization({ all: [], read: ['steps'], write: [] });
      setHealthAuthorized(true);
      await fetchSteps();
    } catch (err: any) {
      setHealthError(err?.message || t('fitnessPage.sHealthAuthFailed'));
    }
  };

  const day = m.log?.[dateKey];
  const { steps, source } = stepsForDay(day, m.sessions, dateKey);
  const liveSteps = dateKey === m.key && tracker.isTracking ? steps + tracker.steps : steps;
  const sessionsOfDay = tracker.sessions.filter((s) => dayKey(new Date(s.startTime)) === dateKey);
  const healthOn = typeof day?.healthSteps === 'number';
  const dateLabel = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(dayjs(dateKey).toDate());

  const saveManual = () => {
    if (manual === null || manual < 0) return;
    void m.setDay(dateKey, { steps: Math.round(manual) });
    message.success(t('fitnessHub.saved'));
  };

  const confirmDelete = (s: WalkSession) => {
    modal.confirm({
      title: t('fitnessPage.sDeleteTitle'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okButtonProps: { danger: true },
      onOk: () => { tracker.remove(s.id); setSelected(null); },
    });
  };

  const share = async (s: WalkSession) => {
    const text = [
      'Walk Session',
      `Date: ${dayjs(s.startTime).format('DD MMM YYYY HH:mm')}`,
      `Duration: ${formatDuration(s.durationSec)}`,
      `Distance: ${s.distanceKm.toFixed(2)} km`,
      `Steps: ${s.steps}`,
      s.healthKitSteps ? `Health App Steps: ${s.healthKitSteps}` : '',
      `Calories: ${s.caloriesBurned} kcal`,
      `Pace: ${s.avgPaceMinPerKm.toFixed(2)} min/km`,
      buildGoogleRouteUrl(s.route) ? `Route: ${buildGoogleRouteUrl(s.route)}` : '',
    ].filter(Boolean).join('\n');
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({ title: t('fitnessPage.sSession'), text, dialogTitle: t('fitnessPage.sSession') });
      } else {
        await navigator.clipboard.writeText(text);
        message.success(t('fitnessPage.sCopied'));
      }
    } catch {
      message.error(t('fitnessPage.sShareFailed'));
    }
  };

  const sourceLabel = source === 'health' ? t('fitnessHub.sourceHealth') : source === 'manual' ? t('fitnessHub.sourceManual') : source === 'walks' ? t('fitnessHub.sourceWalks') : null;
  const selectedUrl = selected ? buildGoogleRouteUrl(selected.route) : '';

  return (
    <ResponsiveModal open onClose={onClose} title={selected ? t('fitnessPage.sSession') : t('fitnessHub.stepsTitle')} size="md" detents="full" testId="steps-sheet">
      {selected ? (
        <div>
          <button type="button" className="ft-back" onClick={() => setSelected(null)} data-testid="steps-back"><LeftOutlined aria-hidden="true" /> {t('fitnessHub.back')}</button>
          <p className="ft-muted">{dayjs(selected.startTime).format('DD MMM YYYY HH:mm')}</p>
          <div className="pp-fit__stats" style={{ marginBottom: 'var(--pp-sp-3)' }}>
            <StatChip label={t('fitnessPage.sDuration')} value={formatDuration(selected.durationSec)} />
            <StatChip label={t('fitnessPage.sDistance')} value={`${selected.distanceKm.toFixed(2)} km`} />
            <StatChip label={t('fitnessPage.sSteps')} value={formatInt(selected.steps, locale)} />
            <StatChip label={t('fitnessPage.sCalories')} value={`${selected.caloriesBurned} kcal`} />
          </div>
          <RouteMap route={selected.route} emptyText={t('fitnessPage.sRouteEmpty')} />
          <div className="pp-form-actions" style={{ marginTop: 'var(--pp-sp-4)' }}>
            <Button danger className="pp-form-actions__danger" onClick={() => confirmDelete(selected)} data-testid="walk-delete">{t('fitnessPage.sDelete')}</Button>
            {selectedUrl && <Button href={selectedUrl} target="_blank" rel="noreferrer" data-testid="walk-map-link">{t('fitnessPage.sMap')}</Button>}
            <Button type="primary" icon={<ShareAltOutlined />} onClick={() => share(selected)} data-testid="walk-share">{t('fitnessPage.sShare')}</Button>
          </div>
        </div>
      ) : (
        <div className="ft-sheet">
          <div className="ft-sheet__row">
            <span className="ft-muted">{dateLabel}</span>
            {sourceLabel && <Chip size="sm" tone="info">{sourceLabel}</Chip>}
          </div>
          <StepsRing steps={liveSteps} goal={m.stepGoal} />

          {isIos && (
            <section className="ft-sheet__group" data-testid="steps-health">
              <div className="ft-sheet__row">
                <h3 className="ft-sheet__h">{t('fitnessPage.sHealthTitle')}</h3>
                {!healthAuthorized && healthAvailable && <Button type="primary" onClick={connect} data-testid="health-connect">{t('fitnessPage.sHealthConnect')}</Button>}
                {healthAuthorized && <Button onClick={fetchSteps} data-testid="health-refresh">{t('fitnessPage.sHealthRefresh')}</Button>}
              </div>
              {healthError && <div className="pp-fit__warn" role="alert">{healthError}</div>}
              {!healthAvailable && !healthAuthorized && <p className="ft-muted">{t('fitnessPage.sHealthUnavailable')}</p>}
              {healthAvailable && !healthAuthorized && <p className="ft-muted">{t('fitnessPage.sHealthPrompt')}</p>}
            </section>
          )}

          <section className="ft-sheet__group">
            <h3 className="ft-sheet__h">{t('fitnessHub.stepsManualLabel')}</h3>
            <div className="ft-sheet__inline">
              <InputNumber
                min={0} max={100000} step={500} value={manual ?? day?.steps ?? null} disabled={healthOn} inputMode="numeric"
                onChange={(v) => setManual(typeof v === 'number' ? v : null)} aria-label={t('fitnessHub.stepsManualLabel')} data-testid="steps-manual-input"
              />
              <Button type="primary" onClick={saveManual} disabled={healthOn || manual === null} data-testid="steps-manual-save">{t('common.save')}</Button>
            </div>
            <p className="ft-muted">{healthOn ? t('fitnessHub.stepsManualDisabled') : t('fitnessHub.stepsManualHint')}</p>
          </section>

          <section className="ft-sheet__group" data-testid="walk-tracker">
            <div className="ft-sheet__row">
              <h3 className="ft-sheet__h">{t('fitnessPage.sTracker')}</h3>
              <div className="pp-fit__actions">
                {!tracker.isTracking ? (
                  <Button type="primary" icon={<EnvironmentOutlined />} onClick={tracker.start} data-testid="walk-start">{t('fitnessPage.sStart')}</Button>
                ) : (
                  <Button danger icon={<StopOutlined />} onClick={tracker.stop} data-testid="walk-stop">{t('fitnessPage.sStop')}</Button>
                )}
                {tracker.routeUrl && <Button href={tracker.routeUrl} target="_blank" rel="noreferrer">{t('fitnessPage.sOpenMap')}</Button>}
              </div>
            </div>
            {tracker.isTracking && <p className="ft-muted">{t('fitnessPage.sKeepOpen')}</p>}
            {tracker.error && <div className="pp-fit__warn" role="alert">{tracker.error}</div>}
            <div className="pp-fit__stats">
              <StatChip testId="walk-duration" label={<><ClockCircleOutlined aria-hidden="true" /> {t('fitnessPage.sDuration')}</>} value={formatDuration(tracker.durationSec)} />
              <StatChip testId="walk-distance" label={<><EnvironmentOutlined aria-hidden="true" /> {t('fitnessPage.sDistance')}</>} value={`${tracker.distanceKm.toFixed(2)} km`} />
              <StatChip testId="walk-pace" label={<><DashboardOutlined aria-hidden="true" /> {t('fitnessPage.sPace')}</>} value={`${tracker.pace ? tracker.pace.toFixed(2) : '0.00'} min/km`} />
              <StatChip testId="walk-calories" label={<><FireOutlined aria-hidden="true" /> {t('fitnessPage.sCalories')}</>} value={`${tracker.calories} kcal`} />
            </div>
            <p className="ft-muted">{t('fitnessPage.sEstSteps', { steps: formatInt(tracker.steps, locale) })}</p>
            <RouteMap route={tracker.route} emptyText={t('fitnessPage.sRouteEmpty')} />
          </section>

          <section className="ft-sheet__group">
            <h3 className="ft-sheet__h">{t('fitnessPage.sSessions')}</h3>
            {sessionsOfDay.length === 0 ? (
              <EmptyState icon={<WalkingInCircleIcon />} title={t('fitnessPage.sEmptyTitle')} description={t('fitnessPage.sEmptyDesc')} />
            ) : (
              <div className="ft-sheet__list">
                {sessionsOfDay.map((s) => (
                  <ItemCard
                    key={s.id} testId={`walk-card-${s.id}`} leading={<WalkingInCircleIcon />}
                    title={dayjs(s.startTime).format('HH:mm')} subtitle={formatDuration(s.durationSec)} value={`${s.distanceKm.toFixed(2)} km`}
                    onClick={() => setSelected(s)}
                    visual={(
                      <div className="pp-fit__chips">
                        <Chip size="sm" tone="accent">{`${formatInt(s.steps, locale)} ${t('fitnessPage.sSteps').toLowerCase()}`}</Chip>
                        <Chip size="sm">{`${s.caloriesBurned} kcal`}</Chip>
                      </div>
                    )}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </ResponsiveModal>
  );
}
