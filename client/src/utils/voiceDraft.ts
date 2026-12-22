import dayjs from 'dayjs';
import type { NoteItem, TodoItem } from '../types';
import type { VoiceDraft } from './voiceCommand';

/**
 * Turns a parsed voice draft into the form drafts the Planner opens (nothing is saved here). Pure: `today` is passed in.
 * Ids are left empty; the page assigns them on save.
 */
export function draftFromVoice(
  d: VoiceDraft,
  today: Date,
  taskHasDue: boolean,
  noteCategory = 'General',
): { todo?: TodoItem; note?: NoteItem } {
  if (d.kind === 'note') {
    const now = dayjs(today).toISOString();
    return {
      note: { id: '', title: d.title, content: d.body ?? d.title, category: noteCategory, createdAt: now, updatedAt: now, isPinned: false },
    };
  }

  const base: TodoItem = {
    id: '',
    name: d.title,
    priority: d.priority ?? 'medium',
    status: 'yet to start',
    category: 'General',
    location: d.kind === 'task' ? d.location ?? '' : '',
    isAppointment: false,
  };

  // A dated task without due-date support becomes an appointment (the user can still switch it back).
  const asAppointment = d.kind === 'appointment' || (!taskHasDue && !!(d.date || d.time));
  if (asAppointment) {
    return {
      todo: {
        ...base,
        location: '',
        isAppointment: true,
        appointmentDate: d.date ?? (d.time ? dayjs(today).format('YYYY-MM-DD') : undefined),
        appointmentTime: d.time,
        appointmentLocation: d.location ?? '',
        alertDayBefore: false,
        alert30MinsBefore: !!d.remind,
        alert15MinsBefore: false,
      },
    };
  }
  const todo: TodoItem = { ...base };
  if (d.date) {
    todo.dueDate = d.date;
    if (d.time) todo.dueTime = d.time;
  }
  return { todo };
}
