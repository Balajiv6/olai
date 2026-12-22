/**
 * Word tables for the voice command parser (design spec 18.9). The parser is data driven: a language is "done" when its
 * entry is complete and `partial` is false. English is complete. French, Dutch and Hindi are NOT filled yet: they are
 * flagged `partial: true`, and the parser then only understands digits (ISO dates, HH:mm) and takes the kind from the
 * active tab. Nothing in the app may claim non-English parsing until these tables ship.
 */
export type VoiceLocale = 'en' | 'fr' | 'nl' | 'hi';

export interface Lexicon {
  /** True when the table is incomplete: the parser falls back to digit-only rules. */
  partial: boolean;
  fillers: string[];
  noteCues: string[];
  apptCues: string[];
  /** Sentence starts (first word) that mean "appointment". */
  apptStarts: string[];
  taskCues: string[];
  remindCues: string[];
  /** Command prefixes removed from the start of the title, longest first. */
  prefixes: string[];
  today: string[];
  tonight: string[];
  tomorrow: string[];
  dayAfterTomorrow: string[];
  next: string;
  this: string;
  week: string;
  weekend: string;
  endOfMonth: string;
  /** Monday first. */
  weekdays: string[];
  /** January first; full names then short names are both accepted. */
  months: string[][];
  /** Words that consume themselves in front of a date ("by Monday"). */
  datePrefixes: string[];
  at: string[];
  in: string[];
  priorityHigh: string[];
  priorityLow: string[];
  priorityMedium: string[];
  /** Words that end a location phrase. */
  locationStops: string[];
  morning: string[];
  afternoon: string[];
  evening: string[];
}

export const EN_LEXICON: Lexicon = {
  partial: false,
  fillers: ['please', 'thanks', 'thank you', 'um', 'umm', 'uh', 'uhh', 'er'],
  noteCues: ['note that', 'note to self', 'write down', 'jot down', 'remember that', 'make a note', 'create a note'],
  apptCues: ['appointment', 'meeting', 'consultation', 'check-up', 'checkup', 'check up', 'interview', 'doctor', 'dentist'],
  apptStarts: ['book', 'schedule'],
  taskCues: ['remind me', 'i need to', 'i have to', "don't forget", 'dont forget', 'add a task', 'to-do', 'todo'],
  remindCues: ['remind me'],
  prefixes: [
    'remind me to', 'remind me', 'add a task to', 'add a task', 'create a note', 'make a note', 'note to self', 'note that',
    'write down', 'jot down', 'remember that', 'book an', 'book a', 'book', 'schedule an', 'schedule a', 'schedule',
    'i need to', 'i have to', "don't forget to", 'dont forget to', "don't forget", 'dont forget',
  ],
  today: ['today'],
  tonight: ['tonight'],
  tomorrow: ['tomorrow'],
  dayAfterTomorrow: ['day after tomorrow'],
  next: 'next',
  this: 'this',
  week: 'week',
  weekend: 'weekend',
  endOfMonth: 'end of the month',
  weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
  months: [
    ['january', 'jan'], ['february', 'feb'], ['march', 'mar'], ['april', 'apr'], ['may'], ['june', 'jun'],
    ['july', 'jul'], ['august', 'aug'], ['september', 'sept', 'sep'], ['october', 'oct'], ['november', 'nov'], ['december', 'dec'],
  ],
  datePrefixes: ['by', 'on', 'before'],
  at: ['at', '@'],
  in: ['in'],
  priorityHigh: ['urgent', 'urgently', 'asap', 'important', 'high priority', 'critical'],
  priorityLow: ['low priority', 'no rush', 'whenever', 'someday'],
  priorityMedium: ['medium priority', 'normal priority'],
  locationStops: ['on', 'by', 'with', 'for', 'tomorrow', 'today', 'next', 'and'],
  morning: ['morning'],
  afternoon: ['afternoon'],
  evening: ['evening'],
};

const EMPTY: Lexicon = {
  partial: true, fillers: [], noteCues: [], apptCues: [], apptStarts: [], taskCues: [], remindCues: [], prefixes: [],
  today: [], tonight: [], tomorrow: [], dayAfterTomorrow: [], next: '', this: '', week: '', weekend: '', endOfMonth: '',
  weekdays: [], months: [], datePrefixes: [], at: [], in: [], priorityHigh: [], priorityLow: [], priorityMedium: [],
  locationStops: [], morning: [], afternoon: [], evening: [],
};

export const VOICE_LEXICON: Record<VoiceLocale, Lexicon> = {
  en: EN_LEXICON,
  fr: { ...EMPTY },
  nl: { ...EMPTY },
  hi: { ...EMPTY },
};

/** Lexicon for a locale string such as `en`, `en-GB` or `nl-BE`; unknown languages are treated as partial. */
export function lexiconFor(locale: string | undefined): Lexicon {
  const lang = (locale || 'en').slice(0, 2).toLowerCase() as VoiceLocale;
  return VOICE_LEXICON[lang] ?? EMPTY;
}
