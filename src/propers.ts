import data from '../content/propers.json';
import { addDays, calendar, dates, weekday } from './calendar';

export type Slot = 'antiphon' | 'entrance' | 'troparion' | 'kondakion' | 'hirmos' | 'kinonikon' | 'thanksgiving';
export type Trisagion = 'ordinary' | 'baptized' | 'cross';
type Hymn = { tone?: number; text: string; verse?: string };
type Hymns = { name: string } & Partial<Record<'entrance' | 'troparion' | 'kondakion' | 'hirmos' | 'hirmos2' | 'kinonikon', Hymn>>;

/** One line of the timetable. Days are "MM-DD", or a number of days from Pascha. */
type Line = {
  slot: Slot | 'trisagion';
  from: string | number;
  /** Left out for a single day. May name a leave-taking found in the calendar. */
  to?: string | number;
  days?: 'sunday' | 'weekday';
  /** Only while the date is earlier than this "MM-DD". */
  before?: string;
  /** Sung without the Resurrectional Troparion, even on a Sunday. */
  only?: boolean;
  hymn?: string;
  /** Given instead of hymn when the app does not have the words. */
  name?: string;
  form?: Trisagion;
};
/** score names the hymn's music, if there is any. */
export type Sung = { label: string; text?: string; verse?: string; score?: string };

export const propers = data as unknown as {
  source: string;
  resurrection: string[];
  hymns: Record<string, Hymns>;
  schedule: Line[];
};

const LABELS: Record<Slot, string> = {
  antiphon: 'Troparion', entrance: 'Entrance Hymn', troparion: 'Troparion', kondakion: 'Final Kontakion',
  hirmos: 'Hirmos', kinonikon: 'Communion Hymn', thanksgiving: 'Troparion',
};

const findIn = (year: string, test: (d: string) => boolean) => dates.find((d) => d.startsWith(year) && test(d));
const paschaOf = (year: string) => findIn(year, (d) => calendar[d]!.title.startsWith('Pascha'));

function onDate(day: string | number, year: string): string | undefined {
  if (typeof day === 'number') {
    const pascha = paschaOf(year);
    return pascha && addDays(pascha, day);
  }
  if (/^\d/.test(day)) return `${year}-${day}`;
  return findIn(year, (d) => [calendar[d]!.title, ...calendar[d]!.also].includes(day));
}

function matches(line: Line, date: string): boolean {
  const year = date.slice(0, 4);
  const from = onDate(line.from, year);
  if (!from || date < from || date > (onDate(line.to ?? line.from, year) ?? from)) return false;
  if (line.before && date >= `${year}-${line.before}`) return false;
  return !line.days || line.days === (weekday(date) === 0 ? 'sunday' : 'weekday');
}

const linesFor = (slot: Line['slot'], date: string) => propers.schedule.filter((l) => l.slot === slot && matches(l, date));

/** On a Sunday inside a fixed feast's octave, the Sunday hymn is shown and the feast's follows it. */
const besideSunday = (line: Line, date: string) =>
  weekday(date) === 0 && typeof line.from === 'string' && !date.endsWith(line.from);

function resurrectional(date: string): Sung | null {
  const tone = weekday(date) === 0 && calendar[date]?.tone;
  return tone ? { label: `Resurrectional Troparion (Tone ${tone})`, text: propers.resurrection[tone - 1]!, score: `tone-${tone}/troparion` } : null;
}

function sung(line: Line, slot: Slot, date: string): Sung[] {
  const hymns = line.hymn ? propers.hymns[line.hymn]! : undefined;
  const base = `${LABELS[slot]} of ${hymns?.name ?? line.name}`;
  if (!hymns) return [{ label: base }];
  const place = slot === 'antiphon' || slot === 'thanksgiving' ? 'troparion' : slot;
  const hymn = hymns[place]!;
  const octave = (slot === 'entrance' || slot === 'kinonikon') && besideSunday(line, date);
  const label = (h: Hymn) => `${octave ? 'Or, in the octave: ' : ''}${base}${h.tone ? ` (Tone ${h.tone})` : ''}`;
  const all: Sung[] = [{ ...hymn, label: label(hymn), score: `${line.hymn}/${place}` }];
  if (slot === 'hirmos' && hymns.hirmos2) all.push({ ...hymns.hirmos2, label: `Or: ${label(hymns.hirmos2)}`, score: `${line.hymn}/hirmos2` });
  return all;
}

/** The feast's or season's hymns for one place in the Liturgy; empty when only the ordinary one is sung. */
export function propersFor(slot: Slot, date: string): Sung[] {
  const lines = linesFor(slot, date);
  const resurrection = resurrectional(date);
  if (slot === 'antiphon' && !lines.length) return resurrection ? [resurrection] : [];
  if (slot !== 'troparion') return lines.slice(0, 1).flatMap((l) => sung(l, slot, date));

  // Every Troparion that applies is sung: Pascha's, the Resurrection's, then the feast's or saint's.
  const feastItself = linesFor('antiphon', date).some((l) => typeof l.from === 'string');
  const alone = feastItself || lines.some((l) => l.only);
  const pascha = lines.filter((l) => l.hymn === 'pascha');
  return [
    ...pascha.flatMap((l) => sung(l, slot, date)),
    ...(resurrection && !alone ? [resurrection] : []),
    ...lines.filter((l) => !pascha.includes(l)).flatMap((l) => sung(l, slot, date)),
  ];
}

/** Whether the proper hymn takes the ordinary one's place, rather than being shown beside it. */
export function replacesOrdinary(slot: Slot, date: string): boolean {
  if (slot === 'antiphon') return propersFor(slot, date).length > 0;
  const line = linesFor(slot, date)[0];
  return !!line && !((slot === 'entrance' || slot === 'kinonikon') && besideSunday(line, date));
}

/** The tone of the week, on Sundays that take their Prokimenon and Alleluia from it. */
export function ordinaryTone(date: string): number | undefined {
  if (weekday(date) !== 0 || replacesOrdinary('entrance', date)) return undefined;
  const pascha = paschaOf(date.slice(0, 4));
  // From the first Sunday of Lent to Pentecost, each Sunday has its own.
  if (pascha && date >= addDays(pascha, -42) && date <= addDays(pascha, 49)) return undefined;
  return calendar[date]?.tone ?? undefined;
}

export const trisagionFor = (date: string): Trisagion => linesFor('trisagion', date)[0]?.form ?? 'ordinary';
