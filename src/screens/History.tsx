import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useData, useNow } from '../app/data';
import { lastDays } from '../app/lastDays';
import { newestFirst, type LogEntry } from '../app/log';
import { isBackTap } from '../app/move';
import { scrollArea } from '../app/scroll';
import { dayName, localDate } from '../lib/dates';
import { Page } from '../ui/bits';
import { LastDays } from '../ui/LastDays';
import { LogList } from '../ui/LogList';
import { MonthCard } from '../ui/MonthCard';
import { Notebook } from '../ui/Scenes';

// Years of shots take a moment to draw, so the older ones follow while K scrolls
// towards them. Back from one of them there are as many as before, so the list is
// still where K left it.
const PART = 30;
const shown = new Map<string, number>(); // rows, for each visit
let last = PART;

export function History() {
  const { key } = useLocation();
  const data = useData();
  const { shots, brews, beans, roasters } = data;
  const [rows, setRows] = useState(() => shown.get(key) ?? (isBackTap() ? last : PART));
  const end = useRef<HTMLDivElement>(null);
  const more = rows < shots.length + brews.length;
  useEffect(() => {
    shown.set(key, last = rows);
    if (!more) return;
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setRows(rows + PART); }, { root: scrollArea(), rootMargin: '0px 0px 150%' });
    watch.observe(end.current!);
    return () => watch.disconnect();
  }, [key, rows, more]);
  const now = useNow(60_000);
  const recent = lastDays([...shots, ...brews], now);
  const days = new Map<string, LogEntry[]>();
  for (const e of newestFirst(shots, brews).slice(0, rows)) {
    const day = localDate(new Date(e.timestamp));
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return (
    <Page title="History">
      {days.size === 0 && <section className="empty"><Notebook /><h2>Nothing logged yet</h2><p>Every shot and brew you log shows up here, newest first.</p><Link className="button primary" to="/">Go to Dial in</Link></section>}
      {days.size > 0 && <MonthCard data={data} now={now} />}
      {recent && <LastDays days={recent} />}
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className="list-head">{dayName(day, localDate(now))}</h2>
          <LogList entries={list} beans={beans} roasters={roasters} />
        </section>
      ))}
      <div ref={end} />
    </Page>
  );
}
