import { calendar, displayRef, FASTS, firstDate, format, lastDate, toneOfWeek } from './calendar';
import type { Service } from './types';
import { Chevron, Mosaic, Section } from './ui';

const ORDER: Service[] = ['Epistle', 'Gospel', 'Noon', 'Vespers', 'Orthros'];
const LABELS: Record<Service, string> = {
  Epistle: 'Epistle', Gospel: 'Gospel', Orthros: 'Orthros Gospel', Noon: 'At noon', Vespers: 'At Vespers',
};

export function DayScreen({ date, isToday, back }: { date: string; isToday?: boolean; back?: boolean }) {
  const day = calendar[date];
  const tone = toneOfWeek(date);
  const fast = day && FASTS[day.fast];
  const longDate = format(date, { month: 'long', day: 'numeric', year: 'numeric' });
  return (
    <>
      <header class="day-header">
        {back && <a class="back" href={`#/calendar/${date}`} aria-label="Back to calendar"><Chevron left /></a>}
        <div class="niche">
          <svg aria-hidden="true" width="26" height="36" viewBox="0 0 26 36" fill="none" stroke="#E8CE8C" stroke-width="2.4" stroke-linecap="round"><path d="M13 2v32M8 8h10M3 15h20M8 27l10-5" /></svg>
          <time class="caps" dateTime={date}>{format(date, { weekday: 'long' })} · {longDate}</time>
          <h1>{day?.title ?? 'Not in this calendar'}</h1>
          {day && day.also.length > 0 && <p>{day.also.join(' · ')}</p>}
          {tone && <div class="tone">Tone {tone}</div>}
        </div>
      </header>
      <Mosaic />
      <main>
        {day && fast ? (
          <>
            <Section title={isToday ? "Today's readings" : 'Readings'}>
              <dl class="card readings">
                {ORDER.filter((s) => day.readings[s]).map((s) => (
                  <div key={s}><dt>{LABELS[s]}</dt><dd>{displayRef(day.readings[s]!)}</dd></div>
                ))}
              </dl>
            </Section>
            <Section title="Fasting">
              <div class="card fast">
                <strong>{fast.name}</strong>
                <span>{fast.detail}</span>
              </div>
            </Section>
            <p class="source">Calendar from melkitetypikon.org, with 2027 Sundays corrected from the Diocese of Newton's ordo.</p>
          </>
        ) : (
          <p class="card notice">
            This calendar runs from {format(firstDate, { month: 'long', year: 'numeric' })} to {format(lastDate, { month: 'long', year: 'numeric' })}. Connect to the internet to check for a newer one.
          </p>
        )}
      </main>
    </>
  );
}
