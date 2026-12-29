import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  extractLilyPondLyrics,
  extractMusicXmlLyrics,
  formatScoresJson,
  readMxl,
  slimSvg,
  slugify,
  svgDimensions,
} from '../scripts/score/parse.ts';

/** Build a minimal ZIP buffer (stored or deflated) for testing .mxl reading. */
function makeZip(files: Record<string, string>, compress = true): Buffer {
  const parts: Buffer[] = [];
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.from(content, 'utf8');
    const dataBuf = compress ? deflateRawSync(rawBuf) : rawBuf;
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0, 6);
    header.writeUInt16LE(compress ? 8 : 0, 8);
    header.writeUInt32LE(dataBuf.length, 18);
    header.writeUInt32LE(rawBuf.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    header.writeUInt16LE(0, 28);
    parts.push(header, nameBuf, dataBuf);
  }
  return Buffer.concat(parts);
}

describe('score CLI parser helpers', () => {
  it('extracts and joins syllabic MusicXML lyrics (verse 1)', () => {
    const xml = `
      <score-partwise>
        <part id="P1"><measure number="1">
          <note><lyric number="1"><syllabic>single</syllabic><text>O</text></lyric></note>
          <note><lyric number="1"><syllabic>single</syllabic><text>Lord,</text></lyric></note>
          <note><lyric number="1"><syllabic>begin</syllabic><text>sup</text></lyric>
                <lyric number="2"><syllabic>single</syllabic><text>ignore</text></lyric></note>
          <note><lyric number="1"><syllabic>middle</syllabic><text>pli</text></lyric></note>
          <note><lyric number="1"><syllabic>middle</syllabic><text>ca</text></lyric></note>
          <note><lyric number="1"><syllabic>end</syllabic><text>tion&amp;</text></lyric></note>
        </measure></part>
      </score-partwise>
    `;
    expect(extractMusicXmlLyrics(xml)).toBe('O Lord, supplication&');
  });

  it('extracts LilyPond lyrics from \\addlyrics and \\lyricmode', () => {
    const ly = `
      \\version "2.24.0"
      % comment with \\addlyrics { ignored }
      \\relative c' { e4 f g a }
      \\addlyrics {
        "O" Lord, __ I have cried out un -- to thee,
        sup -- pli -- ca -- tion4. \\skip 1 hear me.
      }
    `;
    expect(extractLilyPondLyrics(ly)).toBe('O Lord, I have cried out unto thee, supplication hear me.');
  });

  it('reads compressed .mxl archives using META-INF/container.xml', () => {
    const container = `<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.musicxml"/></rootfiles></container>`;
    const score = `<score-partwise><part id="P1"><measure number="1"><note><lyric><text>Alleluia</text></lyric></note></measure></part></score-partwise>`;
    const mxl = makeZip({ 'META-INF/container.xml': container, 'score.musicxml': score }, true);
    expect(extractMusicXmlLyrics(readMxl(mxl))).toBe('Alleluia');
  });

  it('slims SVGs and reads normalized dimensions in points', () => {
    const svg = `<!-- generated --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="116.06mm" height="40mm" viewBox="0 0 329 113.4"><path d="M 10.12345 20.0000 L 30.5000 40.999" data-text="x"/></svg>`;
    const slimmed = slimSvg(svg);
    expect(slimmed).not.toContain('<!--');
    expect(slimmed).not.toContain('data-text=');
    expect(slimmed).not.toContain('xmlns:inkscape');
    expect(slimmed).toContain('M10.12 20L30.5 41');
    expect(svgDimensions(slimmed)).toEqual({ width: 329, height: 113.4 });
  });

  it('scales oversized SVGs proportionally down to FULL_WIDTH_PT', () => {
    const svg = `<svg width="658pt" height="200pt" viewBox="0 0 658 200"></svg>`;
    expect(svgDimensions(svg)).toEqual({ width: 329, height: 100 });
  });

  it('slugifies filenames and formats scores.json compactly', () => {
    expect(slugify('LIC-t1-byz.pdf')).toBe('lic-t1-byz');
    expect(slugify('Psalm 140 (Tone 1).ly')).toBe('psalm-140-tone-1');
    const json = formatScoresJson({
      hymns: { 'tone-1/troparion': ['tone-1-troparion-1'] },
      scores: { 'tone-1-troparion-1': { file: 'tone-1-troparion-1', width: 329, height: 100, words: 'When the stone' } },
    });
    expect(JSON.parse(json)).toEqual({
      hymns: { 'tone-1/troparion': ['tone-1-troparion-1'] },
      scores: { 'tone-1-troparion-1': { file: 'tone-1-troparion-1', width: 329, height: 100, words: 'When the stone' } },
    });
  });
});
