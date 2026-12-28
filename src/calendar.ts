import base from '../content/calendar.json';
import corrections from '../content/corrections.json';
import type { Calendar, Corrections, Day, FastLevel } from './types';

export function applyCorrections(calendar: Calendar, fixes: Corrections): Calendar {
  const out = { ...calendar };
  for (const [date, { set }] of Object.entries(fixes)) {
    const day = out[date];
    if (!day) throw new Error(`Correction for ${date}, which is not in the calendar`);
    out[date] = { ...day, ...set, readings: { ...day.readings, ...set.readings } };
  }
  return out;
}

export const calendar = applyCorrections(base as unknown as Calendar, corrections as unknown as Corrections);
export const dates = Object.keys(calendar).sort();
export const firstDate = dates[0]!;
export const lastDate = dates[dates.length - 1]!;

const pad = (n: number) => String(n).padStart(2, '0');
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Today on the phone's own clock. */
export const isoToday = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const weekday = (iso: string) => utc(iso).getUTCDay();
export function addDays(iso: string, n: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const daysInMonth = (month: string) => utc(`${addMonths(month, 1)}-01`).getTime() / 864e5 - utc(`${month}-01`).getTime() / 864e5;
export const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(utc(iso));

/** The tone set on Sunday holds through Saturday. */
export const toneOfWeek = (iso: string): number | null => calendar[addDays(iso, -weekday(iso))]?.tone ?? null;

export const isFeast = (day: Day) => day.feast || day.holyDay;

/** Wording from the melkitetypikon.org legend. */
export const FASTS: Record<FastLevel, { name: string; detail: string }> = {
  free: { name: 'No fast', detail: 'A fast-free day.' },
  fish: { name: 'Fish, wine and oil', detail: 'Fish, wine and oil permitted.' },
  'wine-oil': { name: 'Wine and oil', detail: 'Wine and oil permitted; no fish.' },
  strict: { name: 'Strict fast', detail: 'No fish, wine or oil.' },
  total: { name: 'Total fast', detail: 'No food.' },
};

export const comingUp = (after: string, count: number) =>
  dates.filter((d) => d > after && isFeast(calendar[d]!)).slice(0, count);

export const displayRef = (ref: string) => ref.replace(/-/g, '\u2013');
