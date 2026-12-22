import { describe, it, expect } from 'vitest';
import { dayParts, longDay, monthTitle, weekdayNames, timeLabel } from './calendarFormat';

describe('calendarFormat', () => {
  it('splits a day key into day number and short month', () => {
    expect(dayParts('2026-12-24', 'en')).toEqual({ day: '24', month: 'Dec' });
    expect(dayParts('2026-12-02', 'nl').day).toBe('2');
  });
  it('formats long day, month title and weekday names in the locale', () => {
    expect(longDay('2026-12-21', 'en-GB')).toMatch(/Mon,? 21 Dec/);
    expect(monthTitle(2026, 12, 'en')).toBe('December 2026');
    expect(weekdayNames(['2026-12-21', '2026-12-22'], 'en')).toEqual(['Mon', 'Tue']);
  });
  it('formats times and ignores bad ones', () => {
    expect(timeLabel('14:30', 'en-GB')).toBe('14:30');
    expect(timeLabel('2:05', 'en-GB')).toBe('02:05');
    expect(timeLabel('', 'en')).toBe('');
    expect(timeLabel(undefined, 'en')).toBe('');
    expect(timeLabel('xx', 'en')).toBe('');
  });
});
