import dayjs, { type Dayjs } from 'dayjs';
import { lexiconFor, type Lexicon } from './voiceLexicon';

/**
 * Deterministic voice/typed sentence parser (design spec 18.9). Pure: it reads no clock (`today` is "now", including the
 * time of day) and never throws. English is complete; other languages use the digit-only rules until their lexicon ships.
 */
export type VoiceKind = 'task' | 'appointment' | 'note';
export type VoiceMatched = 'kind' | 'title' | 'date' | 'time' | 'priority' | 'location';

export interface VoiceDraft {
  kind: VoiceKind;
  title: string;
  /** Full cleaned text, notes only. */
  body?: string;
  /** YYYY-MM-DD */
  date?: string;
  /** HH:mm */
  time?: string;
  priority?: 'high' | 'medium' | 'low';
  /** Appointments: free text. Tasks: only when it equals a configured region name. */
  location?: string;
  /** The sentence started with a "remind me" cue. */
  remind?: boolean;
  /** Low = the title was a fallback, the time was only a part of the day, or the kind came from the tab hint alone. */
  confidence: 'high' | 'low';
  /** Fields the UI marks as "filled from voice". */
  matched: VoiceMatched[];
}

export interface VoiceOptions {
  locale?: string;
  /** The active tab: used only when no cue in the sentence decides the kind. */
  hint?: VoiceKind;
  regionNames?: string[];
  /** The user switched the kind in the confirm step: wins over every cue. */
  forceKind?: VoiceKind;
}

const MAX_TITLE = 100;
const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const NUM = `\\d{1,3}|${Object.keys(NUM_WORDS).join('|')}`;
const DAY_PARTS: Record<'morning' | 'afternoon' | 'evening', string> = { morning: '09:00', afternoon: '15:00', evening: '19:00' };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alt = (list: string[]) => [...list].sort((a, b) => b.length - a.length).map(esc).join('|');
const num = (s: string): number => (/^\d+$/.test(s) ? parseInt(s, 10) : NUM_WORDS[s.toLowerCase()] ?? NaN);
const pad = (n: number) => String(n).padStart(2, '0');
const hm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const isoDay = (d: Dayjs) => d.format('YYYY-MM-DD');
const isoMonday = (d: Dayjs) => d.startOf('day').subtract((d.day() + 6) % 7, 'day');

const empty = (hint?: VoiceKind): VoiceDraft => ({ kind: hint ?? 'task', title: '', confidence: 'low', matched: [] });

/** Hour of day for a spoken hour. With am/pm: 12 am = 0, 12 pm = 12. Without: 1-6 = PM, 7-11 = AM, 12 = noon, 13-23 = 24h. */
export function resolveHour(h: number, meridiem?: 'am' | 'pm'): number | null {
  if (!Number.isInteger(h)) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    if (meridiem === 'am') return h === 12 ? 0 : h;
    return h === 12 ? 12 : h + 12;
  }
  if (h === 0) return 0;
  if (h >= 13 && h <= 23) return h;
  if (h === 12) return 12;
  if (h >= 1 && h <= 6) return h + 12;
  if (h >= 7 && h <= 11) return h;
  return null;
}

/** Month/day to an ISO date in the current year, or the next year (up to 8 ahead for 29 Feb) when it is already past. */
export function resolveMonthDay(now: Dayjs, month0: number, day: number): string | null {
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  for (let k = 0; k <= 8; k += 1) {
    const d = dayjs(new Date(now.year() + k, month0, day));
    if (d.month() === month0 && d.date() === day && !d.isBefore(now, 'day')) return isoDay(d);
  }
  return null;
}

function stripPunct(s: string): string {
  return s.replace(/^[\s,.;:!?-]+/, '').replace(/[\s,.;:!?-]+$/, '');
}

function cleanTitle(s: string, lex: Lexicon): string {
  let t = stripPunct(s.replace(/\s+/g, ' '));
  if (lex.prefixes.length) t = t.replace(new RegExp(`^(?:${alt(lex.prefixes)})(?![\\w'])[\\s,]*`, 'i'), '');
  t = t.replace(/^to\s+/i, '');
  t = stripPunct(t);
  while (/\s(?:on|at|in|by|for|and)$/i.test(t)) t = stripPunct(t.replace(/\s+(?:on|at|in|by|for|and)$/i, ''));
  return cap(t).slice(0, MAX_TITLE).trim();
}

function noteTitle(body: string): string {
  const words = body.split(' ').slice(0, 6);
  while (words.length > 1 && /^(?:the|a|an)$/i.test(words[words.length - 1])) words.pop();
  return words.join(' ').slice(0, 40).trim();
}

const fallbackTitle = (text: string) => cap(text.slice(0, 40).trim());

function normalise(text: string, lex: Lexicon): string {
  let s = String(text ?? '').replace(/[\u2019\u2018]/g, "'").replace(/\s+/g, ' ').trim();
  s = s.replace(/\b([ap])\.\s?m\.?/gi, '$1m');
  if (lex.fillers.length) s = s.replace(new RegExp(`\\b(?:${alt(lex.fillers)})\\b[,.]?`, 'gi'), ' ');
  s = s.replace(/\s+/g, ' ').trim().replace(/@(\S)/g, '@ $1');
  return s;
}

/** Non-English locales until their lexicon ships: only ISO dates and 24h HH:mm are understood. */
function parsePartial(text: string, opts: VoiceOptions): VoiceDraft {
  let work = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!work) return empty(opts.hint);
  const draft = empty(opts.hint);
  draft.matched = [];
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(work);
  if (iso) {
    const d = dayjs(new Date(+iso[1], +iso[2] - 1, +iso[3]));
    if (d.isValid() && d.month() === +iso[2] - 1 && d.date() === +iso[3]) {
      draft.date = isoDay(d);
      draft.matched.push('date');
      work = work.replace(iso[0], ' ');
    }
  }
  const clock = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(work);
  if (clock) {
    draft.time = hm(+clock[1], +clock[2]);
    draft.matched.push('time');
    work = work.replace(clock[0], ' ');
  }
  const rest = stripPunct(work.replace(/\s+/g, ' '));
  if (draft.kind === 'note') {
    const body = cap(stripPunct(String(text).replace(/\s+/g, ' ')));
    return { ...draft, title: noteTitle(body), body, confidence: 'low', matched: ['title'] };
  }
  draft.title = cap(rest).slice(0, MAX_TITLE) || fallbackTitle(String(text));
  draft.matched.push('title');
  draft.confidence = 'low';
  return draft;
}

function parseEnglish(original: string, now: Dayjs, opts: VoiceOptions, lex: Lexicon): VoiceDraft {
  let work = normalise(original, lex);
  if (!work) return empty(opts.hint);
  const lc = work.toLowerCase();
  const has = (list: string[]) => list.length > 0 && new RegExp(`(?:^|[^\\w])(?:${alt(list)})(?![\\w])`, 'i').test(lc);
  const startsWith = (list: string[]) => list.length > 0 && new RegExp(`^(?:${alt(list)})(?![\\w])`, 'i').test(lc);

  const noteCue = has(lex.noteCues);
  const apptCue = has(lex.apptCues) || startsWith(lex.apptStarts);
  const taskCue = has(lex.taskCues);
  let kind: VoiceKind;
  let kindFromCue = true;
  if (opts.forceKind) kind = opts.forceKind;
  else if (noteCue) kind = 'note';
  else if (apptCue) kind = 'appointment';
  else if (taskCue) kind = 'task';
  else { kind = opts.hint ?? 'task'; kindFromCue = false; }
  const matched: VoiceMatched[] = [];
  if (kindFromCue) matched.push('kind');
  const remind = has(lex.remindCues);

  if (kind === 'note') {
    const prefixRe = lex.prefixes.length ? new RegExp(`^(?:${alt(lex.prefixes)})(?![\\w'])[\\s,]*`, 'i') : null;
    const clean = cap(stripPunct((prefixRe ? work.replace(prefixRe, '') : work).replace(/^to\s+/i, '')));
    if (!clean) return empty('note');
    return { kind: 'note', title: noteTitle(clean), body: clean, confidence: 'high', matched: [...matched, 'title'], ...(remind ? { remind } : {}) };
  }

  const find = (re: RegExp) => re.exec(work);
  const cut = (m: RegExpExecArray) => { work = (work.slice(0, m.index) + ' ' + work.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(); };

  let date: string | undefined;
  let time: string | undefined;
  let vagueTime = false;

  // 1. "in N hours|minutes": relative to now, rounded up to 5 minutes. Sets date and time.
  const rel = find(/\bin\s+half\s+an\s+hour\b/i) ?? find(/\bin\s+an\s+hour\b/i) ?? find(new RegExp(`\\bin\\s+(${NUM})\\s+(hours?|hrs?|minutes?|mins?)\\b`, 'i'));
  if (rel) {
    const minutes = /half/i.test(rel[0]) ? 30 : /an\s+hour/i.test(rel[0]) ? 60 : num(rel[1]) * (/^h/i.test(rel[2]) ? 60 : 1);
    if (Number.isFinite(minutes)) {
      let t = now.second(0).millisecond(0).add(minutes, 'minute');
      if (t.minute() % 5 !== 0) t = t.add(5 - (t.minute() % 5), 'minute');
      date = isoDay(t);
      time = hm(t.hour(), t.minute());
      cut(rel);
    }
  }

  // 2. Date.
  const P = lex.datePrefixes.length ? `(?:\\b(?:${alt(lex.datePrefixes)})\\s+)?` : '';
  const today0 = now.startOf('day');
  const dateRules: Array<[RegExp, (m: RegExpExecArray) => string | null]> = [
    [new RegExp(`${P}\\b(\\d{4})-(\\d{2})-(\\d{2})\\b`, 'i'), (m) => {
      const d = dayjs(new Date(+m[1], +m[2] - 1, +m[3]));
      return d.isValid() && d.month() === +m[2] - 1 && d.date() === +m[3] ? isoDay(d) : null;
    }],
    [new RegExp(`\\bin\\s+(${NUM}|an?)\\s+(days?|weeks?|months?)\\b`, 'i'), (m) => {
      const n = /^an?$/i.test(m[1]) ? 1 : num(m[1]);
      if (!Number.isFinite(n)) return null;
      const unit = /^w/i.test(m[2]) ? 'week' : /^m/i.test(m[2]) ? 'month' : 'day';
      return isoDay(today0.add(n, unit));
    }],
    [new RegExp(`${P}\\b(?:${alt(lex.dayAfterTomorrow)})\\b`, 'i'), () => isoDay(today0.add(2, 'day'))],
    [new RegExp(`${P}\\b(?:${alt(lex.tomorrow)})\\b`, 'i'), () => isoDay(today0.add(1, 'day'))],
    [new RegExp(`${P}\\b(?:${alt(lex.tonight)}|${alt(lex.today)})\\b`, 'i'), () => isoDay(today0)],
    [new RegExp(`${P}\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+(${alt(lex.months.flat())})\\b`, 'i'), (m) => {
      const month0 = lex.months.findIndex((names) => names.includes(m[2].toLowerCase()));
      return resolveMonthDay(now, month0, +m[1]);
    }],
    [new RegExp(`${P}\\b(${alt(lex.months.flat())})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'), (m) => {
      const month0 = lex.months.findIndex((names) => names.includes(m[1].toLowerCase()));
      return resolveMonthDay(now, month0, +m[2]);
    }],
    [new RegExp(`${P}\\b${esc(lex.next)}\\s+(${alt(lex.weekdays)})\\b`, 'i'), (m) => {
      const idx = lex.weekdays.indexOf(m[1].toLowerCase());
      return isoDay(isoMonday(now).add(7 + idx, 'day'));
    }],
    [new RegExp(`${P}\\b(?:${esc(lex.this)}\\s+)?(${alt(lex.weekdays)})\\b`, 'i'), (m) => {
      const idx = lex.weekdays.indexOf(m[1].toLowerCase());
      const diff = (idx - ((now.day() + 6) % 7) + 7) % 7 || 7;
      return isoDay(today0.add(diff, 'day'));
    }],
    [new RegExp(`${P}\\b${esc(lex.next)}\\s+${esc(lex.week)}\\b`, 'i'), () => isoDay(isoMonday(now).add(7, 'day'))],
    [new RegExp(`${P}\\b${esc(lex.this)}\\s+${esc(lex.weekend)}\\b`, 'i'), () => {
      const iso = (now.day() + 6) % 7; // Monday = 0; Saturday = 5, Sunday = 6 (the weekend is already running)
      return isoDay(today0.add(iso >= 5 ? 0 : 5 - iso, 'day'));
    }],
    [new RegExp(`${P}\\bend of (?:the |this )?month\\b`, 'i'), () => isoDay(today0.endOf('month'))],
  ];
  if (!date) {
    for (const [re, build] of dateRules) {
      const m = find(re);
      if (!m) continue;
      const d = build(m);
      if (!d) continue;
      date = d;
      cut(m);
      break;
    }
  }

  // 3. Clock time.
  if (!time) {
    const timeRules: Array<[RegExp, (m: RegExpExecArray) => string | null]> = [
      [new RegExp(`(?:\\bat\\s+)?\\b(half|quarter)\\s+(past|to)\\s+(${NUM})\\b`, 'i'), (m) => {
        const h = resolveHour(num(m[3]));
        if (h === null) return null;
        const w = m[1].toLowerCase();
        const mins = w === 'half' ? 30 : m[2].toLowerCase() === 'past' ? 15 : -15;
        if (w === 'half' && m[2].toLowerCase() === 'to') return null;
        const total = (h * 60 + mins + 1440) % 1440;
        return hm(Math.floor(total / 60), total % 60);
      }],
      [/(?:\bat\s+)?\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i, (m) => {
        const mer = m[3]?.toLowerCase() as 'am' | 'pm' | undefined;
        const h = resolveHour(+m[1], mer);
        return h === null || +m[2] > 59 ? null : hm(h, +m[2]);
      }],
      [new RegExp(`(?:\\bat\\s+)?\\b(${NUM})\\s*(am|pm)\\b`, 'i'), (m) => {
        const h = resolveHour(num(m[1]), m[2].toLowerCase() as 'am' | 'pm');
        return h === null ? null : hm(h, 0);
      }],
      [new RegExp(`(?:\\bat\\s+)?\\b(${NUM})\\s*o'?clock\\b`, 'i'), (m) => {
        const h = resolveHour(num(m[1]));
        return h === null ? null : hm(h, 0);
      }],
      [/(?:\bat\s+)?\b(noon|midday|midnight)\b/i, (m) => (/midnight/i.test(m[1]) ? '00:00' : '12:00')],
      [new RegExp(`\\bat\\s+(${NUM})\\b(?=\\s*$|\\s*[,.;!?]|\\s+(?:on|in|at|and|with|for|by|to|tomorrow|today|tonight|next|this)\\b)`, 'i'), (m) => {
        const h = resolveHour(num(m[1]));
        return h === null ? null : hm(h, 0);
      }],
    ];
    for (const [re, build] of timeRules) {
      const m = find(re);
      if (!m) continue;
      const t = build(m);
      if (!t) continue;
      time = t;
      cut(m);
      break;
    }
  }

  // 4. Part of the day (always removed from the title; only gives a time when nothing else did).
  const part = find(new RegExp(`(?:\\b(?:in the|this)\\s+)?\\b(${alt([...lex.morning, ...lex.afternoon, ...lex.evening])})\\b`, 'i'));
  if (part) {
    if (!time) {
      const w = part[1].toLowerCase();
      time = lex.morning.includes(w) ? DAY_PARTS.morning : lex.afternoon.includes(w) ? DAY_PARTS.afternoon : DAY_PARTS.evening;
      vagueTime = true;
    }
    cut(part);
  }

  // 5. Priority.
  let priority: VoiceDraft['priority'];
  const prio = (list: string[], value: 'high' | 'medium' | 'low') => {
    if (!list.length) return;
    const re = new RegExp(`\\b(?:${alt(list)})\\b[,.]?`, 'gi');
    if (re.test(work)) {
      if (!priority) priority = value;
      work = work.replace(re, ' ').replace(/\s+/g, ' ').trim();
    }
  };
  prio(lex.priorityLow, 'low');
  prio(lex.priorityMedium, 'medium');
  prio(lex.priorityHigh, 'high');

  // 6. Location.
  let location: string | undefined;
  if (kind === 'appointment') {
    const tokens = work.split(' ').filter(Boolean);
    const markers = [...lex.in, ...lex.at].map((x) => x.toLowerCase());
    for (let i = tokens.length - 1; i >= 0 && !location; i -= 1) {
      if (!markers.includes(tokens[i].toLowerCase())) continue;
      let j = i + 1;
      if (tokens[j]?.toLowerCase() === 'the') j += 1;
      const words: string[] = [];
      while (j < tokens.length && words.length < 5 && !lex.locationStops.includes(tokens[j].toLowerCase())) {
        const raw = tokens[j];
        words.push(raw.replace(/[,.;!?]+$/, ''));
        j += 1;
        if (/[,.;!?]$/.test(raw)) break;
      }
      const phrase = words.join(' ').trim();
      if (!phrase || /^\d+$/.test(words[0])) continue;
      location = cap(phrase);
      tokens.splice(i, j - i);
      work = tokens.join(' ');
    }
  } else if (opts.regionNames?.length) {
    const hit = opts.regionNames.find((r) => r && new RegExp(`(?:^|[^\\w])${esc(r)}(?![\\w])`, 'i').test(work));
    if (hit) location = hit;
  }

  // 7. Title.
  let title = cleanTitle(work, lex);
  let confidence: VoiceDraft['confidence'] = 'high';
  if (!title) {
    title = fallbackTitle(original);
    confidence = 'low';
  } else matched.push('title');
  if (vagueTime) confidence = 'low';
  if (!kindFromCue && kind === 'appointment' && !date && !time) confidence = 'low';
  if (date) matched.push('date');
  if (time) matched.push('time');
  if (priority) matched.push('priority');
  if (location) matched.push('location');

  const out: VoiceDraft = { kind, title, confidence, matched };
  if (date) out.date = date;
  if (time) out.time = time;
  if (priority) out.priority = priority;
  if (location) out.location = location;
  if (remind) out.remind = true;
  return out;
}

/** Parse a heard or typed sentence into a task, appointment or note draft. Never throws. */
export function parseVoiceCommand(text: string, today: Date, opts: VoiceOptions = {}): VoiceDraft {
  try {
    const raw = String(text ?? '');
    if (!raw.trim()) return empty(opts.hint);
    const now = dayjs(today);
    if (!now.isValid()) return { ...empty(opts.hint), title: fallbackTitle(raw) };
    const lex = lexiconFor(opts.locale);
    const o = opts.forceKind ? { ...opts, hint: opts.forceKind } : opts;
    return lex.partial ? parsePartial(raw, o) : parseEnglish(raw, now, o, lex);
  } catch {
    const raw = String(text ?? '').trim();
    return { ...empty(opts.hint), title: fallbackTitle(raw) };
  }
}
