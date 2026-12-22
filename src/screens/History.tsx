import { Link } from 'react-router';
import { bagTitle, useData } from '../app/data';
import { DRINK, tasteWords } from '../app/words';
import { localDate, longDate } from '../lib/dates';
import type { Shot } from '../storage/types';
import { Icon } from '../ui/Icon';
import { Page } from '../ui/bits';

export function History() {
  const { shots, beans, roasters } = useData();
  const days = new Map<string, Shot[]>();
  for (const s of [...shots].reverse()) {
    const day = localDate(new Date(s.timestamp));
    days.set(day, [...(days.get(day) ?? []), s]);
  }
  return (
    <Page title="History">
      {shots.length === 0 && <section className="empty"><h2>No shots yet</h2><p>Every shot you log shows up here, newest first.</p><Link className="button primary" to="/">Go to Today</Link></section>}
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className="list-head">{longDate(day)}</h2>
          <ul className="list">
            {list.map((s) => <li key={s.id}><ShotRow shot={s} title={bagTitle(beans.get(s.bean_id), roasters)} /></li>)}
          </ul>
        </section>
      ))}
    </Page>
  );
}

export function ShotRow({ shot: s, title }: { shot: Shot; title: string }) {
  return (
    <Link to={`/shots/${s.id}`}>
      <span className="row-main">
        <strong>{title}</strong>
        <span>{s.dose_g} g in, {s.yield_g} g out, {s.time_s} s, grind {s.grind_setting}</span>
        <span className="row-note">{tasteWords(s.taste)}{s.drink_type !== 'straight' && `. ${DRINK[s.drink_type]}`}</span>
      </span>
      <Icon name="next" />
    </Link>
  );
}
