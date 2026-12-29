import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { detectTools, DRAFTS_DIR, run, type ToolStatus } from './env.ts';
import { slugify } from './parse.ts';

export type DraftBackend = 'auto' | 'llm' | 'audiveris' | 'score-reader';
export type DraftFormat = 'auto' | 'ly' | 'musicxml';
export type LlmProvider = 'auto' | 'gemini' | 'openai' | 'anthropic';

export type DraftOptions = {
  input: string;
  backend?: DraftBackend;
  format?: DraftFormat;
  provider?: LlmProvider;
  model?: string;
  pages?: string;
  out?: string;
};

const CHANT_LILYPOND_PROMPT = `You are transcribing scanned Orthodox / Byzantine liturgical sheet music into clean, editable LilyPond 2.24 source code.

Requirements:
1. Output ONLY valid LilyPond code (no markdown fences, no commentary outside LilyPond comments).
2. Include \\version "2.24.0" and a \\header block with title/composer/tagline = ##f.
3. For free-rhythm / unmeasured chant (no time signature), use \\cadenzaOn and explicit \\bar "|" for phrase barlines and \\bar "||" or \\bar "|." at endings. If a time signature is printed, use \\time.
4. Preserve the exact key signature, clef, accidentals, slurs ( ... ), ties ~, and dotted/hollow durations.
5. If an Ison (drone) pitch is shown under the staff, represent it in a second voice or cue notes (or annotate clearly with \\markup \\italic "Ison" and pitch changes).
6. Transcribe ALL sung lyrics accurately under the melody using \\addlyrics { ... }, using " -- " between syllables of a word and " __ " for melismas. Preserve punctuation and diacritics (e.g. macrons).
7. When a note or rhythm is ambiguous in the scan, make your best transcription and add a short LilyPond comment (% TODO: verify ...) so a human reviewer can spot it quickly.`;

function parsePageSelection(spec: string | undefined, totalPages: number): number[] {
  if (!spec) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages = new Set<number>();
  for (const part of spec.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = /^(\d+)-(\d+)$/.exec(trimmed);
    if (range) {
      const start = Math.max(1, Number(range[1]));
      const end = Math.min(totalPages, Number(range[2]));
      for (let p = start; p <= end; p++) pages.add(p);
    } else if (/^\d+$/.test(trimmed)) {
      const p = Number(trimmed);
      if (p >= 1 && p <= totalPages) pages.add(p);
    }
  }
  return [...pages].sort((a, b) => a - b);
}

async function resolveInputFile(input: string, workDir: string): Promise<{ filePath: string; stem: string }> {
  if (/^https?:\/\//i.test(input)) {
    const res = await fetch(input);
    if (!res.ok) throw new Error(`Failed to download ${input}: HTTP ${res.status}`);
    const urlPath = new URL(input).pathname;
    const rawName = basename(urlPath) || 'score.pdf';
    const filePath = join(workDir, rawName);
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(filePath, buf);
    return { filePath, stem: slugify(rawName) };
  }
  const filePath = resolve(input);
  if (!existsSync(filePath)) throw new Error(`Input file not found: ${filePath}`);
  return { filePath, stem: slugify(basename(filePath)) };
}

function rasterizeToPngs(inputFile: string, workDir: string, tools: ToolStatus, pagesSpec?: string): string[] {
  const ext = extname(inputFile).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) return [inputFile];
  if (ext !== '.pdf') {
    throw new Error(`Unsupported image/document format "${ext}" for vision LLM backend (use PDF, PNG, JPG, or WEBP).`);
  }

  const imgDir = join(workDir, 'pages');
  mkdirSync(imgDir, { recursive: true });

  if (tools.pymupdf && tools.python) {
    const pyScript = `
import sys, pymupdf
doc = pymupdf.open(sys.argv[1])
out_dir = sys.argv[2]
for i, page in enumerate(doc, 1):
    pix = page.get_pixmap(dpi=220)
    pix.save(f"{out_dir}/page-{i:03d}.png")
print(len(doc))
`;
    const res = run(tools.python, ['-c', pyScript, inputFile, imgDir]);
    if (!res.ok) throw new Error(`PyMuPDF failed to rasterize PDF:\n${res.stderr}`);
  } else if (tools.pdftoppm) {
    const res = run(tools.pdftoppm, ['-png', '-r', '220', inputFile, join(imgDir, 'page')]);
    if (!res.ok) throw new Error(`pdftoppm failed to rasterize PDF:\n${res.stderr}`);
  } else {
    throw new Error(
      'Cannot rasterize PDF for LLM drafting: install PyMuPDF (`pip install pymupdf`) or Poppler (`pdftoppm`), or pass PNG/JPG page images directly.',
    );
  }

  const all = readdirSync(imgDir)
    .filter((f) => f.endsWith('.png'))
    .sort()
    .map((f) => join(imgDir, f));
  if (!all.length) throw new Error('PDF produced no rendered pages.');
  const selected = parsePageSelection(pagesSpec, all.length);
  return selected.map((p) => all[p - 1]!).filter(Boolean);
}

function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const match = /^```(?:lilypond|ly|xml|musicxml)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i.exec(trimmed);
  return (match ? match[1]! : trimmed).trim() + '\n';
}

function mimeFor(path: string): string {
  const ext = extname(path).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

async function draftWithLlm(
  images: string[],
  providerOpt: LlmProvider,
  modelOpt: string | undefined,
  tools: ToolStatus,
): Promise<string> {
  const provider = providerOpt === 'auto' ? tools.llmProviders[0] : providerOpt;
  if (!provider) {
    throw new Error(
      'No LLM API key found. Set GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY (or use --backend audiveris / --backend score-reader).',
    );
  }

  const encoded = images.map((p) => ({
    mime: mimeFor(p),
    b64: readFileSync(p).toString('base64'),
  }));

  if (provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set.');
    const model = modelOpt || 'gemini-2.5-pro';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const parts: unknown[] = [
      { text: CHANT_LILYPOND_PROMPT },
      ...encoded.map((img) => ({ inline_data: { mime_type: img.mime, data: img.b64 } })),
    ];
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }] }),
    });
    if (!res.ok) throw new Error(`Gemini API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text.trim()) throw new Error('Gemini returned an empty response.');
    return stripCodeFences(text);
  }

  if (provider === 'openai') {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is not set.');
    const model = modelOpt || 'gpt-4o';
    const content: unknown[] = [
      { type: 'text', text: CHANT_LILYPOND_PROMPT },
      ...encoded.map((img) => ({
        type: 'image_url',
        image_url: { url: `data:${img.mime};base64,${img.b64}` },
      })),
    ];
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages: [{ role: 'user', content }] }),
    });
    if (!res.ok) throw new Error(`OpenAI API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content ?? '';
    if (!text.trim()) throw new Error('OpenAI returned an empty response.');
    return stripCodeFences(text);
  }

  // anthropic
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set.');
  const model = modelOpt || 'claude-sonnet-4-20250514';
  const content: unknown[] = [
    ...encoded.map((img) => ({
      type: 'image',
      source: { type: 'base64', media_type: img.mime, data: img.b64 },
    })),
    { type: 'text', text: CHANT_LILYPOND_PROMPT },
  ];
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model, max_tokens: 8192, messages: [{ role: 'user', content }] }),
  });
  if (!res.ok) throw new Error(`Anthropic API error (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as { content?: { type?: string; text?: string }[] };
  const text = data.content?.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('') ?? '';
  if (!text.trim()) throw new Error('Anthropic returned an empty response.');
  return stripCodeFences(text);
}

function chooseBackend(requested: DraftBackend, tools: ToolStatus): Exclude<DraftBackend, 'auto'> {
  if (requested !== 'auto') return requested;
  if (tools.llmProviders.length > 0) return 'llm';
  if (tools.audiveris) return 'audiveris';
  if (tools.scoreReader) return 'score-reader';
  throw new Error(
    'No drafting backend is available. Run `npm run score -- doctor` to see setup options (LLM API key, Audiveris, or score-reader).',
  );
}

function convertMusicXmlToLy(xmlPath: string, lyOutPath: string, tools: ToolStatus): void {
  if (!tools.musicxml2ly) {
    throw new Error('`musicxml2ly` (bundled with LilyPond) is required to convert MusicXML drafts to .ly.');
  }
  const res = run(tools.musicxml2ly, ['-o', lyOutPath, xmlPath]);
  if (!res.ok) throw new Error(`musicxml2ly failed:\n${res.stderr || res.stdout}`);
}

export async function runDraft(opts: DraftOptions): Promise<string> {
  const tools = detectTools();
  const backend = chooseBackend(opts.backend ?? 'auto', tools);
  const format = opts.format && opts.format !== 'auto'
    ? opts.format
    : backend === 'llm' ? 'ly' : 'musicxml';

  const workDir = mkdtempSync(join(tmpdir(), 'melkite-score-draft-'));
  try {
    const { filePath, stem } = await resolveInputFile(opts.input, workDir);
    mkdirSync(DRAFTS_DIR, { recursive: true });
    const outPath = resolve(opts.out ?? join(DRAFTS_DIR, `${stem}.${format}`));
    mkdirSync(resolve(outPath, '..'), { recursive: true });

    if (backend === 'llm') {
      if (format !== 'ly') {
        throw new Error('The `llm` backend drafts LilyPond (.ly). Omit --format or pass --format ly.');
      }
      const images = rasterizeToPngs(filePath, workDir, tools, opts.pages);
      console.log(`Drafting LilyPond via vision LLM (${images.length} page${images.length === 1 ? '' : 's'})...`);
      const ly = await draftWithLlm(images, opts.provider ?? 'auto', opts.model, tools);
      writeFileSync(outPath, ly, 'utf8');
      console.log(`Wrote draft: ${outPath}`);
      console.log('Next: review/edit the draft, then run `npm run score -- promote <draft>` and `npm run score -- build`.');
      return outPath;
    }

    if (backend === 'audiveris') {
      if (!tools.audiveris) {
        throw new Error('`audiveris` not found on PATH. Install Audiveris (https://audiveris.github.io/audiveris/) or choose another --backend.');
      }
      const omrOut = join(workDir, 'audiveris');
      mkdirSync(omrOut, { recursive: true });
      console.log(`Running Audiveris on ${basename(filePath)}...`);
      const res = run(tools.audiveris, ['-batch', '-export', '-output', omrOut, '--', filePath]);
      if (!res.ok) throw new Error(`Audiveris failed:\n${res.stderr || res.stdout}`);
      const exported = readdirSync(omrOut)
        .filter((f) => /\.(?:mxl|musicxml|xml)$/i.test(f))
        .sort();
      if (!exported.length) throw new Error('Audiveris produced no MusicXML (.mxl/.musicxml) output.');
      const firstExport = join(omrOut, exported[0]!);
      if (format === 'ly') {
        convertMusicXmlToLy(firstExport, outPath, tools);
      } else {
        const finalOut = opts.out ? outPath : join(DRAFTS_DIR, `${stem}${extname(firstExport)}`);
        copyFileSync(firstExport, finalOut);
        console.log(`Wrote draft: ${finalOut}`);
        console.log('Next: review/edit in MuseScore (check lyrics & free-rhythm bars), then promote & build.');
        return finalOut;
      }
      console.log(`Wrote draft: ${outPath}`);
      return outPath;
    }

    // score-reader backend
    if (!tools.scoreReader) {
      throw new Error(
        '`score-reader` not found on PATH. Install in a Python 3.10/3.11 venv (`pip install "score-reader[pdf]"`) with Java 17+, or choose another --backend.',
      );
    }
    const jsonPath = join(workDir, 'score.json');
    const xmlPath = format === 'ly' ? join(workDir, 'score.musicxml') : outPath;
    const args = [filePath, '-o', jsonPath, '--musicxml', xmlPath];
    if (opts.pages) args.push('--pages', opts.pages);
    console.log(`Running score-reader on ${basename(filePath)}...`);
    const res = run(tools.scoreReader, args);
    if (!res.ok) throw new Error(`score-reader failed:\n${res.stderr || res.stdout}`);

    // Surface any recognition / timing warnings from score-reader's JSON output
    if (existsSync(jsonPath)) {
      try {
        const meta = JSON.parse(readFileSync(jsonPath, 'utf8')) as {
          pages?: { warnings?: string[]; timingReviewMeasures?: number[] }[];
          warnings?: string[];
        };
        const warnings = [
          ...(meta.warnings ?? []),
          ...(meta.pages ?? []).flatMap((p, i) => [
            ...(p.warnings ?? []).map((w) => `page ${i + 1}: ${w}`),
            ...(p.timingReviewMeasures?.length
              ? [`page ${i + 1}: rhythm review suggested on measures ${p.timingReviewMeasures.map((m) => m + 1).join(', ')}`]
              : []),
          ]),
        ];
        if (warnings.length) {
          console.log('score-reader warnings:');
          for (const w of warnings) console.log(`  - ${w}`);
        }
      } catch {
        // ignore JSON parse issues
      }
    }

    if (format === 'ly') {
      convertMusicXmlToLy(xmlPath, outPath, tools);
    }
    console.log(`Wrote draft: ${outPath}`);
    console.log('Note: score-reader does not extract sung lyrics. Open the draft in MuseScore/LilyPond to add lyrics and verify rhythms.');
    return outPath;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}
