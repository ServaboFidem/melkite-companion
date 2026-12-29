// CLI utility for drafting scanned sheet music into MusicXML/LilyPond
// and compiling verified scores into public/music/*.svg + content/scores.json.
//
// Usage:
//   npm run score -- doctor
//   npm run score -- draft <pdf-or-image-or-url> [--backend auto|llm|audiveris|score-reader] [--format ly|musicxml] [--pages 1-2]
//   npm run score -- promote <draft-file> [--name <slug>]
//   npm run score -- build [files-or-dirs...] [--id <slug>] [--hymn <hymn/place>] [--more] [--engraver auto|lilypond|verovio|musescore] [--dry-run]
//   npm run score -- check [files-or-dirs...]

import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { buildScores, collectScoreFiles, extractWordsFromFile, type Engraver } from './score/build.ts';
import { runDraft, type DraftBackend, type DraftFormat, type LlmProvider } from './score/draft.ts';
import { detectTools, DRAFTS_DIR, VERIFIED_DIR } from './score/env.ts';
import { slugify } from './score/parse.ts';

const HELP = `Melkite Companion — Sheet Music CLI

Workflow (human-in-the-loop):
  1. Draft   : scanned PDF/image -> editable .ly or .musicxml in scores/drafts/
  2. Review  : fix notes, rhythms, ison, and lyrics in LilyPond or MuseScore
  3. Promote : move reviewed file into scores/verified/
  4. Build   : compile scores/verified/ -> slimmed public/music/*.svg + content/scores.json

Commands:
  doctor
      Check installed OMR, LLM, PDF, and engraving tools.

  draft <input> [options]
      Create an editable draft from a local PDF/image or http(s) URL.
      --backend auto|llm|audiveris|score-reader  Drafting engine (default: auto)
      --format auto|ly|musicxml                  Output format (default: ly for llm, musicxml for OMR)
      --provider auto|gemini|openai|anthropic    Vision LLM provider (for --backend llm)
      --model <name>                             Override LLM model name
      --pages <spec>                             Page subset, e.g. "1" or "1-2,4"
      --out <path>                               Output file path (default: scores/drafts/<slug>.<ext>)

  promote <draft-path> [--name <slug>]
      Move a reviewed draft into scores/verified/.

  build [paths...] [options]
      Compile verified .ly / .musicxml / .mxl files into public/music/*.svg and update content/scores.json.
      Defaults to all files in scores/verified/.
      --id <slug>                                Score ID (single input only)
      --hymn <hymn/place>                        Also register in content/scores.json under hymns (e.g. tone-1/troparion)
      --more                                     Place SVG in public/music/more/ (lazy-cached by PWA)
      --words <text>                             Override extracted lyrics for wordsDiffer check
      --caption <text>                           Add a cantor cue caption (repeatable)
      --engraver auto|lilypond|verovio|musescore MusicXML engraver (default: auto)
      --dry-run                                  Preview outputs without writing files

  check [paths...]
      Inspect .ly / .musicxml / .mxl files and report extracted lyrics and score IDs.
`;

function parseFlags(argv: string[]): { positionals: string[]; flags: Record<string, string[]> } {
  const positionals: string[] = [];
  const flags: Record<string, string[]> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    if (eq >= 0) {
      const key = arg.slice(2, eq);
      const val = arg.slice(eq + 1);
      (flags[key] ??= []).push(val);
    } else {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        (flags[key] ??= []).push(next);
        i++;
      } else {
        (flags[key] ??= []).push('true');
      }
    }
  }
  return { positionals, flags };
}

function flag(flags: Record<string, string[]>, name: string): string | undefined {
  return flags[name]?.[0];
}

function runDoctor(): void {
  const t = detectTools();
  const row = (label: string, val: string | null | boolean, hint: string) => {
    const ok = Boolean(val);
    const detail = typeof val === 'string' ? val : ok ? 'available' : `missing (${hint})`;
    console.log(`  [${ok ? 'OK' : '--'}] ${label.padEnd(14)} ${detail}`);
  };

  console.log('Drafting backends (scanned PDF/image -> .ly / .musicxml):');
  row('Vision LLM', t.llmProviders.length ? t.llmProviders.join(', ') : null, 'set GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY');
  row('audiveris', t.audiveris, 'https://audiveris.github.io/audiveris/ (Java OMR + lyrics)');
  row('score-reader', t.scoreReader, 'Python 3.10/3.11 + Java 17+: pip install "score-reader[pdf]"');
  row('PDF raster', t.pymupdf ? 'pymupdf' : t.pdftoppm, 'pip install pymupdf  OR  install Poppler (pdftoppm)');

  console.log('\nBuild-time engravers (.ly / .musicxml -> public/music/*.svg):');
  row('lilypond', t.lilypond, 'https://lilypond.org/ (recommended for .ly)');
  row('musicxml2ly', t.musicxml2ly, 'bundled with LilyPond');
  row('verovio', t.verovio, 'https://www.verovio.org/ (fast MusicXML -> SVG CLI)');
  row('musescore', t.musescore, 'https://musescore.org/ (mscore / MuseScore4 CLI)');

  console.log('\nRuntime:');
  row('java', t.java, 'needed for Audiveris / score-reader');
  row('python', t.python, 'optional, for pymupdf / score-reader');

  console.log(`\nFolders:\n  drafts   : ${DRAFTS_DIR}\n  verified : ${VERIFIED_DIR}`);
}

function runPromote(draftPath: string, name?: string): void {
  const src = resolve(draftPath);
  if (!existsSync(src)) throw new Error(`Draft file not found: ${src}`);
  mkdirSync(VERIFIED_DIR, { recursive: true });
  const ext = extname(src).toLowerCase();
  const destName = `${slugify(name ?? basename(src))}${ext}`;
  const dest = join(VERIFIED_DIR, destName);
  renameSync(src, dest);
  console.log(`Promoted: ${src} -> ${dest}`);
  console.log(`Next: run \`npm run score -- build "${dest}"\``);
}

function runCheck(paths: string[]): void {
  const files = collectScoreFiles(paths);
  if (!files.length) {
    console.log('No score files found to check.');
    return;
  }
  for (const file of files) {
    const id = slugify(basename(file));
    const words = extractWordsFromFile(file);
    console.log(`${id} (${basename(file)})`);
    console.log(`  lyrics: ${words ? `"${words.slice(0, 120)}${words.length > 120 ? '...' : ''}"` : '(none found)'}`);
  }
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    console.log(HELP);
    return;
  }
  const { positionals, flags } = parseFlags(rest);

  if (cmd === 'doctor') {
    runDoctor();
    return;
  }

  if (cmd === 'draft') {
    const input = positionals[0];
    if (!input) throw new Error('Usage: npm run score -- draft <pdf-or-image-or-url> [options]');
    await runDraft({
      input,
      backend: (flag(flags, 'backend') as DraftBackend | undefined) ?? 'auto',
      format: (flag(flags, 'format') as DraftFormat | undefined) ?? 'auto',
      provider: (flag(flags, 'provider') as LlmProvider | undefined) ?? 'auto',
      model: flag(flags, 'model'),
      pages: flag(flags, 'pages'),
      out: flag(flags, 'out'),
    });
    return;
  }

  if (cmd === 'promote') {
    const target = positionals[0];
    if (!target) throw new Error('Usage: npm run score -- promote <draft-file> [--name <slug>]');
    runPromote(target, flag(flags, 'name'));
    return;
  }

  if (cmd === 'build') {
    buildScores({
      inputs: positionals,
      id: flag(flags, 'id'),
      hymn: flag(flags, 'hymn'),
      more: Boolean(flags.more),
      words: flag(flags, 'words'),
      captions: flags.caption,
      engraver: (flag(flags, 'engraver') as Engraver | undefined) ?? 'auto',
      dryRun: Boolean(flags['dry-run']),
    });
    return;
  }

  if (cmd === 'check') {
    runCheck(positionals);
    return;
  }

  throw new Error(`Unknown command "${cmd}". Run \`npm run score -- --help\` for usage.`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
