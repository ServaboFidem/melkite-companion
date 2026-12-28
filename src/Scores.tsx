import { Fragment, type ComponentChild } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Mode } from './liturgy';
import { hasTones, melodyFor, parts, scores, wordsDiffer, type Melody } from './music';
import { ordinaryTone } from './propers';

const KEY = 'melodies';
/** Scores this wide fill the screen; narrower ones keep the same size of notes. */
const FULL_WIDTH = 329;

function ScoreImage({ name, label }: { name: string; label: string }) {
  const [failed, setFailed] = useState(false);
  const { file, width, height } = scores[name]!;
  if (failed) return <p class="rubric">This music could not be loaded. Connect to the internet and open it once to keep it.</p>;
  return (
    <img class="score" src={`/music/${file}.svg`} width={width} height={height} loading="lazy" alt={`Music: ${label}`}
      style={{ width: `${Math.min(100, (100 * width) / FULL_WIDTH)}%` }} onError={() => setFailed(true)} />
  );
}

/** text is what the words should match; leave it out to skip the check. */
export function ScoreImages({ names, label, text }: { names: string[]; label: string; text?: string }) {
  if (!names.length) return null;
  return (
    <div class="scores">
      {text !== undefined && wordsDiffer(names, text) && <p class="rubric">The words in the music differ from this text.</p>}
      {names.map((n) => (
        <Fragment key={n}>
          {scores[n]!.captions?.map((c) => <p key={c} class="cue">{c}</p>)}
          <ScoreImage name={n} label={label} />
        </Fragment>
      ))}
    </div>
  );
}

export type Melodies = {
  chosen: (part: string, date: string | null) => Melody;
  picker: (part: string, date: string | null) => ComponentChild;
};

function saved(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; }
}

/** The melody chosen for each part. Choices are kept, except where the tone changes every week. */
export function useMelodies(day: string, mode: Mode): Melodies {
  const [choices, setChoices] = useState(saved);
  useEffect(() => setChoices(saved()), [day, mode]);

  const choose = (part: string, name: string) => {
    setChoices({ ...choices, [part]: name });
    if (hasTones(part)) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), [part]: name })); } catch { /* applies until the app closes */ }
  };
  const chosen = (part: string, date: string | null) =>
    melodyFor(part, choices[part], date ? ordinaryTone(date) : undefined);

  return {
    chosen,
    picker: (part, date) => parts[part]!.length > 1 && (
      <label class="melody">Melody
        <select value={chosen(part, date).name} onChange={(e) => choose(part, e.currentTarget.value)}>
          {parts[part]!.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
        </select>
      </label>
    ),
  };
}
