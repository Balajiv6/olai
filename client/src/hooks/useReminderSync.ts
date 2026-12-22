import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppData } from '../context/AppContext';
import ReminderService from '../services/ReminderService';
import { buildWeekSchedule } from '../utils/fitnessHub';
import { buildReminderSchedule, thinToBudget, type PlannedReminder, type ReminderKind } from '../utils/reminders';

let lastError: string | null = null;
const listeners = new Set<() => void>();
const setLastError = (e: string | null) => { if (e !== lastError) { lastError = e; listeners.forEach((l) => l()); } };

/** Last native sync error (shared by the app-wide host and the Reminders sheet). */
export function useReminderSyncError(): string | null {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => lastError, () => null);
}

export interface ReminderPlan { items: PlannedReminder[]; thinned: ReminderKind[]; capped: number; master: boolean }

/** The reminders the current settings produce, already within the platform budget. */
export function useReminderPlan(): ReminderPlan {
  const { data } = useAppData();
  const reminders = data?.settings?.fitness?.reminders;
  const meals = data?.settings?.fitness?.meals;
  const plans = data?.workoutPlans;
  return useMemo(() => {
    const week = buildWeekSchedule(plans || []);
    const workoutWeekdays = ([1, 2, 3, 4, 5, 6, 7] as const).filter((d) => week[d].length > 0);
    const planned = buildReminderSchedule(reminders, { meals: meals || [], workoutWeekdays }, new Date());
    return { ...thinToBudget(planned), master: !!reminders?.master };
  }, [reminders, meals, plans]);
}

/**
 * Keeps the native schedule equal to the plan: 600 ms after any change (and after a language change), and again when the app becomes
 * visible (self-heals after OS clean-ups). Returns the last sync error, if any, so the sheet can warn; data always stays saved.
 */
export function useReminderSync(items: PlannedReminder[], active: boolean): string | null {
  const { i18n } = useTranslation();
  const { isDemo } = useAppData();
  const error = useReminderSyncError();
  const signature = useMemo(() => items.map((i) => `${i.id}:${i.hour}:${i.minute}:${i.weekday ?? 0}:${i.params?.meal ?? ''}`).join('|'), [items]);

  useEffect(() => {
    // Demo mode never touches the real scheduled notifications.
    if (!active || isDemo || !ReminderService.isNative()) return undefined;
    const run = () => { ReminderService.sync(items).then(() => setLastError(null)).catch((e: unknown) => setLastError(e instanceof Error ? e.message : 'sync failed')); };
    const id = window.setTimeout(run, 600);
    const onVisible = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearTimeout(id); document.removeEventListener('visibilitychange', onVisible); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` stands for `items`
  }, [signature, active, i18n.language, isDemo]);

  return error;
}
