import { describe, it, expect, vi, afterEach } from 'vitest';
import dayjs from 'dayjs';
import type { TodoItem } from '../types';
import { NotificationService } from './NotificationService';

const appt = (id: string, over: Partial<TodoItem> = {}): TodoItem => ({
  id, name: id, priority: 'medium', status: 'yet to start', isAppointment: true,
  appointmentDate: dayjs().format('YYYY-MM-DD'), ...over,
});

afterEach(() => { vi.useRealTimers(); });

describe('NotificationService.getUpcomingAppointmentAlerts', () => {
  it('lists open appointments due today and tomorrow', () => {
    const r = NotificationService.getUpcomingAppointmentAlerts([
      appt('today'),
      appt('tomorrow', { appointmentDate: dayjs().add(1, 'day').format('YYYY-MM-DD') }),
      appt('later', { appointmentDate: dayjs().add(5, 'day').format('YYYY-MM-DD') }),
    ]);
    expect(r.dueToday.map((x) => x.id)).toEqual(['today']);
    expect(r.dueTomorrow.map((x) => x.id)).toEqual(['tomorrow']);
  });

  it('skips completed appointments, and therefore archived ones (archived items are always done)', () => {
    const r = NotificationService.getUpcomingAppointmentAlerts([
      appt('open'),
      appt('done', { status: 'done' }),
      appt('archived', { status: 'done', archivedAt: new Date().toISOString() }),
      appt('tomorrowDone', { status: 'done', appointmentDate: dayjs().add(1, 'day').format('YYYY-MM-DD') }),
    ]);
    expect(r.dueToday.map((x) => x.id)).toEqual(['open']);
    expect(r.dueTomorrow).toEqual([]);
  });

  it('ignores tasks and appointments without a date', () => {
    const r = NotificationService.getUpcomingAppointmentAlerts([appt('t', { isAppointment: false }), appt('nodate', { appointmentDate: undefined })]);
    expect(r.dueToday).toEqual([]);
  });
});
