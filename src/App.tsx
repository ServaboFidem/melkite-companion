import { useEffect, useState } from 'preact/hooks';
import { isoToday } from './calendar';
import { CalendarScreen } from './CalendarScreen';
import { DayScreen } from './DayScreen';
import { LiturgyScreen } from './LiturgyScreen';
import { liturgyDate } from './liturgy';
import { TabBar, type Tab } from './ui';
import { ParishesScreen, PrayersScreen } from './PendingScreens';

export type Route =
  | { tab: 'today' }
  | { tab: 'calendar'; date?: string; view: 'month' | 'day' }
  | { tab: 'prayers'; service?: 'divine-liturgy' }
  | { tab: 'parishes' };

export function parseRoute(hash: string): Route {
  const [name, date] = hash.replace(/^#\/?/, '').split('/');
  const valid = date && /^\d{4}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined;
  if (name === 'calendar') return { tab: 'calendar', view: 'month', date: valid };
  if (name === 'day' && valid) return { tab: 'calendar', view: 'day', date: valid };
  if (name === 'prayers') return date === 'divine-liturgy' ? { tab: name, service: date } : { tab: name };
  if (name === 'parishes') return { tab: name };
  return { tab: 'today' };
}

/** Moves on at midnight and when a sleeping phone wakes on a new day. */
function useDate(read: () => string): string {
  const [date, setDate] = useState(read);
  useEffect(() => {
    const check = () => setDate(read());
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return date;
}

export function App() {
  const today = useDate(isoToday);
  const liturgyDay = useDate(liturgyDate);
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const go = () => {
      setRoute(parseRoute(location.hash));
      scrollTo(0, 0);
    };
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, []);

  if (route.tab === 'prayers' && route.service) return <LiturgyScreen date={liturgyDay} today={today} />;

  return (
    <>
      {route.tab === 'today' && <DayScreen date={today} isToday />}
      {route.tab === 'calendar' && route.view === 'day' && <DayScreen date={route.date!} isToday={route.date === today} back />}
      {route.tab === 'calendar' && route.view === 'month' && <CalendarScreen today={today} selected={route.date ?? today} />}
      {route.tab === 'prayers' && <PrayersScreen />}
      {route.tab === 'parishes' && <ParishesScreen />}
      <TabBar current={route.tab satisfies Tab} />
    </>
  );
}
