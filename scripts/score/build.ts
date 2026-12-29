import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import {
  detectTools,
  FULL_WIDTH_PT,
  PUBLIC_MUSIC_DIR,
  run,
  SCORES_JSON_PATH,
  VERIFIED_DIR,
  type ToolStatus,
} from './env.ts';
import {
  extractLilyPondLyrics,
  extractMusicXmlLyrics,
  formatScoresJson,
  readMxl,
  slimSvg,
  slugify,
  svgDimensions,
  type ScoreEntry,
  type ScoresIndex,
} from './parse.ts';

export type Engraver = 'auto' | 'lilypond' | 'verovio' | 'musescore';

export type BuildOptions = {
  inputs: string[];
  id?: string;
  hymn?: string;
  more?: boolean;
  words?: string;
  captions?: string[];
  engraver?: Engraver;
  dryRun?: boolean;
};

export type BuiltScore = {
  id: string;
  file: string;
  svgPath: string;
  entry: ScoreEntry;
};

const SUPPORTED_EXTS = new Set(['.ly', '.musicxml', '.xml', '.mxl']);

export function collectScoreFiles(inputs: string[]): string[] {
  const targets = inputs.length ? inputs.map((p) => resolve(p)) : [VERIFIED_DIR];
  const files: string[] = [];
  for (const target of targets) {
    if (!existsSync(target)) {
      if (!inputs.length) continue; // empty verified/ folder
      throw new Error(`Path not found: ${target}`);
    }
    const stat = statSync(target);
    if (stat.isDirectory()) {
      for (const entry of readdirSync(target).sort()) {
        const full = join(target, entry);
        if (statSync(full).isFile() && SUPPORTED_EXTS.has(extname(entry).toLowerCase())) {
          files.push(full);
        }
      }
    } else if (SUPPORTED_EXTS.has(extname(target).toLowerCase())) {
      files.push(target);
    } else {
      throw new Error(`Unsupported score file "${target}". Expected .ly, .musicxml, .xml, or .mxl.`);
    }
  }
  return files;
}

export function extractWordsFromFile(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.ly') {
    return extractLilyPondLyrics(readFileSync(filePath, 'utf8'));
  }
  if (ext === '.mxl') {
    return extractMusicXmlLyrics(readMxl(readFileSync(filePath)));
  }
  return extractMusicXmlLyrics(readFileSync(filePath, 'utf8'));
}

function compileLilyPondToSvgs(lyPath: string, workDir: string, tools: ToolStatus): string[] {
  if (!tools.lilypond) {
    throw new Error('`lilypond` not found on PATH. Install LilyPond (https://lilypond.org/) to build .ly scores.');
  }
  const source = readFileSync(lyPath, 'utf8');
  const hasPaperWidth = /\bpaper-width\b|\bset-paper-size\b/.test(source);
  const outPrefix = join(workDir, 'out');
  const args = ['-dbackend=svg', '-dcrop=#t', '-dno-point-and-click'];

  if (!hasPaperWidth) {
    const paperInclude = join(workDir, 'melkite-paper.ly');
    writeFileSync(
      paperInclude,
      `\\paper {\n  paper-width = ${FULL_WIDTH_PT}\\pt\n  left-margin = 4\\pt\n  right-margin = 4\\pt\n  indent = 0\\pt\n  tagline = ##f\n}\n`,
      'utf8',
    );
    args.push(`-dinclude-settings=${paperInclude}`);
  }
  args.push('-o', outPrefix, lyPath);

  const res = run(tools.lilypond, args);
  if (!res.ok) throw new Error(`LilyPond failed on ${basename(lyPath)}:\n${res.stderr || res.stdout}`);

  const generated = readdirSync(workDir)
    .filter((f) => f.startsWith('out') && f.endsWith('.svg'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  // Prefer cropped single-file output when available; otherwise numbered page outputs
  const cropped = generated.filter((f) => f.includes('.cropped.svg'));
  const numbered = generated.filter((f) => /^out-\d+\.svg$/.test(f));
  const chosen = numbered.length > 1 ? numbered : cropped.length ? cropped : numbered.length ? numbered : generated;
  if (!chosen.length) throw new Error(`LilyPond produced no SVG files for ${basename(lyPath)}.`);
  return chosen.map((f) => join(workDir, f));
}

function compileMusicXmlToSvgs(
  xmlPath: string,
  workDir: string,
  engraverOpt: Engraver,
  tools: ToolStatus,
): string[] {
  const engraver = engraverOpt !== 'auto'
    ? engraverOpt
    : tools.verovio ? 'verovio'
      : tools.musescore ? 'musescore'
        : tools.lilypond && tools.musicxml2ly ? 'lilypond'
          : null;

  if (!engraver) {
    throw new Error(
      'No MusicXML engraver found. Install `verovio`, `MuseScore`, or `lilypond` (with `musicxml2ly`). Run `npm run score -- doctor` for details.',
    );
  }

  if (engraver === 'verovio') {
    if (!tools.verovio) throw new Error('`verovio` not found on PATH.');
    const outSvg = join(workDir, 'out.svg');
    // 116mm ≈ 329pt; Verovio pageWidth unit is 0.1mm
    const res = run(tools.verovio, [
      '--all-pages',
      '--adjust-page-height',
      '--page-width', '1160',
      '--page-margin-left', '20',
      '--page-margin-right', '20',
      '--page-margin-top', '20',
      '--page-margin-bottom', '20',
      '--scale', '36',
      '-o', outSvg,
      xmlPath,
    ]);
    if (!res.ok) throw new Error(`Verovio failed on ${basename(xmlPath)}:\n${res.stderr || res.stdout}`);
    const files = readdirSync(workDir)
      .filter((f) => f.startsWith('out') && f.endsWith('.svg'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!files.length) throw new Error(`Verovio produced no SVG files for ${basename(xmlPath)}.`);
    return files.map((f) => join(workDir, f));
  }

  if (engraver === 'musescore') {
    if (!tools.musescore) throw new Error('MuseScore CLI (`mscore` / `MuseScore4`) not found on PATH.');
    const outSvg = join(workDir, 'out.svg');
    const res = run(tools.musescore, ['-o', outSvg, xmlPath]);
    if (!res.ok) throw new Error(`MuseScore failed on ${basename(xmlPath)}:\n${res.stderr || res.stdout}`);
    const files = readdirSync(workDir)
      .filter((f) => f.startsWith('out') && f.endsWith('.svg'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!files.length) throw new Error(`MuseScore produced no SVG files for ${basename(xmlPath)}.`);
    return files.map((f) => join(workDir, f));
  }

  // lilypond via musicxml2ly
  if (!tools.musicxml2ly || !tools.lilypond) {
    throw new Error('Both `musicxml2ly` and `lilypond` are required to engrave MusicXML with LilyPond.');
  }
  const tmpLy = join(workDir, 'converted.ly');
  const conv = run(tools.musicxml2ly, ['-o', tmpLy, xmlPath]);
  if (!conv.ok) throw new Error(`musicxml2ly failed on ${basename(xmlPath)}:\n${conv.stderr || conv.stdout}`);
  return compileLilyPondToSvgs(tmpLy, workDir, tools);
}

export function buildScores(opts: BuildOptions): BuiltScore[] {
  const files = collectScoreFiles(opts.inputs);
  if (!files.length) {
    console.log(`No verified score files found in ${VERIFIED_DIR}.`);
    console.log('Add .ly or .musicxml/.mxl files to scores/verified/ (or pass explicit paths to `score build`).');
    return [];
  }
  if (opts.id && files.length > 1) {
    throw new Error('--id can only be used when building a single score file.');
  }

  const tools = detectTools();
  const index: ScoresIndex = existsSync(SCORES_JSON_PATH)
    ? (JSON.parse(readFileSync(SCORES_JSON_PATH, 'utf8')) as ScoresIndex)
    : { hymns: {}, scores: {} };

  const built: BuiltScore[] = [];

  for (const filePath of files) {
    const ext = extname(filePath).toLowerCase();
    const baseId = opts.id ? slugify(opts.id) : slugify(basename(filePath));
    const words = opts.words ?? extractWordsFromFile(filePath);
    const workDir = mkdtempSync(join(tmpdir(), 'melkite-score-build-'));

    try {
      const svgFiles = ext === '.ly'
        ? compileLilyPondToSvgs(filePath, workDir, tools)
        : compileMusicXmlToSvgs(filePath, workDir, opts.engraver ?? 'auto', tools);

      const pageIds: string[] = [];
      svgFiles.forEach((rawSvgPath, idx) => {
        const scoreId = svgFiles.length === 1 ? baseId : `${baseId}-${idx + 1}`;
        const relFile = opts.more ? `more/${scoreId}` : scoreId;
        const destSvg = join(PUBLIC_MUSIC_DIR, `${relFile}.svg`);
        const slimmed = slimSvg(readFileSync(rawSvgPath, 'utf8'));
        const { width, height } = svgDimensions(slimmed, FULL_WIDTH_PT);

        const entry: ScoreEntry = { file: relFile, width, height };
        if (idx === 0 && words) entry.words = words;
        if (idx === 0 && opts.captions?.length) entry.captions = opts.captions;

        if (!opts.dryRun) {
          mkdirSync(resolve(destSvg, '..'), { recursive: true });
          writeFileSync(destSvg, slimmed, 'utf8');
        }
        index.scores[scoreId] = entry;
        pageIds.push(scoreId);
        built.push({ id: scoreId, file: relFile, svgPath: destSvg, entry });
      });

      if (opts.hymn) {
        index.hymns[opts.hymn] = pageIds;
      }
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  }

  if (!opts.dryRun && built.length) {
    writeFileSync(SCORES_JSON_PATH, formatScoresJson(index), 'utf8');
  }

  for (const b of built) {
    const tag = opts.dryRun ? '[dry-run] ' : '';
    console.log(`${tag}${b.id} -> public/music/${b.file}.svg (${b.entry.width}x${b.entry.height}pt${b.entry.words ? `, ${b.entry.words.length} chars lyrics` : ''})`);
  }
  if (opts.hymn && built.length) {
    console.log(`${opts.dryRun ? '[dry-run] ' : ''}Registered hymn "${opts.hymn}" -> [${built.map((b) => b.id).join(', ')}]`);
  }
  return built;
}
