import { describe, expect, it } from 'vitest';
import { calendar, dates } from '../src/calendar';
import { isShown, liturgy } from '../src/liturgy';
import { propers, propersFor, replacesOrdinary, trisagionFor, type Slot } from '../src/propers';

const SLOTS: Slot[] = ['antiphon', 'entrance', 'troparion', 'kondakion', 'hirmos', 'kinonikon', 'thanksgiving'];
const labels = (slot: Slot, date: string) => propersFor(slot, date).map((h) => h.label);

describe('proper hymns', () => {
  it('points every line of the schedule at a hymn that exists', () => {
    expect(propers.resurrection).toHaveLength(8);
    for (const l of propers.schedule) {
      if (l.slot === 'trisagion') { expect(l.form).toBeTruthy(); continue; }
      const part = l.slot === 'antiphon' || l.slot === 'thanksgiving' ? 'troparion' : l.slot;
      if (l.hymn) expect(propers.hymns[l.hymn]?.[part]?.text, `${l.slot} ${l.hymn}`).toBeTruthy();
      else expect(l.name).toBeTruthy();
    }
    for (const d of dates) for (const s of SLOTS) propersFor(s, d);
  });
  it('leaves no trace of the hymnal\'s syllable marks', () => {
    const all = [...propers.resurrection, ...Object.values(propers.hymns).flatMap((h) => Object.values(h).map((v) => (typeof v === 'string' ? v : v.text)))];
    for (const t of all) expect(t).not.toMatch(/\s-|-\s|\s{2}|['"]|\s[,.;:!]/);
  });
  it('agrees with the calendar on when each feast ends', () => {
    const ends: [string, string][] = [['Nativity', '12-31'], ['Theophany', '01-14'], ['the Transfiguration', '08-13'], ['the Dormition', '08-23'],
      ['the Nativity of the Mother of God', '09-12'], ['the Exaltation of the Cross', '09-21'], ['the Entrance', '11-25'], ['Pascha', '05-05']];
    for (const [name, day] of ends) {
      const d = calendar[`2027-${day}`]!;
      expect([d.title, ...d.also].some((t) => t.startsWith('Leave-taking') && t.includes(name.replace('the ', ''))), name).toBe(true);
    }
  });
  it('sings the tone of the week on an ordinary Sunday', () => {
    expect(labels('troparion', '2027-07-11')).toEqual(['Resurrectional Troparion (Tone 7)']);
    expect(propersFor('antiphon', '2027-07-11')[0]!.text).toMatch(/^You destroyed Death/);
    expect(replacesOrdinary('kondakion', '2027-07-11')).toBe(false);
    expect(labels('troparion', '2027-07-12')).toEqual([]);
  });
  it('gives Christmas its own hymns', () => {
    for (const s of SLOTS) expect(labels(s, '2027-12-25')[0], s).toContain('the Nativity of our Lord');
    expect(trisagionFor('2027-12-25')).toBe('baptized');
    expect(trisagionFor('2027-12-26')).toBe('ordinary'); // a Sunday
    expect(labels('troparion', '2027-12-26')).toEqual(['Resurrectional Troparion (Tone 7)', 'Troparion of the Nativity of our Lord (Tone 4)', 'Troparion of St. Joseph']);
  });
  it('keeps the Sunday entrance beside the feast\'s inside an octave', () => {
    expect(replacesOrdinary('entrance', '2027-01-10')).toBe(false);
    expect(labels('entrance', '2027-01-10')).toEqual(['Or, in the octave: Entrance Hymn of the Theophany of our Lord']);
    expect(replacesOrdinary('entrance', '2027-01-11')).toBe(true);
    expect(labels('antiphon', '2027-01-10')).toEqual(['Resurrectional Troparion (Tone 8)']);
    expect(labels('antiphon', '2027-01-11')).toEqual(['Troparion of the Theophany of our Lord (Tone 1)']);
  });
  it('follows Pascha', () => {
    expect(labels('troparion', '2027-03-28')).toEqual(['Troparion of Pascha (Tone 5)']);
    expect(labels('troparion', '2027-04-04')).toEqual(['Troparion of Pascha (Tone 5)', 'Troparion of Thomas Sunday (Tone 1)']);
    expect(labels('troparion', '2027-04-11')).toEqual(['Troparion of Pascha (Tone 5)', 'Resurrectional Troparion (Tone 2)']);
    expect(labels('hirmos', '2027-04-04')).toEqual(['Hirmos of Thomas Sunday (Tone 5)']);
    expect(labels('troparion', '2027-05-06')).toEqual(['Troparion of the Ascension (Tone 4)']);
    expect(labels('hirmos', '2027-05-16')).toHaveLength(2);
    expect(trisagionFor('2027-02-28')).toBe('cross');
  });
  it('puts the pre-Lenten Kontakia ahead of the Presentation\'s, which ends at its leave-taking', () => {
    expect(labels('kondakion', '2027-01-17')[0]).toContain('Publican');
    expect(labels('kondakion', '2027-01-18')[0]).toContain('Presentation');
    expect(labels('kondakion', '2027-02-08')).toEqual([]);
  });
  it('says so when the words are missing', () => {
    expect(propersFor('kondakion', '2027-09-13')).toEqual([{ label: 'Final Kontakion of the Preparation of the Holy Cross' }]);
  });
  it('shows exactly one Trisagion, and one ordinary or proper final Kontakion, every day', () => {
    const items = (id: string, d: string) => liturgy.sections.find((s) => s.id === id)!.items
      .filter((i) => isShown(i, new Date(`${d}T12:00Z`).getUTCDay() === 0 ? 'sunday' : 'weekday', d));
    for (const d of dates) {
      expect(items('trisagion', d).filter((i) => i.kind === 'people' && i.note === 'Three times'), d).toHaveLength(1);
      const ordinary = items('entrance', d).filter((i) => i.unless === 'kondakion' && i.kind === 'people').length;
      expect(ordinary + propersFor('kondakion', d).length, d).toBe(1);
    }
  });
});
