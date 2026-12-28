import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { calendar, displayRef, format } from './calendar';
import { dateFor, isShown, liturgy, modeOf, type Item, type Mode } from './liturgy';
import { propers, propersFor } from './propers';
import { Chevron, Mosaic } from './ui';

const SIZES = [19, 21, 23, 25, 27, 29, 31];
const SIZE_KEY = 'reading-size';

function savedSize(): number {
  try {
    const n = Number(localStorage.getItem(SIZE_KEY));
    return SIZES.includes(n) ? n : 23;
  } catch {
    return 23; // storage can be blocked
  }
}

function Line({ item, date, today }: { item: Item; date: string | null; today: string }) {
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
        </Fragment>
      ))}</>;
    case 'reading': {
      const ref = date && calendar[date]?.readings[item.text];
      if (!ref) return null;
      const day = date === today ? 'Today' : format(date, { weekday: 'long' });
      return <a class="reading-link" href={date === today ? '#/' : `#/day/${date}`}>{day}'s {item.text}: {displayRef(ref)}</a>;
    }
  }
}

export function LiturgyScreen({ date: base, today }: { date: string; today: string }) {
  const [mode, setMode] = useState<Mode>(() => modeOf(base));
  const [size, setSize] = useState(savedSize);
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
      <main class="reading">
        {liturgy.sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
            <h2 id={`${s.id}-title`}>{s.title}</h2>
            {s.items.map((item, i) => isShown(item, mode, date) && <Line key={i} item={item} date={date} today={today} />)}
          </section>
        ))}
        <p class="source">{liturgy.source}.</p>
        <p class="source">{propers.source}.</p>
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
