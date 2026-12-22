import { Link } from 'react-router';
import { useData } from '../app/data';
import { newestFirst, type LogEntry } from '../app/log';
import { bagTitle, clock, DRAWDOWN, DRINK, tasteWords } from '../app/words';
import { localDate, longDate } from '../lib/dates';
import { Icon } from '../ui/Icon';
import { Page } from '../ui/bits';

export function History() {
  const { shots, brews, beans, roasters } = useData();
  const days = new Map<string, LogEntry[]>();
  for (const e of newestFirst(shots, brews)) {
    const day = localDate(new Date(e.timestamp));
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return (
    <Page title="History">
      {days.size === 0 && <section className="empty"><h2>Nothing logged yet</h2><p>Every shot and brew you log shows up here, newest first.</p><Link className="button primary" to="/">Go to Today</Link></section>}
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className="list-head">{longDate(day)}</h2>
          <LogList entries={list} title={(e) => bagTitle(beans.get(e.bean_id), roasters)} />
        </section>
      ))}
    </Page>
  );
}

// Shots and brews in one list. The icon says which, and so do the words behind it.
export function LogList({ entries, title }: { entries: LogEntry[]; title: (e: LogEntry) => string }) {
  return <ul className="list">{entries.map((e) => <li key={e.id}><LogRow entry={e} title={title(e)} /></li>)}</ul>;
}

function LogRow({ entry: e, title }: { entry: LogEntry; title: string }) {
  const [kind, to, what, note] = 'yield_g' in e
    ? ['espresso' as const, `/shots/${e.id}`, `${e.dose_g} g in, ${e.yield_g} g out, ${e.time_s} s, grind ${e.grind_setting}`, e.drink_type !== 'straight' && DRINK[e.drink_type]]
    : ['filter' as const, `/brews/${e.id}`, `${e.dose_g} g to ${e.water_g} g, ${e.total_time_s === null ? 'not timed' : clock(e.total_time_s)}, grind ${e.grind_setting}`, e.drawdown !== 'normal' && `Drained: ${DRAWDOWN[e.drawdown].toLowerCase()}`];
  return (
    <Link to={to}>
      <Icon name={kind} />
      <span className="row-main">
        <strong><span className="visually-hidden">{kind === 'espresso' ? 'Espresso' : 'Filter'}: </span>{title}</strong>
        <span>{what}</span>
        <span className="row-note">{tasteWords(e.taste)}{note && `. ${note}`}</span>
      </span>
      <Icon name="next" />
    </Link>
  );
}
