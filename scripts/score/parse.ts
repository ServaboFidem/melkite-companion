import { inflateRawSync } from 'node:zlib';
import { FULL_WIDTH_PT } from './env.ts';

export type ScoreEntry = {
  file: string;
  width: number;
  height: number;
  words?: string;
  captions?: string[];
};

export type ScoresIndex = {
  hymns: Record<string, string[]>;
  scores: Record<string, ScoreEntry>;
};

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'score';
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)));
}

/**
 * Extract sung lyrics from a MusicXML document.
 * Joins syllabic begin/middle/end tokens into words and defaults to verse 1 when multiple verses exist.
 */
export function extractMusicXmlLyrics(xml: string): string {
  const byVerse = new Map<string, { syllabic: string; text: string }[]>();
  const lyricRe = /<lyric\b([^>]*)>([\s\S]*?)<\/lyric>/gi;
  let match: RegExpExecArray | null;
  while ((match = lyricRe.exec(xml)) !== null) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    const numMatch = /\bnumber="([^"]+)"/i.exec(attrs);
    const verse = numMatch?.[1] ?? '1';
    const textMatch = /<text\b[^>]*>([\s\S]*?)<\/text>/i.exec(body);
    if (!textMatch) continue;
    const text = decodeXmlEntities(textMatch[1] ?? '').trim();
    if (!text) continue;
    const sylMatch = /<syllabic\b[^>]*>\s*([^<\s]+)\s*<\/syllabic>/i.exec(body);
    const syllabic = (sylMatch?.[1] ?? 'single').toLowerCase();
    const list = byVerse.get(verse) ?? [];
    list.push({ syllabic, text });
    byVerse.set(verse, list);
  }
  const chosen = byVerse.get('1') ?? byVerse.values().next().value;
  if (!chosen || !chosen.length) return '';

  const parts: string[] = [];
  let pending = '';
  for (const { syllabic, text } of chosen) {
    if (syllabic === 'begin') {
      if (pending) parts.push(pending);
      pending = text;
    } else if (syllabic === 'middle') {
      pending += text;
    } else if (syllabic === 'end') {
      parts.push(pending + text);
      pending = '';
    } else {
      if (pending) {
        parts.push(pending);
        pending = '';
      }
      parts.push(text);
    }
  }
  if (pending) parts.push(pending);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Extract sung lyrics from LilyPond source (\addlyrics { ... } or \lyricmode { ... }).
 */
export function extractLilyPondLyrics(ly: string): string {
  // Strip block comments %{ ... %} and single-line comments % ...
  const cleaned = ly
    .replace(/%\{[\s\S]*?%\}/g, '')
    .replace(/%[^\n]*/g, '');

  const blocks: string[] = [];
  const startRe = /\\(?:addlyrics|lyricmode)\b/g;
  let m: RegExpExecArray | null;
  while ((m = startRe.exec(cleaned)) !== null) {
    const braceStart = cleaned.indexOf('{', m.index + m[0].length);
    if (braceStart === -1) continue;
    let depth = 0;
    let i = braceStart;
    let inString = false;
    for (; i < cleaned.length; i++) {
      const ch = cleaned[i]!;
      if (ch === '"' && cleaned[i - 1] !== '\\') inString = !inString;
      if (inString) continue;
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          blocks.push(cleaned.slice(braceStart + 1, i));
          break;
        }
      }
    }
  }
  if (!blocks.length) return '';

  const raw = blocks.join(' ');
  const tokens: string[] = [];
  const tokenRe = /"((?:[^"\\]|\\.)*)"|\\[a-zA-Z]+(?:\s+\d+)?|[^\s{}]+/g;
  let tm: RegExpExecArray | null;
  while ((tm = tokenRe.exec(raw)) !== null) {
    const full = tm[0];
    const quoted = tm[1];
    if (quoted !== undefined) {
      tokens.push(quoted.replace(/\\"/g, '"'));
      continue;
    }
    if (full.startsWith('\\')) continue; // commands like \skip, \set, \override
    if (full === '--' || full === '__' || full === '_' || full === '|') {
      if (full === '--') tokens.push('--');
      continue;
    }
    // Strip trailing LilyPond lyric durations like "Lord4." -> "Lord"
    const stripped = full.replace(/\d+\.*$/, '');
    if (stripped) tokens.push(stripped);
  }

  // Rejoin hyphenated syllables ("sup" "--" "pli" "--" "ca" "--" "tion" -> "supplication")
  const words: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (tok === '--') {
      const next = tokens[i + 1];
      if (words.length && next && next !== '--') {
        words[words.length - 1] += next;
        i++;
      }
    } else {
      words.push(tok);
    }
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Extract the root MusicXML document from a compressed .mxl (ZIP) buffer using Node's built-in zlib.
 */
export function readMxl(buf: Buffer): string {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 30 <= buf.length) {
    const sig = buf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break; // Local file header signature
    const flags = buf.readUInt16LE(offset + 6);
    const method = buf.readUInt16LE(offset + 8);
    let compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;

    // Handle data descriptor (bit 3) by scanning for next local/central header when compSize == 0
    if ((flags & 0x08) !== 0 && compSize === 0) {
      let next = dataStart;
      while (next + 4 <= buf.length) {
        const s = buf.readUInt32LE(next);
        if (s === 0x04034b50 || s === 0x02014b50 || s === 0x08074b50) break;
        next++;
      }
      compSize = next - dataStart;
    }

    const raw = buf.subarray(dataStart, dataStart + compSize);
    if (method === 0) entries.set(name, raw);
    else if (method === 8) entries.set(name, inflateRawSync(raw));

    offset = dataStart + compSize;
    if ((flags & 0x08) !== 0 && offset + 4 <= buf.length && buf.readUInt32LE(offset) === 0x08074b50) {
      offset += 16;
    }
  }

  const container = entries.get('META-INF/container.xml')?.toString('utf8');
  if (container) {
    const rootMatch = /full-path="([^"]+)"/i.exec(container);
    const rootPath = rootMatch?.[1];
    if (rootPath && entries.has(rootPath)) {
      return entries.get(rootPath)!.toString('utf8');
    }
  }

  for (const [name, data] of entries) {
    if (!name.startsWith('META-INF/') && /\.(?:musicxml|xml)$/i.test(name)) {
      return data.toString('utf8');
    }
  }
  throw new Error('No MusicXML file found inside .mxl archive');
}

const NUMBER_RE = /-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/i;
const TOKEN_RE = new RegExp(`[A-Za-z]|${NUMBER_RE.source}`, 'gi');

function roundNumbers(text: string, places: number): string {
  const out: string[] = [];
  let afterNumber = false;
  for (const token of text.match(TOKEN_RE) ?? []) {
    if (/^[A-Za-z]$/.test(token)) {
      out.push(token);
      afterNumber = false;
      continue;
    }
    let s = Number(token).toFixed(places);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    s = s.replace(/^(-?)0\./, '$1.');
    if (s === '-0' || s === '' || s === '-') s = '0';
    out.push(afterNumber && !s.startsWith('-') ? ' ' + s : s);
    afterNumber = true;
  }
  return out.join('');
}

/**
 * Slim an SVG in the same style as scripts/import-music.py.
 */
export function slimSvg(svg: string): string {
  return svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/ data-text="[^"]*"/g, '')
    .replace(/(<path id="[^"]*" d=")([^"]*)/g, (_, p1: string, p2: string) => p1 + roundNumbers(p2, 4))
    .replace(/(<path (?!id=)[^>]*\bd=")([^"]*)/g, (_, p1: string, p2: string) => p1 + roundNumbers(p2, 2))
    .replace(/matrix\(([^)]*)\)/g, (_, p1: string) => 'matrix(' + p1.split(',').map((n) => roundNumbers(n, 5)).join(',') + ')')
    .replace(' xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"', '')
    .trim() + '\n';
}

function toPoints(value: string): number | null {
  const m = /^([\d.]+)\s*(pt|px|mm|cm|in)?$/i.exec(value.trim());
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unit = (m[2] ?? 'pt').toLowerCase();
  if (unit === 'pt') return n;
  if (unit === 'px') return n * 0.75;
  if (unit === 'mm') return (n * 72) / 25.4;
  if (unit === 'cm') return (n * 72) / 2.54;
  if (unit === 'in') return n * 72;
  return n;
}

/**
 * Read SVG width & height in points. Scales proportionally if normalizeWidth is set.
 */
export function svgDimensions(svg: string, normalizeWidth = FULL_WIDTH_PT): { width: number; height: number } {
  const tagMatch = /<svg\b[^>]*>/i.exec(svg);
  const tag = tagMatch?.[0] ?? '';
  const wAttr = /\bwidth="([^"]+)"/i.exec(tag)?.[1];
  const hAttr = /\bheight="([^"]+)"/i.exec(tag)?.[1];
  const vbAttr = /\bviewBox="([^"]+)"/i.exec(tag)?.[1];

  let w = wAttr ? toPoints(wAttr) : null;
  let h = hAttr ? toPoints(hAttr) : null;

  if ((!w || !h) && vbAttr) {
    const nums = vbAttr.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums[2]! > 0 && nums[3]! > 0) {
      w = w ?? nums[2]!;
      h = h ?? nums[3]!;
    }
  }
  if (!w || !h) throw new Error('Could not determine SVG dimensions from width/height/viewBox');

  if (normalizeWidth > 0 && w > normalizeWidth * 1.15) {
    const scale = normalizeWidth / w;
    w = normalizeWidth;
    h = h * scale;
  }
  return {
    width: Math.round(w * 10) / 10,
    height: Math.round(h * 10) / 10,
  };
}

/**
 * Format content/scores.json in the exact compact style of scripts/import-music.py.
 */
export function formatScoresJson(index: ScoresIndex): string {
  const lines = (obj: Record<string, unknown>) =>
    Object.entries(obj)
      .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)
      .join(',\n');
  return `{\n "hymns": {\n${lines(index.hymns)}\n },\n "scores": {\n${lines(index.scores)}\n }\n}\n`;
}
