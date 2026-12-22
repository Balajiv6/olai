import { useEffect, useRef, useState } from 'react';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAppData } from '../../context/AppContext';
import type { WalkPoint, WalkSession } from '../../types';
import { haversineMeters, buildGoogleRouteUrl, estimateSteps, estimateCalories } from '../../utils/walk';

/** Live GPS walk tracker (moved unchanged from the old Steps sub-page: same 3 m / 300 m filters, same estimators). */
export function useWalkTracker(latestWeightKg: number, onSaved?: () => void) {
  const { message } = App.useApp();
  const { t } = useTranslation();
  const { data, updateData } = useAppData();
  const [isTracking, setIsTracking] = useState(false);
  const [startIso, setStartIso] = useState('');
  const [route, setRoute] = useState<WalkPoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState('');
  const watchRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (watchRef.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchRef.current);
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
  }, []);

  const sessions: WalkSession[] = (data?.walkSessions || []) as WalkSession[];
  const distanceKm = distanceMeters / 1000;
  const pace = distanceKm > 0 ? durationSec / 60 / distanceKm : 0;
  const steps = estimateSteps(distanceMeters);
  const calories = estimateCalories(distanceKm, latestWeightKg);
  const routeUrl = buildGoogleRouteUrl(route);

  const start = () => {
    if (!navigator.geolocation) {
      message.error(t('fitnessPage.sNoGeo'));
      return;
    }
    setError('');
    setRoute([]);
    setDistanceMeters(0);
    setDurationSec(0);
    setStartIso(dayjs().toISOString());
    setIsTracking(true);

    timerRef.current = window.setInterval(() => setDurationSec((prev) => prev + 1), 1000);

    watchRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const nextPoint: WalkPoint = { lat: position.coords.latitude, lon: position.coords.longitude, ts: dayjs().toISOString() };
        setRoute((prev) => {
          if (!prev.length) return [nextPoint];
          const last = prev[prev.length - 1];
          const delta = haversineMeters({ lat: last.lat, lon: last.lon }, { lat: nextPoint.lat, lon: nextPoint.lon });
          if (delta < 3 || delta > 300) return prev;
          setDistanceMeters((d) => d + delta);
          return [...prev, nextPoint];
        });
      },
      (err) => setError(err.message || t('fitnessPage.sGeoFailed')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 },
    );
  };

  const stop = () => {
    if (watchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsTracking(false);

    if (!startIso || route.length < 2 || distanceMeters < 10) {
      message.warning(t('fitnessPage.sTooShort'));
      return;
    }

    const km = distanceMeters / 1000;
    const avgPaceMinPerKm = km > 0 ? durationSec / 60 / km : 0;
    const session: WalkSession = {
      id: `walk-${Date.now()}`,
      startTime: startIso,
      endTime: dayjs().toISOString(),
      durationSec,
      distanceKm: Math.round(km * 100) / 100,
      avgPaceMinPerKm: Math.round(avgPaceMinPerKm * 100) / 100,
      caloriesBurned: estimateCalories(km, latestWeightKg),
      steps: estimateSteps(distanceMeters),
      route,
    };
    updateData({ walkSessions: [session, ...sessions] } as any);
    message.success(t('fitnessPage.sSaved'));
    onSaved?.();
  };

  const remove = (id: string) => { updateData({ walkSessions: sessions.filter((s) => s.id !== id) } as any); };

  return { isTracking, route, distanceKm, durationSec, error, steps, calories, pace, routeUrl, start, stop, remove, sessions };
}
