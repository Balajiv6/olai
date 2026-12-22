import { describe, it, expect } from 'vitest';
import fixtures from './voiceCommand.fixtures.json';
import { parseVoiceCommand, resolveHour, resolveMonthDay, type VoiceKind } from './voiceCommand';
import { lexiconFor, VOICE_LEXICON } from './voiceLexicon';
import dayjs from 'dayjs';

interface Fixture {
  name: string;
  text: string;
  today: string;
  hint?: VoiceKind;
  locale?: string;
  regionNames?: string[];
  expected: Record<string, unknown> & { titleMaxLength?: number };
}

describe('parseVoiceCommand fixtures (shared with the native iOS core)', () => {
  (fixtures as Fixture[]).forEach((f) => {
    it(f.name, () => {
      const out = parseVoiceCommand(f.text, new Date(f.today), { hint: f.hint, locale: f.locale, regionNames: f.regionNames });
      const { titleMaxLength, ...rest } = f.expected;
      expect(out).toMatchObject(rest);
      if (titleMaxLength) {
        expect(out.title.length).toBeGreaterThan(0);
        expect(out.title.length).toBeLessThanOrEqual(titleMaxLength);
      }
    });
  });
});

describe('parseVoiceCommand behaviour', () => {
  const today = new Date('2026-12-20T10:00:00');

  it('marks which fields came from the sentence', () => {
    const d = parseVoiceCommand('Dentist appointment Friday at 10:30 in Brussels', today);
    expect(d.matched.sort()).toEqual(['date', 'kind', 'location', 'time', 'title']);
    expect(parseVoiceCommand('Buy milk', today, { hint: 'task' }).matched).toEqual(['title']);
  });

  it('does not extract dates from notes and keeps the whole sentence', () => {
    const d = parseVoiceCommand('Remember that the meeting is on Friday at 5', today);
    expect(d.kind).toBe('note');
    expect(d.date).toBeUndefined();
    expect(d.body).toBe('The meeting is on Friday at 5');
  });

  it('prefers a note cue over an appointment cue, and an appointment cue over a task cue', () => {
    expect(parseVoiceCommand('Write down the doctor phone number', today).kind).toBe('note');
    expect(parseVoiceCommand('Remind me to see the dentist', today).kind).toBe('appointment');
  });

  it('a task cue beats the tab hint', () => {
    expect(parseVoiceCommand('Remind me to buy milk', today, { hint: 'note' }).kind).toBe('task');
  });

  it('uses the hint note for an unmarked sentence', () => {
    const d = parseVoiceCommand('Ideas for the garden', today, { hint: 'note' });
    expect(d).toMatchObject({ kind: 'note', title: 'Ideas for the garden', body: 'Ideas for the garden' });
  });

  it('caps a note title at six words and 40 characters', () => {
    const d = parseVoiceCommand('Make a note one two three four five six seven eight', today);
    expect(d.title).toBe('One two three four five six');
    const long = parseVoiceCommand('Note that ' + 'internationalization '.repeat(5), today);
    expect(long.title.length).toBeLessThanOrEqual(40);
  });

  it('falls back to the heard text when nothing is left for the title', () => {
    const d = parseVoiceCommand('tomorrow at 5 pm', today, { hint: 'task' });
    expect(d).toMatchObject({ title: 'Tomorrow at 5 pm', confidence: 'low', date: '2026-12-21', time: '17:00' });
    expect(d.matched).not.toContain('title');
  });

  it('never throws on odd input', () => {
    const odd = ['', '   ', '???', '\n\t', '@', 'at', 'in', 'by', 'at 99', 'in 99999 days', '29 february 99', 'x'.repeat(5000), '🙂 at 5 pm'];
    odd.forEach((t) => {
      expect(() => parseVoiceCommand(t, today)).not.toThrow();
      expect(() => parseVoiceCommand(t, today, { hint: 'appointment', regionNames: ['('] })).not.toThrow();
    });
    expect(() => parseVoiceCommand(undefined as unknown as string, today)).not.toThrow();
    expect(() => parseVoiceCommand('Call at 5', new Date('invalid'))).not.toThrow();
    expect(parseVoiceCommand('Call at 5', new Date('invalid')).title).toBe('Call at 5');
  });

  it('keeps the hint kind for an empty sentence', () => {
    expect(parseVoiceCommand('', today, { hint: 'appointment' })).toMatchObject({ kind: 'appointment', title: '', confidence: 'low' });
  });

  it('is deterministic and reads the clock only through the `today` argument', () => {
    const a = parseVoiceCommand('Gym tomorrow at 7', new Date('2027-03-01T08:00:00'));
    const b = parseVoiceCommand('Gym tomorrow at 7', new Date('2027-03-01T08:00:00'));
    expect(a).toEqual(b);
    expect(a.date).toBe('2027-03-02');
    expect(parseVoiceCommand('Gym tomorrow at 7', new Date('2028-02-28T08:00:00')).date).toBe('2028-02-29');
  });

  it('rejects an hour that cannot exist', () => {
    expect(parseVoiceCommand('Call at 25', today).time).toBeUndefined();
    expect(parseVoiceCommand('Call at 13:75', today).time).toBeUndefined();
  });

  it('reads 12 am and 12 pm correctly', () => {
    expect(parseVoiceCommand('Alarm at 12 am', today).time).toBe('00:00');
    expect(parseVoiceCommand('Lunch at 12 pm', today).time).toBe('12:00');
    expect(parseVoiceCommand('Party at midnight', today).time).toBe('00:00');
  });

  it('does not take the street number after "at" as a time when a place follows', () => {
    const d = parseVoiceCommand('Dentist appointment at 9 Main Street', today);
    expect(d.time).toBeUndefined();
  });

  it('leaves task location empty unless it is a configured region', () => {
    expect(parseVoiceCommand('Renew the passport in Brussels', today, { regionNames: ['India'] }).location).toBeUndefined();
  });
});

describe('resolveHour', () => {
  it('maps the spoken hour without meridiem', () => {
    expect([0, 1, 6, 7, 11, 12, 13, 23, 24].map((h) => resolveHour(h))).toEqual([0, 13, 18, 7, 11, 12, 13, 23, null]);
  });
  it('maps am and pm', () => {
    expect([resolveHour(12, 'am'), resolveHour(1, 'am'), resolveHour(12, 'pm'), resolveHour(5, 'pm'), resolveHour(0, 'pm'), resolveHour(13, 'am')]).toEqual([0, 1, 12, 17, null, null]);
  });
});

describe('resolveMonthDay', () => {
  const now = dayjs('2026-12-20');
  it('uses this year when the day is still ahead and next year when it has passed', () => {
    expect(resolveMonthDay(now, 11, 25)).toBe('2026-12-25');
    expect(resolveMonthDay(now, 11, 20)).toBe('2026-12-20');
    expect(resolveMonthDay(now, 0, 5)).toBe('2027-01-05');
  });
  it('rejects impossible days', () => {
    expect(resolveMonthDay(now, 1, 30)).toBeNull();
    expect(resolveMonthDay(now, 0, 0)).toBeNull();
  });
});

describe('voice lexicon', () => {
  it('only English is complete; the rest are honestly partial', () => {
    expect(VOICE_LEXICON.en.partial).toBe(false);
    (['fr', 'nl', 'hi'] as const).forEach((l) => expect(VOICE_LEXICON[l].partial).toBe(true));
  });
  it('resolves region variants and unknown languages', () => {
    expect(lexiconFor('en-GB').partial).toBe(false);
    expect(lexiconFor('nl-BE').partial).toBe(true);
    expect(lexiconFor('xx').partial).toBe(true);
    expect(lexiconFor(undefined).partial).toBe(false);
  });
});

describe('forceKind (the confirm step kind switch)', () => {
  const today = new Date('2026-12-20T10:00:00');
  it('overrides every cue and keeps the data that was heard', () => {
    const asNote = parseVoiceCommand('Remind me to call the school tomorrow at 5 pm', today, { forceKind: 'note' });
    expect(asNote).toMatchObject({ kind: 'note', body: 'Call the school tomorrow at 5 pm' });
    const asAppt = parseVoiceCommand('Remind me to call the school tomorrow at 5 pm', today, { forceKind: 'appointment' });
    expect(asAppt).toMatchObject({ kind: 'appointment', title: 'Call the school', date: '2026-12-21', time: '17:00' });
    const asTask = parseVoiceCommand('Dentist appointment Friday at 10:30', today, { forceKind: 'task' });
    expect(asTask).toMatchObject({ kind: 'task', date: '2026-12-25', time: '10:30' });
  });
  it('also applies to locales without a lexicon', () => {
    expect(parseVoiceCommand('Bel de school', today, { forceKind: 'note', locale: 'nl' }).kind).toBe('note');
  });
});
