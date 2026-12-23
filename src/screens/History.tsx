import { Link } from 'react-router';
import { useData } from '../app/data';
import { newestFirst, type LogEntry } from '../app/log';
import { bagTitle } from '../app/words';
import { localDate, longDate } from '../lib/dates';
import { Page } from '../ui/bits';
import { LogList } from '../ui/LogList';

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
