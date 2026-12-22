import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ln = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  getPending: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
  addListener: vi.fn(),
  removeAllDeliveredNotifications: vi.fn(),
}));
const cap = vi.hoisted(() => ({ native: false }));

vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: ln }));
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<typeof import('@capacitor/core')>()), Capacitor: { isNativePlatform: () => cap.native, getPlatform: () => (cap.native ? 'ios' : 'web') } }));

import '../i18n';
import ReminderService, { CALENDAR_SRC, REMINDER_SRC, TEST_REMINDER_ID, emitReminder, onReminder, payloadFor, showWebNotification } from './ReminderService';
import type { PlannedReminder } from '../utils/reminders';

const item = (over: Partial<PlannedReminder> = {}): PlannedReminder => ({
  key: 'water@0900', id: 11, kind: 'water', hour: 9, minute: 0, titleKey: 'fitnessHub.notifWaterTitle', bodyKey: 'fitnessHub.notifWaterBody', ...over,
});

beforeEach(() => {
  Object.values(ln).forEach((f) => f.mockReset());
  ln.getPending.mockResolvedValue({ notifications: [] });
  ln.schedule.mockResolvedValue(undefined);
  ln.cancel.mockResolvedValue(undefined);
  ln.removeAllDeliveredNotifications.mockResolvedValue(undefined);
});
afterEach(() => { cap.native = false; vi.unstubAllGlobals(); });

describe('ReminderService native', () => {
  beforeEach(() => { cap.native = true; });

  it('syncEvents schedules one-shot notifications at a date and cancels only stale calendar ones', async () => {
    ln.getPending.mockResolvedValue({ notifications: [
      { id: 1, extra: { src: CALENDAR_SRC } }, { id: 2, extra: { src: CALENDAR_SRC } }, { id: 3, extra: { src: REMINDER_SRC } }, { id: 4, extra: { src: 'appointments' } },
    ] });
    const at = new Date(2031, 4, 16, 9, 0);
    await ReminderService.syncEvents([{ id: 2, key: 'ev:x:2031-05-16:0', at, title: 'Dentist', body: 'Today at 9:00' }]);
    expect(ln.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }] });
    expect(ln.schedule).toHaveBeenCalledWith({ notifications: [{
      id: 2, title: 'Dentist', body: 'Today at 9:00', schedule: { at, allowWhileIdle: true }, extra: { src: CALENDAR_SRC, kind: 'calendar', key: 'ev:x:2031-05-16:0' },
    }] });
  });

  it('syncEvents with nothing to schedule only cancels, and does nothing on the web', async () => {
    ln.getPending.mockResolvedValue({ notifications: [{ id: 1, extra: { src: CALENDAR_SRC } }] });
    await ReminderService.syncEvents([]);
    expect(ln.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }] });
    expect(ln.schedule).not.toHaveBeenCalled();
    cap.native = false;
    ln.cancel.mockClear();
    await ReminderService.syncEvents([{ id: 2, key: 'k', at: new Date(), title: 't', body: 'b' }]);
    expect(ln.getPending).toHaveBeenCalledTimes(1);
    expect(ln.schedule).not.toHaveBeenCalled();
  });

  it('cancelAll cancels every pending notification, whoever scheduled it', async () => {
    ln.getPending.mockResolvedValue({ notifications: [{ id: 1, extra: { src: REMINDER_SRC } }, { id: 99, extra: { src: 'appointments' } }] });
    await ReminderService.cancelAll();
    expect(ln.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }, { id: 99 }] });
    expect(ln.removeAllDeliveredNotifications).toHaveBeenCalledTimes(1);
    ln.cancel.mockClear();
    ln.getPending.mockResolvedValue({ notifications: [] });
    await ReminderService.cancelAll();
    expect(ln.cancel).not.toHaveBeenCalled();
  });

  it('cancels only stale pp-fitness reminders, never other features', async () => {
    ln.getPending.mockResolvedValue({
      notifications: [
        { id: 1, extra: { src: REMINDER_SRC } }, // stale
        { id: 11, extra: { src: REMINDER_SRC } }, // still wanted
        { id: 99, extra: { src: 'appointments' } }, // someone else's
        { id: 100 }, // no extra at all
      ],
    });
    await ReminderService.sync([item()]);
    expect(ln.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }] });
  });

  it('schedules repeating entries with translated static text and Capacitor weekdays', async () => {
    await ReminderService.sync([item(), item({ key: 'workout@1-1730', id: 12, kind: 'workout', hour: 17, minute: 30, weekday: 1, titleKey: 'fitnessHub.notifWorkoutTitle', bodyKey: 'fitnessHub.notifWorkoutBody' }), item({ key: 'workout@7-1730', id: 13, weekday: 7 })]);
    expect(ln.cancel).not.toHaveBeenCalled();
    const sent = ln.schedule.mock.calls[0][0].notifications;
    expect(sent).toHaveLength(3);
    expect(sent[0]).toMatchObject({ id: 11, title: 'Time for water', body: 'Have a glass of water.', schedule: { on: { hour: 9, minute: 0 }, allowWhileIdle: true }, extra: { src: REMINDER_SRC, kind: 'water', key: 'water@0900' } });
    expect(sent[0].schedule.on.weekday).toBeUndefined();
    expect(sent[1].schedule.on).toEqual({ hour: 17, minute: 30, weekday: 2 });
    expect(sent[2].schedule.on.weekday).toBe(1);
  });

  it('with nothing planned it only cancels', async () => {
    ln.getPending.mockResolvedValue({ notifications: [{ id: 5, extra: { src: REMINDER_SRC } }] });
    await ReminderService.sync([]);
    expect(ln.cancel).toHaveBeenCalledWith({ notifications: [{ id: 5 }] });
    expect(ln.schedule).not.toHaveBeenCalled();
  });

  it('handles a missing notifications array', async () => {
    ln.getPending.mockResolvedValue({});
    await ReminderService.sync([item()]);
    expect(ln.schedule).toHaveBeenCalledTimes(1);
  });

  it('permission paths', async () => {
    expect(ReminderService.isNative()).toBe(true);
    expect(ReminderService.isSupported()).toBe(true);
    ln.checkPermissions.mockResolvedValueOnce({ display: 'granted' });
    expect(await ReminderService.checkPermission()).toBe('granted');
    ln.checkPermissions.mockResolvedValueOnce({ display: 'denied' });
    expect(await ReminderService.checkPermission()).toBe('denied');
    ln.checkPermissions.mockResolvedValueOnce({ display: 'prompt' });
    expect(await ReminderService.checkPermission()).toBe('prompt');
    ln.checkPermissions.mockRejectedValueOnce(new Error('x'));
    expect(await ReminderService.checkPermission()).toBe('unsupported');
    ln.requestPermissions.mockResolvedValueOnce({ display: 'granted' });
    expect(await ReminderService.requestPermission()).toBe('granted');
    ln.requestPermissions.mockResolvedValueOnce({ display: 'denied' });
    expect(await ReminderService.requestPermission()).toBe('denied');
    ln.requestPermissions.mockRejectedValueOnce(new Error('x'));
    expect(await ReminderService.requestPermission()).toBe('unsupported');
  });

  it('sends a test notification a moment from now', async () => {
    await ReminderService.sendTest();
    const n = ln.schedule.mock.calls[0][0].notifications[0];
    expect(n.id).toBe(TEST_REMINDER_ID);
    expect(n.schedule.at.getTime()).toBeGreaterThan(Date.now());
    expect(n.extra.src).toBe(REMINDER_SRC);
  });

  it('onTap subscribes and unsubscribes', async () => {
    const remove = vi.fn();
    let handler: (e: unknown) => void = () => undefined;
    ln.addListener.mockImplementation((_name: string, h: (e: unknown) => void) => { handler = h; return Promise.resolve({ remove }); });
    const cb = vi.fn();
    const off = ReminderService.onTap(cb);
    await Promise.resolve();
    handler({ notification: { extra: { kind: 'water' } } });
    handler({ notification: {} });
    expect(cb).toHaveBeenNthCalledWith(1, { kind: 'water' });
    expect(cb).toHaveBeenNthCalledWith(2, {});
    off();
    expect(remove).toHaveBeenCalled();
  });

  it('onTap unsubscribed before the listener resolves still removes it', async () => {
    const remove = vi.fn();
    ln.addListener.mockResolvedValue({ remove });
    const off = ReminderService.onTap(vi.fn());
    off();
    await Promise.resolve();
    await Promise.resolve();
    expect(remove).toHaveBeenCalled();
  });
});

describe('ReminderService web fallback', () => {
  it('sync does nothing on the web', async () => {
    await ReminderService.sync([item()]);
    expect(ln.getPending).not.toHaveBeenCalled();
    expect(ln.schedule).not.toHaveBeenCalled();
    expect(ReminderService.onTap(vi.fn())()).toBeUndefined();
  });

  it('reports unsupported without the Notification API', async () => {
    const saved = (window as unknown as { Notification?: unknown }).Notification;
    delete (window as unknown as { Notification?: unknown }).Notification;
    expect(ReminderService.isSupported()).toBe(false);
    expect(await ReminderService.checkPermission()).toBe('unsupported');
    expect(await ReminderService.requestPermission()).toBe('unsupported');
    (window as unknown as { Notification?: unknown }).Notification = saved;
  });

  it('maps Notification permission and requests it', async () => {
    const ctor = vi.fn() as unknown as { permission: string; requestPermission: () => Promise<string> };
    ctor.permission = 'default';
    ctor.requestPermission = vi.fn().mockResolvedValue('granted');
    vi.stubGlobal('Notification', ctor);
    expect(ReminderService.isSupported()).toBe(true);
    expect(await ReminderService.checkPermission()).toBe('prompt');
    expect(await ReminderService.requestPermission()).toBe('granted');
    ctor.permission = 'denied';
    expect(await ReminderService.checkPermission()).toBe('denied');
    ctor.requestPermission = vi.fn().mockResolvedValue('denied');
    expect(await ReminderService.requestPermission()).toBe('denied');
    ctor.requestPermission = vi.fn().mockRejectedValue(new Error('x'));
    expect(await ReminderService.requestPermission()).toBe('denied');
  });

  it('sendTest raises the in-app banner event and a system notification when allowed', async () => {
    const ctor = vi.fn() as unknown as { permission: string };
    ctor.permission = 'granted';
    vi.stubGlobal('Notification', ctor);
    const seen = vi.fn();
    const off = onReminder(seen);
    await ReminderService.sendTest();
    off();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ kind: 'test', title: 'Time for water' }));
    expect(ctor).toHaveBeenCalledWith('Time for water', { body: 'Have a glass of water.' });
  });

  it('showWebNotification tolerates a constructor that throws and a denied permission', () => {
    const ctor = vi.fn(() => { throw new Error('nope'); }) as unknown as { permission: string };
    ctor.permission = 'granted';
    vi.stubGlobal('Notification', ctor);
    expect(() => showWebNotification({ kind: 'x', key: 'x', title: 't', body: 'b' })).not.toThrow();
    ctor.permission = 'denied';
    expect(() => showWebNotification({ kind: 'x', key: 'x', title: 't', body: 'b' })).not.toThrow();
  });

  it('payloadFor translates with params and the event bus delivers missed counts', () => {
    const p = payloadFor(item({ kind: 'meal', key: 'meal:l', titleKey: 'fitnessHub.notifMealTitle', bodyKey: 'fitnessHub.notifMealBody', params: { meal: 'Lunch' } }));
    expect(p).toMatchObject({ kind: 'meal', title: 'Lunch time' });
    const seen = vi.fn();
    const off = onReminder(seen);
    emitReminder({ missed: 3 });
    off();
    emitReminder({ missed: 4 });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith({ missed: 3 });
  });
});
