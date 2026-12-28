import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { liturgy } from '../src/liturgy';
import { hymnScores, melodyFor, parts, scores, wordsDiffer } from '../src/music';
import { ordinaryTone, propers, propersFor } from '../src/propers';

describe('music', () => {
  it('has a file for every score it names', () => {
    const named = [...Object.values(parts).flat().flatMap((m) => Object.values(m.scores).flat()), ...Object.values(hymnScores).flat()];
    expect(named.filter((n) => !scores[n] || !existsSync(`public/music/${scores[n].file}.svg`))).toEqual([]);
  });
  it('gives every tagged line of the Liturgy music in its first melody, except where only another melody has it', () => {
    const tagged = liturgy.sections.flatMap((s) => s.items).flatMap((i) => (i.music ? [i.music.split('/') as [string, string]] : []));
    expect(tagged.length).toBeGreaterThan(50);
    expect(tagged.filter(([p, line]) => !parts[p]![0]!.scores[line]?.length).map((t) => t.join('/'))).toEqual(['anaphora/peace']);
  });
  it('uses every line of every melody', () => {
    const tagged = new Set(liturgy.sections.flatMap((s) => s.items).map((i) => i.music));
    const lines = Object.entries(parts).flatMap(([p, ms]) => ms.flatMap((m) => Object.keys(m.scores).map((l) => `${p}/${l}`)));
    expect(lines.filter((l) => !tagged.has(l))).toEqual([]);
  });
  it("puts each hymn's own music with it", () => {
    const other: string[] = [];
    for (const [id, hymn] of Object.entries(propers.hymns)) {
      for (const [place, h] of Object.entries(hymn)) {
        if (typeof h === 'string') continue;
        const names = hymnScores[`${id}/${place}`];
        if (!names || wordsDiffer(names, `${h.verse ?? ''} ${h.text}`)) other.push(`${id}/${place}`);
      }
    }
    // The hymnal words these Entrance Hymns differently, and has none for Lazarus Saturday and Thomas Sunday.
    expect(other.filter((o) => !o.endsWith('/entrance'))).toEqual(['never-failing/kondakion']);
    propers.resurrection.forEach((text, i) => expect(wordsDiffer(hymnScores[`tone-${i + 1}/troparion`]!, text)).toBe(false));
  });
  it('notices other wording, but not spelling, spacing or repeats', () => {
    expect(wordsDiffer(['p033-we-have-seen-light-1'], 'We have seen the True Light, we have received the Heavenly Spirit, we have found the True Faith, worshipping the undivided Trinity who has saved us.')).toBe(false);
    expect(wordsDiffer(['p014-first-antiphon-refrain-1'], 'Through the prayers of the Theotokos, O Savior, save us!')).toBe(true);
    expect(wordsDiffer(['p028-one-is-holy-one-1'], 'Holy gifts for the holy. One is Holy, one is Lord, Jesus Christ, to the glory of God the Father. Amen.')).toBe(false);
    expect(wordsDiffer(hymnScores['pascha/troparion']!, propers.hymns.pascha!.troparion!.text)).toBe(false);
  });
  it('follows the tone of the week only on ordinary Sundays', () => {
    expect(ordinaryTone('2027-07-11')).toBeTypeOf('number');
    expect(melodyFor('alleluia', undefined, 4).name).toBe('Tone 4');
    expect(melodyFor('alleluia', 'Tone 2', 4).name).toBe('Tone 2');
    expect(melodyFor('alleluia', undefined, undefined).name).toBe('Simple');
    expect(ordinaryTone('2027-07-12')).toBeUndefined(); // Monday
    expect(ordinaryTone('2027-02-14')).toBeUndefined(); // First Sunday of Lent
    expect(ordinaryTone('2027-03-28')).toBeUndefined(); // Pascha
  });
  it("names the Resurrectional Troparion's music", () => {
    const sung = propersFor('troparion', '2027-07-11')[0]!;
    expect(hymnScores[sung.score!]).toHaveLength(1);
  });
});
