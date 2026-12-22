import { useLiveQuery } from 'dexie-react-hooks';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { bagTitle, useData } from '../app/data';
import { suggestionsFor } from '../app/plan';
import { DRINK, FEED, FLAG, FLUSH, range, TASTED_IN, tasteWords } from '../app/words';
import { longDate, localDate } from '../lib/dates';
import { db } from '../storage/db';
import type { Suggestion } from '../engine';
import type { Shot } from '../storage/types';
import { Banner, Page } from '../ui/bits';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit' });

// One shot, and what to change after it. Opens right after saving a shot, and
// from History.
export function ShotDetails() {
  const { id } = useParams();
  const data = useData();
  const navigate = useNavigate();
  const shot = data.shots.find((s) => s.id === id);
  const bean = shot && data.beans.get(shot.bean_id);
  // Right after saving, the shared data can be a moment behind the database, so
  // only leave once the database itself says there is no such shot.
  const inDb = useLiveQuery(async () => (id && (await db.shots.get(id))) || null, [id]);
  if (!shot || !bean) return inDb === null ? <Navigate to="/history" replace /> : null;
  const ofBag = data.shots.filter((s) => s.bag_id === shot.bag_id);
  const index = ofBag.findIndex((s) => s.id === shot.id);
  const suggestion = suggestionsFor(ofBag, bean, data.settings)[index];
  const isLast = index === ofBag.length - 1;

  async function remove() {
    if (!window.confirm('Delete this shot? This can\'t be undone.')) return;
    await db.transaction('rw', db.shots, db.recommendations, async () => {
      await db.shots.delete(shot!.id);
      await db.recommendations.delete(shot!.recommendation_id);
    });
    navigate('/history', { replace: true });
  }

  return (
    <Page title={isLast ? 'Next shot' : 'Shot'} back="/history">
      <SuggestionCard suggestion={suggestion} shot={shot} isLast={isLast} />
      <section className="card">
        <h2>This shot</h2>
        <p className="subtitle">{bagTitle(bean, data.roasters)}<br />{longDate(localDate(new Date(shot.timestamp)))}, {time(shot.timestamp)}</p>
        <dl className="facts">
          <div><dt>In and out</dt><dd>{shot.dose_g} g in, {shot.yield_g} g out</dd></div>
          <div><dt>Time</dt><dd>{shot.time_s} s{shot.timer_source === 'first_drip' && ' from the first drip'}{shot.first_drip_s !== null && `, first drip at ${shot.first_drip_s} s`}. The window for this yield is {range(suggestion.time_window_s, 's')}</dd></div>
          <div><dt>Grind</dt><dd>{shot.grind_setting}{shot.grind_rpm !== undefined && ` at ${shot.grind_rpm} RPM`}, {FEED[shot.feed_method].toLowerCase()}</dd></div>
          <div><dt>Machine</dt><dd>Preset {shot.tca_preset}, flush level {FLUSH[shot.flush_level].toLowerCase()}</dd></div>
          <div><dt>Drink</dt><dd>{DRINK[shot.drink_type]}</dd></div>
          <div><dt>Taste</dt><dd>{tasteWords(shot.taste)}{shot.taste?.flags?.length ? `. ${shot.taste.flags.map((f) => FLAG[f]).join(', ')}` : ''}{shot.taste?.tasted_in && ` (${TASTED_IN[shot.taste.tasted_in].toLowerCase()})`}</dd></div>
          {shot.notes && <div><dt>Notes</dt><dd>{shot.notes}</dd></div>}
        </dl>
        <div className="buttons">
          <Link className="button" to={`/shots/${shot.id}/edit`}>Edit</Link>
          <button type="button" className="button danger" onClick={() => void remove()}>Delete</button>
        </div>
      </section>
      {isLast && <div className="action-bar"><Link className="button primary" to="/">Back to Today</Link></div>}
    </Page>
  );
}

function SuggestionCard({ suggestion: s, shot, isLast }: { suggestion: Suggestion; shot: Shot; isLast: boolean }) {
  const { next } = s;
  return (
    <article className={`card suggestion ${s.kind}`}>
      <p className="reason">{s.reason}</p>
      <h2>{s.title}</h2>
      <p>{s.kind === 'dialed' ? 'Repeat these settings. They are saved for this bag, whatever the time was.' : s.explain}</p>
      {s.roast_defect_suspected && <Banner tone="warn">The green taste didn't fade with more extraction, so it's probably the roast. Stop chasing it with the grinder.</Banner>}
      {s.checks.length > 0 && <><h3>Check first</h3><ul>{s.checks.map((c) => <li key={c}>{c}</li>)}</ul></>}
      {s.checklist.length > 0 && <><h3>Puck prep checklist</h3><ul>{s.checklist.map((c) => <li key={c}>{c}</li>)}</ul></>}
      {s.note && <p className="hint">{s.note}</p>}
      {isLast && (
        <dl className="next-settings">
          <div className={s.variable === 'grind' ? 'changed' : undefined}><dt>Grind</dt><dd>{next.grind_setting.toFixed(2)}{s.variable === 'grind' && <small>was {shot.grind_setting.toFixed(2)}</small>}</dd></div>
          <div className={s.variable === 'dose' ? 'changed' : undefined}><dt>Dose</dt><dd>{next.dose_g.toFixed(1)} g</dd></div>
          <div className={s.variable === 'yield' ? 'changed' : undefined}><dt>Yield</dt><dd>{next.yield_g} g{s.variable === 'yield' && <small>was {shot.yield_g}</small>}</dd></div>
          <div className={s.variable === 'temperature' ? 'changed' : undefined}><dt>Preset</dt><dd>{next.tca_preset}<small>{FLUSH[next.flush_level].toLowerCase()} flush level</small></dd></div>
        </dl>
      )}
    </article>
  );
}
