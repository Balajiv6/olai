import { describe, it, expect } from 'vitest';
import { draftFromVoice } from './voiceDraft';
import { parseVoiceCommand } from './voiceCommand';
import { validateTaskName, validateAppointmentTitle, validateNoteTitle } from './validation';
import fixtures from './voiceCommand.fixtures.json';

const today = new Date('2026-12-20T10:00:00');

describe('draftFromVoice', () => {
  it('builds a task with a due date when the data model supports it', () => {
    const d = parseVoiceCommand('Remind me to call the school tomorrow at 5 pm', today);
    const { todo } = draftFromVoice(d, today, true);
    expect(todo).toMatchObject({ name: 'Call the school', isAppointment: false, status: 'yet to start', priority: 'medium', category: 'General', dueDate: '2026-12-21', dueTime: '17:00' });
  });

  it('upgrades a dated task to an appointment when due dates are not supported', () => {
    const d = parseVoiceCommand('Remind me to call the school tomorrow at 5 pm', today);
    const { todo } = draftFromVoice(d, today, false);
    expect(todo).toMatchObject({ isAppointment: true, appointmentDate: '2026-12-21', appointmentTime: '17:00', alert30MinsBefore: true });
    expect(todo?.dueDate).toBeUndefined();
  });

  it('keeps an undated task a task either way', () => {
    const d = parseVoiceCommand('Buy milk', today, { hint: 'task' });
    expect(draftFromVoice(d, today, false).todo).toMatchObject({ name: 'Buy milk', isAppointment: false });
  });

  it('never stores a due time without a due date', () => {
    const d = parseVoiceCommand('Call Dad quarter to six', today);
    const { todo } = draftFromVoice(d, today, true);
    expect(todo?.dueDate).toBeUndefined();
    expect(todo?.dueTime).toBeUndefined();
  });

  it('builds an appointment with location, priority and the remind alert', () => {
    const d = parseVoiceCommand('Urgent dentist appointment Friday at 10:30 in Brussels', today);
    const { todo } = draftFromVoice(d, today, true);
    expect(todo).toMatchObject({ isAppointment: true, priority: 'high', appointmentDate: '2026-12-25', appointmentTime: '10:30', appointmentLocation: 'Brussels', alert30MinsBefore: false });
  });

  it('defaults an appointment with only a time to today', () => {
    const d = parseVoiceCommand('Meeting at 3 pm', today);
    expect(draftFromVoice(d, today, true).todo).toMatchObject({ appointmentDate: '2026-12-20', appointmentTime: '15:00' });
  });

  it('leaves the appointment date empty when none was heard so the form asks for it', () => {
    const d = parseVoiceCommand('Buy milk', today, { hint: 'appointment' });
    expect(draftFromVoice(d, today, true).todo?.appointmentDate).toBeUndefined();
  });

  it('puts a region on a task location', () => {
    const d = parseVoiceCommand('Renew the passport in India', today, { regionNames: ['India'] });
    expect(draftFromVoice(d, today, true).todo?.location).toBe('India');
  });

  it('builds a note with the given category', () => {
    const d = parseVoiceCommand('Note that the wifi password is on the fridge', today);
    const { note, todo } = draftFromVoice(d, today, true, 'Reference');
    expect(todo).toBeUndefined();
    expect(note).toMatchObject({ title: 'The wifi password is on', content: 'The wifi password is on the fridge', category: 'Reference', isPinned: false, id: '' });
    expect(note?.createdAt).toBe(note?.updatedAt);
  });
});

describe('voice flow passes title validation', () => {
  const specs = (fixtures as { name: string; text: string; today: string; hint?: 'task' | 'appointment' | 'note'; locale?: string; regionNames?: string[] }[]).filter((f) => /^spec \d+ /.test(f.name));
  it('has the 10 spec examples', () => expect(specs).toHaveLength(10));
  specs.forEach((f) => {
    it(f.name, () => {
      const day = new Date(f.today);
      const d = parseVoiceCommand(f.text, day, { hint: f.hint, locale: f.locale, regionNames: f.regionNames });
      const { todo, note } = draftFromVoice(d, day, true);
      if (note) expect(validateNoteTitle(note.title).isValid).toBe(true);
      else expect((todo!.isAppointment ? validateAppointmentTitle : validateTaskName)(todo!.name).isValid).toBe(true);
    });
  });
  it('accepts a dictated title with digits and punctuation', () => {
    const d = parseVoiceCommand('Call school at 5', today, { hint: 'task' });
    expect(validateTaskName(draftFromVoice(d, today, true).todo!.name).isValid).toBe(true);
  });
});
