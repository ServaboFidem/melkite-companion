import { describe, expect, it } from 'vitest';
import { dateFor, isShown, liturgy, liturgyDate, type Mode } from '../src/liturgy';

const shown = (id: string, mode: Mode, date: string | null) =>
  liturgy.sections.find((s) => s.id === id)!.items.filter((i) => isShown(i, mode, date)).map((i) => i.text);

describe('Divine Liturgy', () => {
  it('has unique sections and no empty text', () => {
    expect(new Set(liturgy.sections.map((s) => s.id)).size).toBe(liturgy.sections.length);
    for (const i of liturgy.sections.flatMap((s) => s.items)) expect(i.text.trim()).not.toBe('');
  });
  it('gives each kind of day its own refrain', () => {
    const sunday = shown('antiphons', 'sunday', '2027-01-03');
    const weekday = shown('antiphons', 'weekday', '2027-01-04');
    expect(sunday).toContain('O Son of God who are risen from the dead, save us who sing to You: Alleluia!');
    expect(weekday).toContain('Through the prayers of Your saints, O Lord, save us!');
    expect(weekday).not.toContain('O Son of God who are risen from the dead, save us who sing to You: Alleluia!');
  });
  it('shows one weekday communion hymn, or all six when the day is unknown', () => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const listed = (mode: Mode, date: string | null) => shown('communion', mode, date).filter((t) => days.includes(t));
    expect(listed('weekday', '2027-07-08')).toEqual(['Thursday']);
    expect(listed('weekday', null)).toEqual(days);
    expect(listed('sunday', '2027-01-03')).toEqual([]);
  });
  it('treats Saturday evening as Sunday', () => {
    expect(liturgyDate(new Date(2027, 0, 2, 14, 59))).toBe('2027-01-02');
    expect(liturgyDate(new Date(2027, 0, 2, 15, 0))).toBe('2027-01-03');
    expect(liturgyDate(new Date(2027, 0, 1, 18, 0))).toBe('2027-01-01');
  });
  it('finds the date behind a chosen kind of day', () => {
    expect(dateFor('2026-12-28', 'weekday')).toBe('2026-12-28');
    expect(dateFor('2026-12-28', 'sunday')).toBe('2027-01-03');
    expect(dateFor('2027-01-03', 'weekday')).toBeNull();
  });
});
