import data from '../content/divine-liturgy.json';
import { addDays, isoToday, weekday } from './calendar';
import { replacesOrdinary, trisagionFor, type Slot, type Trisagion } from './propers';

export type Mode = 'sunday' | 'weekday';
/** On Sundays, on weekdays, or on one weekday (1 = Monday). A list means any of them. */
type When = Mode | number;
type Limits = {
  when?: When | When[];
  /** Hidden on days when a feast's or season's own hymn takes this place. */
  unless?: Slot;
  /** Which of the three Trisagion hymns this line belongs to. */
  form?: Trisagion;
};
/** music names a part in liturgy-music.json and a line of it, as "part/line". */
export type Item = Limits & { text: string; music?: string } & (
  | { kind: 'people'; note?: string }
  | { kind: 'cue'; who: string }
  | { kind: 'rubric' | 'title' }
  /** text names the reading to look up in the calendar */
  | { kind: 'reading'; text: 'Epistle' | 'Gospel' }
  /** text names the place whose proper hymns go here */
  | { kind: 'proper'; text: Slot }
  /** Sung from the tone of the week; shown only with the music */
  | { kind: 'music' }
);
export type Section = { id: string; chip: string; title: string; items: Item[] };

export const liturgy = data as unknown as { title: string; subtitle: string; source: string; sections: Section[] };

/** A Liturgy on Saturday from 3 pm on is taken to be Sunday's. */
export function liturgyDate(now = new Date()): string {
  const today = isoToday(now);
  return weekday(today) === 6 && now.getHours() >= 15 ? addDays(today, 1) : today;
}
export const modeOf = (date: string): Mode => (weekday(date) === 0 ? 'sunday' : 'weekday');

/** The date whose parts to show, or null for "a weekday" chosen on a Sunday. */
export function dateFor(date: string, mode: Mode): string | null {
  if (modeOf(date) === mode) return date;
  return mode === 'sunday' ? addDays(date, 7 - weekday(date)) : null;
}

function isDay(when: When, mode: Mode, date: string | null): boolean {
  if (typeof when === 'string') return when === mode;
  return mode === 'weekday' && (date === null || weekday(date) === when);
}

/** Without a date, every weekday choice is shown. */
export function isShown({ when, unless, form }: Limits, mode: Mode, date: string | null): boolean {
  if (when !== undefined && ![when].flat().some((w) => isDay(w, mode, date))) return false;
  if (date === null) return true;
  return !(unless && replacesOrdinary(unless, date)) && (!form || form === trisagionFor(date));
}
