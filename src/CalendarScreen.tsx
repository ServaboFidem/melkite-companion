import { useEffect, useState } from 'preact/hooks';
import { addMonths, calendar, comingUp, daysInMonth, displayRef, FASTS, firstDate, format, isFeast, lastDate, toneOfWeek, weekday } from './calendar';
import { Chevron, Mosaic, Section } from './ui';

const clamp = (iso: string) => (iso < firstDate ? firstDate : iso > lastDate ? lastDate : iso);

export function CalendarScreen({ today, selected: asked }: { today: string; selected: string }) {
  const [selected, select] = useState(clamp(asked));
  const [month, setMonth] = useState(selected.slice(0, 7));
  useEffect(() => {
    select(clamp(asked));
    setMonth(clamp(asked).slice(0, 7));
  }, [asked]);

  const pick = (iso: string) => {
    select(iso);
    // Keep the choice in the address so Back returns to it.
    history.replaceState(null, '', `#/calendar/${iso}`);
  };
  const turn = (n: number) => {
    const next = addMonths(month, n);
    setMonth(next);
    pick(today.startsWith(next) ? today : `${next}-01`);
  };
  const day = calendar[selected]!;
  const tone = toneOfWeek(selected);
  const note = [tone && `Tone ${tone}`, day.readings.Epistle, day.readings.Gospel, FASTS[day.fast].name]
    .filter((x): x is string => !!x).map(displayRef).join(' · ');

  return (
    <>
      <header class="month-header">
        <button type="button" aria-label="Previous month" disabled={month <= firstDate.slice(0, 7)} onClick={() => turn(-1)}><Chevron left /></button>
        <h1 aria-live="polite">{format(`${month}-01`, { month: 'long', year: 'numeric' })}</h1>
        <button type="button" aria-label="Next month" disabled={month >= lastDate.slice(0, 7)} onClick={() => turn(1)}><Chevron /></button>
      </header>
      <Mosaic />
      <main class="calendar">
        <div class="weekdays" aria-hidden="true">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}</div>
        <div class="grid">
          {Array.from({ length: daysInMonth(month) }, (_, i) => {
            const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
            const d = calendar[iso]!;
            const fasting = d.fast !== 'free';
            const label = [format(iso, { weekday: 'long', month: 'long', day: 'numeric' }), d.title, isFeast(d) && 'feast', fasting && `fast day: ${FASTS[d.fast].name}`].filter(Boolean).join(', ');
            return (
              <button type="button" key={iso} class="day" style={i === 0 ? { gridColumnStart: weekday(iso) + 1 } : undefined}
                aria-label={label} aria-pressed={iso === selected} aria-current={iso === today ? 'date' : undefined} onClick={() => pick(iso)}>
                {i + 1}
                <span class="dots" aria-hidden="true">{isFeast(d) && <i class="dot feast" />}{fasting && <i class="dot fasting" />}</span>
              </button>
            );
          })}
        </div>
        <div class="legend">
          <span><i class="dot feast" />Feast</span><span><i class="dot fasting" />Fast day</span><span><i class="ring" />Today</span>
        </div>
        <a class="card selected" href={`#/day/${selected}`}>
          <span class="caps">{format(selected, { weekday: 'long' })} · {format(selected, { month: 'long', day: 'numeric' })}</span>
          <strong>{day.title}</strong>
          <span>{note}</span>
        </a>
        {comingUp(selected, 3).length > 0 && (
          <Section title="Coming up">
            <ul class="upcoming">
              {comingUp(selected, 3).map((iso) => {
                const d = calendar[iso]!;
                return (
                  <li key={iso}><a href={`#/day/${iso}`}>
                    <b>{format(iso, { month: 'short', day: 'numeric' })}</b>
                    <span>{d.title}{d.fast !== 'free' && ` · ${FASTS[d.fast].name}`}</span>
                  </a></li>
                );
              })}
            </ul>
          </Section>
        )}
      </main>
    </>
  );
}
