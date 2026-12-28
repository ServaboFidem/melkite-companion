import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { calendar, displayRef, format } from './calendar';
import { dateFor, isShown, liturgy, modeOf, type Item, type Mode, type Section } from './liturgy';
import { ScoreImages, useMelodies, type Melodies } from './Scores';
import { hymnScores, melodyMusic, musicSource } from './music';
import { ordinaryTone, propers, propersFor } from './propers';
import { Chevron, Mosaic } from './ui';

const SIZES = [19, 21, 23, 25, 27, 29, 31];
const SIZE_KEY = 'reading-size';
const VIEW_KEY = 'liturgy-view';

function savedSize(): number {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    return SIZES.includes(n) ? n : 23;
  } catch {
    return 23; // storage can be blocked
  }
}

function savedMusic(): boolean {
  try { return localStorage.getItem(VIEW_KEY) === 'music'; } catch { return false; }
}

function Line({ item, date, today, scores }: { item: Item; date: string | null; today: string; scores: (hymn: string | undefined) => string[] }) {
  switch (item.kind) {
    case 'title': return <h3>{item.text}</h3>;
    case 'rubric': return <p class="rubric">{item.text}</p>;
    case 'cue': return <p class="cue"><b>{item.who}</b> {item.text}</p>;
    case 'people': return <p class="people">{item.text}{item.note && <span class="rubric"> ({item.note})</span>}</p>;
    case 'proper':
      return <>{date && propersFor(item.text, date).map((h) => (
        <Fragment key={h.label}>
          <p class="rubric">{h.label}{!h.text && '. The words are not in this app yet.'}</p>
          {h.verse && <p class="cue"><b>Priest</b> {h.verse}</p>}
          {h.text && <p class="people">{h.text}</p>}
          <ScoreImages names={scores(h.score)} label={h.label} text={`${h.verse ?? ''} ${h.text}`} />
        </Fragment>
      ))}</>;
    case 'music':
      return <>
        <h3>{item.text}</h3>
        <p class="rubric">On feasts and special Sundays, the day’s own Prokimenon is sung instead.</p>
      </>;
    case 'reading': {
      const ref = date && calendar[date]?.readings[item.text];
      if (!ref) return null;
      const day = date === today ? 'Today' : format(date, { weekday: 'long' });
      return <a class="reading-link" href={date === today ? '#/' : `#/day/${date}`}>{day}'s {item.text}: {displayRef(ref)}</a>;
    }
  }
}

function SectionItems({ section, mode, date, today, melodies }: { section: Section; mode: Mode; date: string | null; today: string; melodies: Melodies | null }) {
  const items = section.items.filter((i) => isShown(i, mode, date) && (i.kind !== 'music' || (melodies && date && ordinaryTone(date))));
  const text = items.map((i) => i.text).join(' ');
  // Hymns repeat, and a part runs over several lines: show each score, and each choice of melody, once.
  const seen = new Set<string>();
  const first = (key: string) => !seen.has(key) && !!seen.add(key);
  const scores = (hymn: string | undefined) => (melodies && hymn && first(hymn) ? hymnScores[hymn] ?? [] : []);
  return <>{items.map((item) => {
    const line = <Line key={section.items.indexOf(item)} item={item} date={date} today={today} scores={scores} />;
    if (!melodies || !item.music) return line;
    const [part, key] = item.music.split('/') as [string, string];
    const melody = melodies.chosen(part, date);
    const names = melodyMusic(melody, key);
    return (
      <Fragment key={section.items.indexOf(item)}>
        {line}
        {names.length > 0 && first(part) && melodies.picker(part, date)}
        <ScoreImages names={names} label={item.text} text={melody.compare === false || item.kind === 'music' ? undefined : text} />
      </Fragment>
    );
  })}</>;
}

export function LiturgyScreen({ date: base, today }: { date: string; today: string }) {
  const [mode, setMode] = useState<Mode>(() => modeOf(base));
  const [size, setSize] = useState(savedSize);
  const [music, setMusic] = useState(savedMusic);
  const melodies = useMelodies(base, mode);
  const [current, setCurrent] = useState(liturgy.sections[0]!.id);
  const chips = useRef<HTMLElement>(null);
  const date = dateFor(base, mode);

  useEffect(() => setMode(modeOf(base)), [base]);

  const resize = (step: number) => {
    const next = SIZES[SIZES.indexOf(size) + step];
    if (!next) return;
    setSize(next);
    try { localStorage.setItem(SIZE_KEY, String(next)); } catch { /* the size still applies until the app closes */ }
  };

  const show = (withMusic: boolean) => {
    setMusic(withMusic);
    try { localStorage.setItem(VIEW_KEY, withMusic ? 'music' : 'words'); } catch { /* applies until the app closes */ }
  };

  // The current section is the last one whose heading has passed the header.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const passed = liturgy.sections.filter((s) => document.getElementById(s.id)!.getBoundingClientRect().top < 140);
      const last = atEnd && scrollY > 0 ? liturgy.sections[liturgy.sections.length - 1] : passed[passed.length - 1];
      setCurrent((last ?? liturgy.sections[0]!).id);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(update); };
    addEventListener('scroll', onScroll, { passive: true });
    return () => { removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, []);

  useEffect(() => {
    const nav = chips.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-current]');
    if (nav && chip) nav.scrollTo({ left: chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2 });
  }, [current]);

  return (
    <div class="liturgy" style={{ '--reading': `${size / 16}rem` }}>
      <div class="reader-top">
        <header class="reader-header">
          <a href="#/prayers" aria-label="Back to Prayers and Rites"><Chevron left /></a>
          <h1>{liturgy.title}</h1>
          <button type="button" class="smaller" aria-label="Smaller text" disabled={size === SIZES[0]} onClick={() => resize(-1)}>A</button>
          <button type="button" class="larger" aria-label="Larger text" disabled={size === SIZES[SIZES.length - 1]} onClick={() => resize(1)}>A</button>
        </header>
        <Mosaic />
      </div>
      <div class="switch" role="group" aria-label="Which day's parts to show">
        {(['sunday', 'weekday'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'sunday' ? 'Sunday' : 'Weekday'}</button>
        ))}
      </div>
      <div class="switch" role="group" aria-label="Words only, or with music">
        <button type="button" aria-pressed={!music} onClick={() => show(false)}>Words</button>
        <button type="button" aria-pressed={music} onClick={() => show(true)}>Music</button>
      </div>
      <main class="reading">
        {liturgy.sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
            <h2 id={`${s.id}-title`}>{s.title}</h2>
            <SectionItems section={s} mode={mode} date={date} today={today} melodies={music ? melodies : null} />
          </section>
        ))}
        <p class="source">{liturgy.source}.</p>
        <p class="source">{propers.source}.</p>
        {music && <p class="source">{musicSource}.</p>}
      </main>
      <nav class="chips" aria-label="Sections" ref={chips}>
        {liturgy.sections.map((s) => (
          <button key={s.id} type="button" aria-current={s.id === current ? 'true' : undefined}
            onClick={() => document.getElementById(s.id)!.scrollIntoView()}>{s.chip}</button>
        ))}
      </nav>
    </div>
  );
}
