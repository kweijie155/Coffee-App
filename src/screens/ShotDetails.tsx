import { useLiveQuery } from 'dexie-react-hooks';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { deleteShot } from '../app/actions';
import { useData } from '../app/data';
import { activeAnchor, anchorCandidate, anchorTooFar, currentLog, logOf } from '../app/learning';
import { fitBasket } from '../app/plan';
import { bagTitle, DRINK, FEED, FLAG, FLUSH, range, TASTED_IN, tasteWords, timeOfDay } from '../app/words';
import { longDate, localDate } from '../lib/dates';
import { basketRating } from '../storage/bags';
import { db } from '../storage/db';
import type { Suggestion } from '../engine';
import type { Shot } from '../storage/types';
import { AnchorCard } from '../ui/AnchorCard';
import { BeanMark } from '../ui/BeanMark';
import { Banner, Page } from '../ui/bits';
import { DialStrip } from '../ui/DialStrip';
import { TasteTable } from '../ui/TasteHelp';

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
  // The shots this one belongs with: same bag, same feeding, no re-anchor in
  // between. Only the last of today's has a next shot.
  const { shots: together, suggestions } = logOf(data.log, shot);
  const suggestion = suggestions[together.findIndex((s) => s.id === shot.id)];
  const isLast = currentLog(data.log, shot.bag_id).shots.at(-1)?.id === shot.id;
  const anchor = activeAnchor(data.log, shot.feed_method);
  const offer = !anchor && anchorCandidate(data.log, shot.feed_method)?.id === shot.id;
  const tooFar = !anchor && isLast ? anchorTooFar(data.log, shot) : null;
  const teaches = data.log.weights.get(shot.id);

  async function remove() {
    if (!window.confirm(`Delete this shot? This can't be undone.${anchor?.shot_id === shot!.id ? ' It\'s your grinder anchor, so the anchor goes too.' : ''}`)) return;
    await deleteShot(shot!, data);
    navigate('/history', { replace: true });
  }

  return (
    <Page title={isLast ? 'Next shot' : 'Shot'} back="/history">
      <SuggestionCard suggestion={suggestion} shot={shot} basket={isLast ? fitBasket(suggestion, basketRating(data.settings)) : null} isLast={isLast} />
      {offer && <AnchorCard shot={shot} data={data} />}
      {tooFar && (
        <Banner>
          <strong>Right for this bag, but not a starting point for others.</strong>
          <span>It ran much {tooFar.pace} than the usual {range(tooFar.usual, 's')}. Your grinder's anchor should come from a balanced shot closer to that, and the app asks when you pull one.</span>
        </Banner>
      )}
      {anchor?.shot_id === shot.id && <Banner><strong>This is your grinder anchor.</strong><span>New coffees start from {anchor.setting}. <Link to="/settings">See your anchors</Link></span></Banner>}
      <section className="card">
        <h2>This shot</h2>
        <p className="subtitle">{bagTitle(bean, data.roasters)}<br />{longDate(localDate(new Date(shot.timestamp)))}, {timeOfDay(shot.timestamp)}</p>
        <dl className="facts">
          <div><dt>In and out</dt><dd>{shot.dose_g} g in, {shot.yield_g} g out</dd></div>
          <div><dt>Time</dt><dd>{shot.time_s} s{shot.timer_source === 'first_drip' && ' from the first drip'}{shot.first_drip_s !== null && `, first drip at ${shot.first_drip_s} s`}. The window for this yield is {range(suggestion.time_window_s, 's')}</dd></div>
          <div><dt>Grind</dt><dd>{shot.grind_setting}{shot.grind_rpm !== undefined && ` at ${shot.grind_rpm} RPM`}, {FEED[shot.feed_method].toLowerCase()}</dd></div>
          <div><dt>Machine</dt><dd>Preset {shot.tca_preset}, flush level {FLUSH[shot.flush_level].toLowerCase()}</dd></div>
          <div><dt>Drink</dt><dd>{DRINK[shot.drink_type]}</dd></div>
          <div><dt>Taste</dt><dd>{tasteWords(shot.taste)}{shot.taste?.flags?.length ? `. ${shot.taste.flags.map((f) => FLAG[f]).join(', ')}` : ''}{shot.taste?.tasted_in && ` (${TASTED_IN[shot.taste.tasted_in].toLowerCase()})`}</dd></div>
          {teaches?.why && <div><dt>Learning</dt><dd>{teaches.why}</dd></div>}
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

function SuggestionCard({ suggestion: s, shot, basket, isLast }: { suggestion: Suggestion; shot: Shot; basket: ReturnType<typeof fitBasket>; isLast: boolean }) {
  const next = basket?.plan ?? s.next;
  const changed = basket ? 'dose' : s.variable;
  return (
    <article className={`card suggestion ${s.kind}`}>
      <p className="reason">{s.reason}</p>
      <h2>{s.kind === 'dialed' && <BeanMark />}{s.title}</h2>
      <p>{s.kind === 'dialed' ? 'Repeat these settings. They are saved for this bag, whatever the time was.' : s.explain}</p>
      {s.roast_defect_suspected && <Banner tone="warn">The green taste didn't fade with more extraction, so it's probably the roast. Stop chasing it with the grinder.</Banner>}
      {s.taste_unreliable && (
        <Banner tone="warn">
          <strong>Sour and bitter changed places.</strong>
          <span>A grind change this small rarely does that, so one of the two tastes may be off. The first one is the likelier mistake.</span>
          <details className="help"><summary>Sour or bitter?</summary><TasteTable /></details>
          <Link className="button small" to="/settings/taste">Do the taste check</Link>
        </Banner>
      )}
      {basket && <Banner tone="warn"><strong>{basket.title} first.</strong><span>{basket.why}</span></Banner>}
      {s.checks.length > 0 && <><h3>Check first</h3><ul>{s.checks.map((c) => <li key={c}>{c}</li>)}</ul></>}
      {s.checklist.length > 0 && <><h3>Puck prep checklist</h3><ul>{s.checklist.map((c) => <li key={c}>{c}</li>)}</ul></>}
      {s.note && <p className="hint">{s.note}</p>}
      {isLast && changed === 'grind' && <DialStrip value={next.grind_setting} previous={shot.grind_setting} />}
      {isLast && (
        <dl className="next-settings">
          <div className={changed === 'grind' ? 'changed' : undefined}><dt>Grinder dial</dt><dd>{next.grind_setting.toFixed(2)}{changed === 'grind' && <small>was {shot.grind_setting.toFixed(2)}</small>}</dd></div>
          <div className={changed === 'dose' ? 'changed' : undefined}><dt>Dose</dt><dd>{next.dose_g.toFixed(1)} g</dd></div>
          <div className={changed === 'yield' ? 'changed' : undefined}><dt>Yield</dt><dd>{next.yield_g} g{changed === 'yield' && <small>was {shot.yield_g}</small>}</dd></div>
          <div className={changed === 'temperature' ? 'changed' : undefined}><dt>Preset</dt><dd>{next.tca_preset}<small>{FLUSH[next.flush_level].toLowerCase()} flush level</small></dd></div>
        </dl>
      )}
    </article>
  );
}
