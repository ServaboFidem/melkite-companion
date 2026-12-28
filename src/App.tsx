import { useEffect, useState } from 'preact/hooks';
import { isoToday } from './calendar';
import { CalendarScreen } from './CalendarScreen';
import { DayScreen } from './DayScreen';
import { TabBar, type Tab } from './ui';
import { ParishesScreen, PrayersScreen } from './PendingScreens';

export type Route =
  | { tab: 'today' }
  | { tab: 'calendar'; date?: string; view: 'month' | 'day' }
  | { tab: 'prayers' }
  | { tab: 'parishes' };

export function parseRoute(hash: string): Route {
  const [name, date] = hash.replace(/^#\/?/, '').split('/');
  const valid = date && /^\d{4}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : undefined;
  if (name === 'calendar') return { tab: 'calendar', view: 'month', date: valid };
  if (name === 'day' && valid) return { tab: 'calendar', view: 'day', date: valid };
  if (name === 'prayers' || name === 'parishes') return { tab: name };
  return { tab: 'today' };
}

/** Moves on at midnight and when a sleeping phone wakes on a new day. */
function useToday(): string {
  const [today, setToday] = useState(() => isoToday());
  useEffect(() => {
    const check = () => setToday(isoToday());
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

export function App() {
  const today = useToday();
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const go = () => {
      setRoute(parseRoute(location.hash));
      scrollTo(0, 0);
    };
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, []);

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
