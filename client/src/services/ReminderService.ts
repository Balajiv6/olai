import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import i18n from '../i18n';
import { toCapacitorWeekday, type PlannedReminder } from '../utils/reminders';

export type ReminderPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';
/** Marks notifications created by the fitness planner so other features' notifications are never cancelled. */
export const REMINDER_SRC = 'pp-fitness';
/** Marks notifications created for calendar events (kept apart from the fitness ones). */
export const CALENDAR_SRC = 'pp-calendar';
export const TEST_REMINDER_ID = 2147483000;
const EVENT = 'pp-reminder';

export interface CalendarNotification { id: number; key: string; at: Date; title: string; body: string }

export interface ReminderPayload { kind: string; title: string; body: string; key: string }

const isNative = () => Capacitor.isNativePlatform();
const webNotifications = () => typeof window !== 'undefined' && 'Notification' in window;

const textOf = (item: Pick<PlannedReminder, 'titleKey' | 'bodyKey' | 'params'>) => ({
  title: String(i18n.t(item.titleKey, item.params)),
  body: String(i18n.t(item.bodyKey, item.params)),
});

/** Payload for the in-app banner (web fallback and the test reminder). */
export function payloadFor(item: PlannedReminder): ReminderPayload {
  return { kind: item.kind, key: item.key, ...textOf(item) };
}

/** In-app channel between the web engine and `ReminderBanner`. */
export function emitReminder(detail: ReminderPayload | { missed: number }): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail }));
}
export function onReminder(cb: (detail: ReminderPayload & { missed?: number }) => void): () => void {
  const h = (e: Event) => cb((e as CustomEvent).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}

/** Show a system notification on the web when allowed (the banner is shown separately). */
export function showWebNotification(p: ReminderPayload): void {
  if (webNotifications() && Notification.permission === 'granted') {
    try { new Notification(p.title, { body: p.body }); } catch { /* some browsers only allow it from a service worker */ }
  }
}

export const ReminderService = {
  /** True on the native apps (reminders work with the app closed). */
  isNative,

  isSupported(): boolean {
    return isNative() || webNotifications();
  },

  async checkPermission(): Promise<ReminderPermission> {
    if (isNative()) {
      try {
        const r = await LocalNotifications.checkPermissions();
        return r.display === 'granted' ? 'granted' : r.display === 'denied' ? 'denied' : 'prompt';
      } catch {
        return 'unsupported';
      }
    }
    if (!webNotifications()) return 'unsupported';
    return Notification.permission === 'default' ? 'prompt' : (Notification.permission as ReminderPermission);
  },

  /** Must be called from a user gesture on the web. */
  async requestPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
    if (isNative()) {
      try {
        const r = await LocalNotifications.requestPermissions();
        return r.display === 'granted' ? 'granted' : 'denied';
      } catch {
        return 'unsupported';
      }
    }
    if (!webNotifications()) return 'unsupported';
    try {
      return (await Notification.requestPermission()) === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  },

  /** Native only: replace our scheduled reminders by `items`. The web fallback is `useReminderEngine`. */
  async sync(items: PlannedReminder[]): Promise<void> {
    if (!isNative()) return;
    const pending = await LocalNotifications.getPending();
    const wanted = new Set(items.map((i) => i.id));
    const stale = (pending.notifications || [])
      .filter((n) => (n as { extra?: { src?: string } }).extra?.src === REMINDER_SRC && !wanted.has(n.id))
      .map((n) => ({ id: n.id }));
    if (stale.length > 0) await LocalNotifications.cancel({ notifications: stale });
    if (items.length === 0) return;
    await LocalNotifications.schedule({
      notifications: items.map((i) => ({
        id: i.id,
        ...textOf(i),
        schedule: {
          on: { hour: i.hour, minute: i.minute, ...(i.weekday ? { weekday: toCapacitorWeekday(i.weekday) } : {}) },
          allowWhileIdle: true,
        },
        extra: { src: REMINDER_SRC, kind: i.kind, key: i.key },
      })),
    });
  },

  /** Native only: replace our scheduled calendar notifications by `items` (one-shot, at a date and time). */
  async syncEvents(items: CalendarNotification[]): Promise<void> {
    if (!isNative()) return;
    const pending = await LocalNotifications.getPending();
    const wanted = new Set(items.map((i) => i.id));
    const stale = (pending.notifications || [])
      .filter((n) => (n as { extra?: { src?: string } }).extra?.src === CALENDAR_SRC && !wanted.has(n.id))
      .map((n) => ({ id: n.id }));
    if (stale.length > 0) await LocalNotifications.cancel({ notifications: stale });
    if (items.length === 0) return;
    await LocalNotifications.schedule({
      notifications: items.map((i) => ({
        id: i.id,
        title: i.title,
        body: i.body,
        schedule: { at: i.at, allowWhileIdle: true },
        extra: { src: CALENDAR_SRC, kind: 'calendar', key: i.key },
      })),
    });
  },

  /** Native only: cancels every scheduled notification of the app (used by "erase everything"). */
  async cancelAll(): Promise<void> {
    if (!isNative()) return;
    const pending = await LocalNotifications.getPending();
    const all = (pending.notifications || []).map((n) => ({ id: n.id }));
    if (all.length > 0) await LocalNotifications.cancel({ notifications: all });
    // Notifications already on the lock screen or in the notification centre carry titles and bodies too.
    await LocalNotifications.removeAllDeliveredNotifications();
  },

  /** A reminder in about two seconds so the user can see how it looks. */
  async sendTest(): Promise<void> {
    const text = { title: String(i18n.t('fitnessHub.notifWaterTitle')), body: String(i18n.t('fitnessHub.notifWaterBody')) };
    if (isNative()) {
      await LocalNotifications.schedule({
        notifications: [{ id: TEST_REMINDER_ID, ...text, schedule: { at: new Date(Date.now() + 2000) }, extra: { src: REMINDER_SRC, kind: 'test', key: 'test' } }],
      });
      return;
    }
    const p = { kind: 'test', key: 'test', ...text };
    emitReminder(p);
    showWebNotification(p);
  },

  /** Native tap handler; returns an unsubscribe function. */
  onTap(cb: (extra: { kind?: string; key?: string }) => void): () => void {
    if (!isNative()) return () => undefined;
    let off: (() => void) | undefined;
    let cancelled = false;
    LocalNotifications.addListener('localNotificationActionPerformed', (e) => cb((e.notification?.extra as { kind?: string; key?: string }) || {}))
      .then((h) => { if (cancelled) void h.remove(); else off = () => { void h.remove(); }; })
      .catch(() => undefined);
    return () => { cancelled = true; off?.(); };
  },
};

export default ReminderService;
