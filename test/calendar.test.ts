import { describe, expect, it } from 'vitest';
import base from '../content/calendar.json';
import corrections from '../content/corrections.json';
import { parseMonth } from '../scripts/parse-month.ts';
import { addDays, addMonths, applyCorrections, calendar, comingUp, dates, daysInMonth, isoToday, toneOfWeek, weekday } from '../src/calendar';
import type { Calendar, Corrections } from '../src/types';

const cell = (cls: string, body: string) =>
  `<div class="calendar-cell ${cls}" data-date="2027-01-06"><div class="cell-header"></div>${body}</div>`;
const body = '<div class="cell-line major">Joachim &amp; Ann</div><div class="cell-also">Mother&#39;s day</div><div class="cell-reading"><span class="cell-reading-label">Epistle:</span> Titus 2:11-14; 3:4-7</div>';

describe('importer', () => {
  it('reads a day', () => {
    expect(parseMonth(cell('lenten fast-strict', body))).toEqual({
      '2027-01-06': { title: 'Joachim & Ann', also: ["Mother's day"], feast: true, holyDay: false, tone: null, fast: 'strict', readings: { Epistle: 'Titus 2:11-14; 3:4-7' } },
    });
  });
  it('refuses markup it does not know', () => {
    expect(() => parseMonth(cell('fast-new', body))).toThrow(/fasting class/);
    expect(() => parseMonth(cell('fast-free', body.replace('Epistle:', 'Lesson:')))).toThrow(/unknown reading/);
    expect(() => parseMonth(cell('fast-free', ''))).toThrow(/no title/);
  });
});

describe('content', () => {
  it('has every day with no gaps', () => {
    expect(dates.length).toBe(396);
    dates.slice(1).forEach((d, i) => expect(d).toBe(addDays(dates[i]!, 1)));
  });
  it('replaces the values each correction expects to find', () => {
    for (const [date, c] of Object.entries(corrections as unknown as Corrections)) {
      expect((base as unknown as Calendar)[date], date).toMatchObject(c.was);
      expect(calendar[date], date).toMatchObject(c.set);
    }
  });
  it('keeps readings a correction does not mention', () => {
    expect(calendar['2027-01-10']!.readings).toMatchObject({ Epistle: 'Hebrews 13:7-16', Gospel: 'Matthew 4:12-17' });
  });
  it('rejects a correction for a missing day', () => {
    expect(() => applyCorrections({}, { '2027-01-01': { source: '', was: {}, set: {} } })).toThrow(/not in the calendar/);
  });
  it('matches the tones printed in the 2027 ordo', () => {
    const ordo = '7 8 1 2 3 4 5 6 7 8 1 F F 1 2 3 4 5 6 F 8 1 2 3 4 5 6 7 8 1 2 3 4 5 6 7 8 1 2 3 4 5 6 7 8 1 2 3 4 5 6 7';
    const sundays = dates.filter((d) => d.startsWith('2027') && weekday(d) === 0);
    expect(sundays.map((d) => calendar[d]!.tone ?? 'F').join(' ')).toBe(ordo);
  });
});

describe('dates', () => {
  it('holds the Sunday tone through Saturday', () => {
    expect(toneOfWeek('2026-12-28')).toBe(6);
    expect(toneOfWeek('2027-01-02')).toBe(6);
    expect(toneOfWeek('2027-01-03')).toBe(7);
    expect(toneOfWeek('2027-03-30')).toBeNull();
  });
  it('uses the phone clock, not UTC', () => expect(isoToday(new Date(2027, 0, 1, 23, 59))).toBe('2027-01-01'));
  it('handles month ends', () => {
    expect(daysInMonth('2027-02')).toBe(28);
    expect(daysInMonth('2028-02')).toBe(29);
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });
  it('lists the next feasts', () => expect(comingUp('2026-12-28', 3)).toEqual(['2027-01-05', '2027-01-06', '2027-02-02']));
});
