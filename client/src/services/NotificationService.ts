import { Capacitor } from '@capacitor/core';
import dayjs from 'dayjs';
import type { TodoItem } from '../types';

/**
 * NotificationService - Handles scheduling and managing local notifications for appointments
 * 
 * For web: Uses browser notifications API
 * For mobile: Can be extended with Capacitor Local Notifications plugin
 */

export class NotificationService {
  /**
   * Request notification permission from the user
   */
  static async requestPermission(): Promise<boolean> {
    if (!('Notification' in window)) {
      console.warn('Notifications not supported in this browser');
      return false;
    }

    if (Capacitor.isNativePlatform()) {
      // TODO: appointment alerts are not delivered natively yet; reuse services/ReminderService.ts (LocalNotifications adapter, built for the fitness reminders).
      // For mobile apps, you would use @capacitor/local-notifications
      // Example: await LocalNotifications.requestPermissions();
      return true;
    }

    // For web
    if (Notification.permission === 'granted') {
      return true;
    }

    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    }

    return false;
  }

  /**
   * Schedule notifications for a TODO appointment
   */
  static async scheduleAppointmentNotifications(todo: TodoItem): Promise<void> {
    if (!todo.isAppointment || !todo.appointmentDate) {
      return;
    }

    const hasPermission = await this.requestPermission();
    if (!hasPermission) {
      console.warn('Notification permission not granted');
      return;
    }

    const appointmentDateTime = dayjs(todo.appointmentDate);
    if (todo.appointmentTime) {
      const [hours, minutes] = todo.appointmentTime.split(':');
      appointmentDateTime.hour(parseInt(hours)).minute(parseInt(minutes));
    }

    const now = dayjs();

    // Schedule 1 day before alert
    if (todo.alertDayBefore) {
      const alertTime = appointmentDateTime.subtract(1, 'day');
      if (alertTime.isAfter(now)) {
        this.scheduleNotification(
          `Reminder: ${todo.name}`,
          `Your appointment is tomorrow at ${todo.appointmentTime || 'scheduled time'}${todo.appointmentLocation ? ` - ${todo.appointmentLocation}` : ''}`,
          alertTime.toDate()
        );
      }
    }

    // Schedule 30 minutes before alert
    if (todo.alert30MinsBefore) {
      const alertTime = appointmentDateTime.subtract(30, 'minutes');
      if (alertTime.isAfter(now)) {
        this.scheduleNotification(
          `Upcoming: ${todo.name}`,
          `Your appointment starts in 30 minutes${todo.appointmentLocation ? ` at ${todo.appointmentLocation}` : ''}`,
          alertTime.toDate()
        );
      }
    }

    // Schedule 15 minutes before alert
    if (todo.alert15MinsBefore) {
      const alertTime = appointmentDateTime.subtract(15, 'minutes');
      if (alertTime.isAfter(now)) {
        this.scheduleNotification(
          `Starting Soon: ${todo.name}`,
          `Your appointment starts in 15 minutes${todo.appointmentLocation ? ` at ${todo.appointmentLocation}` : ''}`,
          alertTime.toDate()
        );
      }
    }
  }

  /**
   * Schedule a single notification
   */
  private static scheduleNotification(title: string, body: string, scheduledTime: Date): void {
    const delay = scheduledTime.getTime() - Date.now();
    
    if (delay <= 0) {
      // Show immediately if time has passed
      this.showNotification(title, body);
      return;
    }

    if (Capacitor.isNativePlatform()) {
      // For mobile: Use Capacitor Local Notifications
      // Example implementation:
      /*
      await LocalNotifications.schedule({
        notifications: [{
          title,
          body,
          id: Math.floor(Math.random() * 100000),
          schedule: { at: scheduledTime },
          sound: undefined,
          attachments: undefined,
          actionTypeId: '',
          extra: null
        }]
      });
      */
      console.log(`[Mobile] Would schedule notification: ${title} at ${scheduledTime}`);
    } else {
      // For web: Use setTimeout to show notification
      setTimeout(() => {
        this.showNotification(title, body);
      }, delay);
    }
  }

  /**
   * Show a notification immediately
   */
  static showNotification(title: string, body: string): void {
    if (!('Notification' in window)) {
      console.warn('Notifications not supported');
      return;
    }

    if (Notification.permission === 'granted') {
      new Notification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
      });
    }
  }

  /**
   * Check for upcoming appointments and show in-app alerts
   */
  static getUpcomingAppointmentAlerts(todos: TodoItem[]): {
    dueToday: TodoItem[];
    dueTomorrow: TodoItem[];
    dueIn30Mins: TodoItem[];
    dueIn15Mins: TodoItem[];
  } {
    const now = dayjs();
    const today = now.startOf('day');
    const tomorrow = today.add(1, 'day');

    const appointments = todos.filter(t => t.isAppointment && t.appointmentDate && t.status !== 'done'); // archived items are always done

    const dueToday: TodoItem[] = [];
    const dueTomorrow: TodoItem[] = [];
    const dueIn30Mins: TodoItem[] = [];
    const dueIn15Mins: TodoItem[] = [];

    appointments.forEach(todo => {
      const appointmentDateTime = dayjs(todo.appointmentDate);
      if (todo.appointmentTime) {
        const [hours, minutes] = todo.appointmentTime.split(':');
        appointmentDateTime.hour(parseInt(hours)).minute(parseInt(minutes));
      }

      const appointmentDay = appointmentDateTime.startOf('day');

      if (appointmentDay.isSame(today)) {
        dueToday.push(todo);
        
        // Check if it's within 30 or 15 minutes
        const minutesUntil = appointmentDateTime.diff(now, 'minutes');
        if (minutesUntil > 0 && minutesUntil <= 30) {
          dueIn30Mins.push(todo);
        }
        if (minutesUntil > 0 && minutesUntil <= 15) {
          dueIn15Mins.push(todo);
        }
      } else if (appointmentDay.isSame(tomorrow)) {
        dueTomorrow.push(todo);
      }
    });

    return { dueToday, dueTomorrow, dueIn30Mins, dueIn15Mins };
  }
}
