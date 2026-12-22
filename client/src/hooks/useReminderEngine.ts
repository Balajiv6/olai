import { useEffect } from 'react';
import { emitReminder, payloadFor, showWebNotification } from '../services/ReminderService';
import { dueBetween, nextDueAt, type PlannedReminder } from '../utils/reminders';

const MAX_TIMEOUT = 2 ** 31 - 1;
/** A firing older than this counts as missed (tab was hidden or the computer slept). */
export const FRESH_MS = 2 * 60 * 1000;

/**
 * Web fallback: one timer to the next due reminder, rescheduled after every fire and when the tab becomes visible.
 * Several firings at once (or an old one) become a single catch-up banner instead of being replayed.
 */
export function useReminderEngine(items: PlannedReminder[], enabled: boolean): void {
  useEffect(() => {
    if (!enabled || items.length === 0) return undefined;
    let timer: number | undefined;
    let last = Date.now();

    const check = () => {
      const now = new Date();
      const due = dueBetween(items, new Date(last), now);
      last = now.getTime();
      if (due.length === 1 && now.getTime() - due[0].at.getTime() <= FRESH_MS) {
        const p = payloadFor(due[0].item);
        emitReminder(p);
        showWebNotification(p);
      } else if (due.length > 0) {
        emitReminder({ missed: due.length });
      }
    };
    const arm = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const next = Math.min(...items.map((i) => nextDueAt(i, now).getTime()));
      timer = window.setTimeout(() => { check(); arm(); }, Math.min(Math.max(next - now.getTime(), 0) + 20, MAX_TIMEOUT));
    };
    const onVisible = () => { if (document.visibilityState === 'visible') { check(); arm(); } };

    arm();
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [items, enabled]);
}
