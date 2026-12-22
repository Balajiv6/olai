import { useCallback, useRef } from 'react';
import { useAppData } from '../context/AppContext';
import type { FitnessDayLog, FitnessPrefs } from '../types';
import { patchDay, pruneFitnessLog } from '../utils/fitnessHub';

/** Reads and writes the per-day fitness log with immutable patches (never mutates). */
export function useFitnessLog() {
  const { data, updateData } = useAppData();
  const logRef = useRef<Record<string, FitnessDayLog> | undefined>(undefined);
  logRef.current = data?.fitnessLog;

  /** `patch` may be a function of the day's latest value, so quick successive writes (two glasses, an undo) never lose each other. */
  const setDay = useCallback((key: string, patch: Partial<FitnessDayLog> | ((prev: FitnessDayLog) => Partial<FitnessDayLog>)) => {
    const resolved = typeof patch === 'function' ? patch(logRef.current?.[key] || {}) : patch;
    const next = pruneFitnessLog(patchDay(logRef.current, key, resolved), new Date());
    logRef.current = next;
    return updateData({ fitnessLog: next });
  }, [updateData]);

  return { log: data?.fitnessLog, setDay };
}

/** Reads and writes `settings.fitness`; patches spread the existing settings and preferences. */
export function useFitnessPrefs() {
  const { data, updateData } = useAppData();
  const prefs: FitnessPrefs = data?.settings?.fitness || {};
  const ref = useRef<FitnessPrefs>(prefs);
  ref.current = prefs;
  const settingsRef = useRef(data?.settings);
  settingsRef.current = data?.settings;

  const setPrefs = useCallback((patch: Partial<FitnessPrefs>) => {
    const next = { ...ref.current, ...patch };
    ref.current = next;
    return updateData({ settings: { ...(settingsRef.current as NonNullable<typeof settingsRef.current>), fitness: next } });
  }, [updateData]);

  return { prefs, setPrefs };
}
