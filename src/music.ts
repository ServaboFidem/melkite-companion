import data from '../content/liturgy-music.json';
import index from '../content/scores.json';

export type Melody = {
  name: string;
  /** Chosen by itself on Sundays of this tone. */
  tone?: number;
  /** false when its words are not meant to equal the text, as in Greek or a run of responses. */
  compare?: false;
  /** For each line of the part, the scores to show in order. */
  scores: Record<string, string[]>;
};
export type Score = {
  file: string; width: number; height: number;
  /** The words sung. The hymnal's have no spaces. */
  words?: string;
  /** What the cantor and people sing before it. */
  captions?: string[];
};

export const parts = (data as unknown as { parts: Record<string, Melody[]> }).parts;
export const musicSource = data.source;
export const scores = index.scores as Record<string, Score>;
/** Scores of the changing hymns, by "hymn/place". */
export const hymnScores = index.hymns as Record<string, string[]>;

export const hasTones = (part: string) => parts[part]!.some((m) => m.tone);

/** The melody someone chose, or the tone's, or the first. */
export function melodyFor(part: string, chosen: string | undefined, tone: number | undefined): Melody {
  const melodies = parts[part]!;
  return melodies.find((m) => m.name === chosen) ?? melodies.find((m) => tone && m.tone === tone) ?? melodies[0]!;
}
export const melodyMusic = (melody: Melody, line: string): string[] => melody.scores[line] ?? [];

/** Letters only, each repeated phrase once: scores often repeat a phrase or write out its repeats. */
export function plain(text: string): string {
  let s = text.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '').replace(/all[ie]l(o?)uia/g, 'alleluia');
  for (let before = ''; before !== s;) {
    before = s;
    s = s.replace(/(alleluia|.{14,})\1/g, '$1');
  }
  return s;
}

/** The same but for one letter, as with a misprint in the music. */
function nearly(a: string, b: string): boolean {
  const most = Math.max(a.length, b.length);
  let start = 0;
  let end = 0;
  while (start < most && a[start] === b[start]) start++;
  while (end < most - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return most - start - end <= 1;
}

/** Whether the scores have words that the text does not. A score may also give the text in other languages. */
export function wordsDiffer(names: string[], text: string): boolean {
  const music = plain(names.map((n) => scores[n]!.words ?? '').join(' '));
  const said = plain(text);
  return !said.includes(music) && !music.includes(said) && !nearly(said, music);
}
