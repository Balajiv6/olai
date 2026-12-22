import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useAppData } from '../context/AppContext';
import { usePrivacy } from '../context/PrivacyContext';
import ReminderService from '../services/ReminderService';
import { actionTodosToCreate, eventSlots, reminderSchedule, stampActionDates, type EventReminder } from '../utils/calendar';
import { dayKey } from '../utils/fitnessHub';
import { timeLabel } from '../utils/calendarFormat';

/** Notification text for one reminder: "Today", "Tomorrow" or "In N days", with the time for appointments. */
export function reminderBody(r: Pick<EventReminder, 'daysBefore' | 'time'>, t: TFunction, locale: string): string {
  const when = r.daysBefore === 0 ? t('calendar.notifToday') : r.daysBefore === 1 ? t('calendar.notifTomorrow') : t('calendar.notifDays', { count: r.daysBefore });
  const tl = timeLabel(r.time, locale);
  return tl ? t('calendar.notifAtTime', { when, time: tl }) : t('calendar.notifBody', { when });
}

/**
 * App-wide calendar plumbing: creates the linked to-do of "needs an action" events once their earliest reminder is due, and on the
 * phone keeps the scheduled notifications equal to a rolling window (soonest N under the platform limit, shared with `otherPending`
 * fitness reminders). Re-runs when the events change, the language changes, or the app becomes visible again.
 */
export function useCalendarSync(otherPending: number): void {
  const { data, updateData, isDemo } = useAppData();
  const { t, i18n } = useTranslation();
  const { prefs } = usePrivacy();
  const hideTitles = prefs.hideAmounts;
  const events = data?.events;
  const todos = data?.todos;
  const created = useRef(new Set<string>());
  const locale = data?.settings?.locale || i18n.language;

  const signature = useMemo(() => JSON.stringify((events ?? []).map((e) => [e.id, e.title, e.date, e.time, e.repeat, e.remindDays])), [events]);

  useEffect(() => {
    if (!data) return undefined;
    const run = () => {
      const made = actionTodosToCreate(events ?? [], todos ?? [], dayKey(new Date()))
        .filter((x) => !created.current.has(`${x.eventId}|${x.dueDate}`));
      if (made.length === 0) return;
      const keys = made.map((x) => `${x.eventId}|${x.dueDate}`);
      keys.forEach((k) => created.current.add(k));
      // Remember a key only once the write succeeded, so a failed write is retried on the next run.
      Promise.resolve(updateData({ todos: [...(todos ?? []), ...made], events: stampActionDates(events ?? [], made) }))
        .catch(() => { keys.forEach((k) => created.current.delete(k)); });
    };
    run();
    const onVisible = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` stands for `events`
  }, [!!data, signature, todos]);

  useEffect(() => {
    // Demo mode shows sample data: it must never replace the real scheduled notifications.
    if (!ReminderService.isNative() || !data || isDemo) return undefined;
    const run = () => {
      const plan = reminderSchedule(events ?? [], new Date(), eventSlots(otherPending));
      ReminderService.syncEvents(plan.map((r) => ({ id: r.id, key: r.key, at: r.at, title: hideTitles ? t('calendar.notifGenericTitle') : r.title, body: reminderBody(r, t, locale) }))).catch(() => undefined);
    };
    const id = window.setTimeout(run, 600);
    const onVisible = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearTimeout(id); document.removeEventListener('visibilitychange', onVisible); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` stands for `events`
  }, [!!data, signature, otherPending, i18n.language, locale, isDemo, hideTitles]);
}
