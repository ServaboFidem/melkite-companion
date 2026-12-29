import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const SCORES_DIR = resolve(ROOT, 'scores');
export const DRAFTS_DIR = resolve(SCORES_DIR, 'drafts');
export const VERIFIED_DIR = resolve(SCORES_DIR, 'verified');
export const PUBLIC_MUSIC_DIR = resolve(ROOT, 'public/music');
export const SCORES_JSON_PATH = resolve(ROOT, 'content/scores.json');

/** Width in points at which scores fill the reading column (matches src/Scores.tsx). */
export const FULL_WIDTH_PT = 329;

export type CommandResult = {
  ok: boolean;
  status: number | null;
  stdout: string;
  stderr: string;
};

export function run(command: string, args: string[], options?: SpawnSyncOptions): CommandResult {
  const res = spawnSync(command, args, {
    encoding: 'utf8',
    windowsHide: true,
    ...options,
  });
  return {
    ok: res.status === 0 && !res.error,
    status: res.status,
    stdout: typeof res.stdout === 'string' ? res.stdout : '',
    stderr: typeof res.stderr === 'string' ? res.stderr : res.error?.message ?? '',
  };
}

export function findExecutable(candidates: string[]): string | null {
  const isWin = process.platform === 'win32';
  const locator = isWin ? 'where.exe' : 'which';
  for (const name of candidates) {
    if (name.includes('/') || name.includes('\\')) {
      if (existsSync(name)) return name;
      continue;
    }
    const res = run(locator, [name]);
    if (res.ok) {
      const first = res.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
      if (first) return first;
    }
  }
  return null;
}

export type ToolStatus = {
  lilypond: string | null;
  musicxml2ly: string | null;
  verovio: string | null;
  musescore: string | null;
  audiveris: string | null;
  scoreReader: string | null;
  pdftoppm: string | null;
  python: string | null;
  pymupdf: boolean;
  java: string | null;
  llmProviders: ('gemini' | 'openai' | 'anthropic')[];
};

export function detectTools(): ToolStatus {
  const python = findExecutable(['python', 'python3', 'py']);
  const pymupdf = python ? run(python, ['-c', 'import pymupdf']).ok : false;
  const llmProviders: ('gemini' | 'openai' | 'anthropic')[] = [];
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) llmProviders.push('gemini');
  if (process.env.OPENAI_API_KEY) llmProviders.push('openai');
  if (process.env.ANTHROPIC_API_KEY) llmProviders.push('anthropic');

  return {
    lilypond: findExecutable(['lilypond', 'lilypond.exe']),
    musicxml2ly: findExecutable(['musicxml2ly', 'musicxml2ly.py', 'musicxml2ly.exe']),
    verovio: findExecutable(['verovio', 'verovio.exe']),
    musescore: findExecutable(['mscore', 'mscore4', 'MuseScore4', 'MuseScore4.exe', 'musescore']),
    audiveris: findExecutable(['audiveris', 'Audiveris', 'Audiveris.exe']),
    scoreReader: findExecutable(['score-reader', 'score-reader.exe']),
    pdftoppm: findExecutable(['pdftoppm', 'pdftoppm.exe']),
    python,
    pymupdf,
    java: findExecutable(['java', 'java.exe']),
    llmProviders,
  };
}
