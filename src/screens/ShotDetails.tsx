import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useNavigationType, useParams } from 'react-router';
import { deleteShot, saveAnchor } from '../app/actions';
import { beanLook } from '../app/beanLook';
import { useData } from '../app/data';
import { activeAnchor, anchorCandidate, anchorTooFar, currentLog, logOf } from '../app/learning';
import { putBack } from '../app/picks';
import { fitBasket } from '../app/plan';
import { bagFor } from '../app/repeat';
import { shareEntry } from '../app/share';
import { bagNames, bagTitle, dial, DRINK, FEED, FLUSH, range, sentence, TASTED_IN, tasteLine, timeOfDay } from '../app/words';
import { longDate, localDate } from '../lib/dates';
import { basketRating } from '../storage/bags';
import { db } from '../storage/db';
import { recipeName, stateDegrees, type Suggestion } from '../engine';
import type { Shot } from '../storage/types';
import { AnchorCard } from '../ui/AnchorCard';
import { BeanMark } from '../ui/BeanMark';
import { Banner, Fact, Heading, Page } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { Compare } from '../ui/Compare';
import { DialRing } from '../ui/DialRing';
import { Icon } from '../ui/Icon';
import { NextSettings } from '../ui/NextSettings';
import { Receipt } from '../ui/Receipt';
import { grindUp } from '../ui/scatter';
import { ShareButton } from '../ui/ShareButton';
import { TasteTable } from '../ui/TasteHelp';

// One shot, and what to change after it. Opens right after saving a shot, and
// from History.
export function ShotDetails() {
  const { id } = useParams();
  const data = useData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const shot = data.shots.find((s) => s.id === id);
  const bean = shot && data.beans.get(shot.bean_id);
  // Right after saving, the shared data can be a moment behind the database, so
  // only leave once the database itself says there is no such shot.
  const inDb = useLiveQuery(async () => (id && (await db.shots.get(id))) || null, [id]);
  if (!shot || !bean) return inDb === null ? <Navigate to="/history" replace /> : null;
  // The shots this one belongs with: same bag, same feeding, no re-anchor in
  // between. Only the last of today's has a next shot.
  const { shots: together, suggestions } = logOf(data.log, shot);
  const at = together.findIndex((s) => s.id === shot.id);
  const suggestion = suggestions[at];
  const isLast = currentLog(data.log, shot.bag_id).shots.at(-1)?.id === shot.id;
  const anchor = activeAnchor(data.log, shot.feed_method);
  const offer = !anchor && anchorCandidate(data.log, shot.feed_method)?.id === shot.id;
  const tooFar = !anchor && isLast ? anchorTooFar(data.log, shot) : null;
  const teaches = data.log.weights.get(shot.id);
  const look = beanLook(bean);
  const again = bagFor(shot, data.log); // an open bag to repeat it with
  const recipe = bean.recipes?.find((r) => r.id === shot.recipe_id);

  async function remove(card: HTMLElement) {
    if (!window.confirm(`Delete this shot? This can't be undone.${anchor?.shot_id === shot!.id ? ' It\'s your grinder anchor, so the anchor goes too.' : ''}`)) return;
    grindUp(card);
    await deleteShot(shot!, data);
    navigate('/history', { replace: true });
  }

  return (
    <Page title={isLast ? 'Next shot' : 'Shot'} under={bagTitle(bean, data.roasters)} picture={<CoffeePicture look={look} fly={`log:${shot.id} bag:${shot.bag_id}`} />} to={`/bags/${shot.bag_id}`} look={look} back={true}>
      <SuggestionCard suggestion={suggestion} shot={shot} basket={isLast ? fitBasket(suggestion, basketRating(data.settings)) : null} isLast={isLast} before={suggestions.slice(0, at).some((x) => x.kind === 'dialed') ? [] : together.slice(0, at)} />
      {offer && <AnchorCard shot={shot} data={data} asks={false} />}
      {tooFar && (
        <Banner>
          <strong>Right for this bag, but not a starting point for others.</strong>
          <span>It ran much {tooFar.pace} than the usual {sentence(range(tooFar.usual, 's'))}. Your grinder's anchor should come from a balanced shot closer to that, and the app asks when you pull one.</span>
        </Banner>
      )}
      {anchor?.shot_id === shot.id && <Banner><strong>This is your grinder anchor.</strong><span>New coffees start from {dial(anchor.setting)}. <Link to="/settings">See your anchors</Link></span></Banner>}
      <Receipt>
        <section className="card">
          <Heading icon="espresso">This shot</Heading>
          <p className="subtitle">{longDate(localDate(new Date(shot.timestamp)))}, {timeOfDay(shot.timestamp)}</p>
          <dl className="facts">
            <Fact icon="basket" name="In and out">{sentence(`${shot.dose_g} g in, ${shot.yield_g} g out`)}</Fact>
            <Fact icon="stopwatch" name="Time">{sentence(`${shot.time_s} s${shot.timer_source === 'first_drip' ? ' from the first drip' : ''}${shot.first_drip_s === null ? '' : `, first drip at ${shot.first_drip_s} s`}. The window for this yield is ${range(suggestion.time_window_s, 's')}`)}</Fact>
            <Fact icon="grinder" name="Grind">{sentence(`${dial(shot.grind_setting)}${shot.grind_rpm === undefined ? '' : ` at ${shot.grind_rpm} RPM`}, ${FEED[shot.feed_method].toLowerCase()}`)}</Fact>
            <Fact icon="machine" name="Machine">Preset {shot.tca_preset}, flush level {FLUSH[shot.flush_level].toLowerCase()}</Fact>
            <Fact icon="cup" name="Drink">{DRINK[shot.drink_type]}</Fact>
            {recipe && <Fact icon="book" name="Recipe">{recipeName(recipe)}</Fact>}
            <Fact icon="spoon" name="Taste">{tasteLine(shot.taste)}{shot.taste?.tasted_in && ` (${TASTED_IN[shot.taste.tasted_in].toLowerCase()})`}</Fact>
            {teaches?.why && <Fact icon="learn" name="Learning">{teaches.why}</Fact>}
            {shot.notes && <Fact icon="note" name="Notes">{shot.notes}</Fact>}
          </dl>
          <div className="buttons">
            <ShareButton what="this shot" text={() => shareEntry(shot, { bean, roasters: data.roasters }, data.rules)} />
            <Link className="button" to={`/shots/${shot.id}/edit`}>Edit</Link>
            <button type="button" className="button danger" onClick={(e) => void remove(e.currentTarget.closest<HTMLElement>('.card')!)}>Delete</button>
          </div>
        </section>
      </Receipt>
      <Compare key={shot.id} entry={shot} data={data} />
      {(isLast || offer) && (
        <div className="action-bar">
          <Link className={offer ? 'button' : 'button primary'} to="/">{offer ? 'Not now' : suggestion.kind === 'dialed' ? 'Done' : 'See the next recipe'}</Link>
          {offer && <button type="button" className="button primary" disabled={saving} onClick={() => { setSaving(true); void saveAnchor(shot, data); }}>Save as my anchor</button>}
        </div>
      )}
      {!isLast && !offer && again && (
        <div className="action-bar">
          <button type="button" className="button primary" onClick={() => { putBack(shot, again, data); navigate('/'); }}><Icon name="dial" />Use again</button>
        </div>
      )}
    </Page>
  );
}

// before: the shots it took to get here, for the first one that is dialed in.
function SuggestionCard({ suggestion: s, shot, basket, isLast, before }: { suggestion: Suggestion; shot: Shot; basket: ReturnType<typeof fitBasket>; isLast: boolean; before: Shot[] }) {
  const next = basket?.plan ?? s.next;
  const changed = basket ? 'dose' : s.variable;
  const dialed = s.kind === 'dialed';
  const justSaved = useNavigationType() === 'REPLACE'; // the form takes itself out of the way like that
  type Heat = Pick<Shot, 'tca_preset' | 'flush_level'>;
  const degrees = (p: Heat) => stateDegrees({ preset: p.tca_preset, level: p.flush_level });
  const heat = (p: Heat) => `preset\u00a0${p.tca_preset}, ${FLUSH[p.flush_level].toLowerCase()} flush`;
  const settings = {
    grind: { now: dial(next.grind_setting), was: dial(shot.grind_setting), words: `grind ${dial(next.grind_setting)}` },
    dose: { now: `${next.dose_g.toFixed(1)} g`, was: `${shot.dose_g.toFixed(1)} g`, words: `${next.dose_g.toFixed(1)}\u00a0g in`, more: next.dose_g > shot.dose_g },
    yield: { now: `${next.yield_g} g`, was: `${shot.yield_g} g`, words: `${next.yield_g}\u00a0g out`, more: next.yield_g > shot.yield_g },
    temperature: {
      now: next.tca_preset === shot.tca_preset ? `${FLUSH[next.flush_level]} flush` : `Preset ${next.tca_preset}`,
      was: next.tca_preset === shot.tca_preset ? FLUSH[shot.flush_level].toLowerCase() : heat(shot),
      words: heat(next),
      more: degrees(next) > degrees(shot),
    },
  };
  return (
    <article className={`card suggestion ${s.kind}`}>
      {dialed && <BeanMark joins={justSaved} />}
      <h2>{sentence(s.title)}</h2>
      <p className="reason">{sentence(s.reason)}</p>
      {isLast && (
        <NextSettings settings={settings} changed={dialed ? null : changed} show={dialed ? 'grind' : changed}>
          {(dialed || changed === 'grind') && <DialRing value={next.grind_setting} earlier={(dialed ? before : [shot]).map((b) => b.grind_setting)} />}
        </NextSettings>
      )}
      <p>{!dialed ? sentence(s.explain) : `${before.length > 0 ? `It took ${before.length + 1} shots. ` : ''}Saved for this bag. Repeat it, whatever the time was.`}</p>
      {s.roast_defect_suspected && <Banner tone="warn">The green taste didn't fade with more extraction, so it's probably the roast. Stop chasing it with the grinder.</Banner>}
      {s.taste_unreliable && (
        <Banner tone="warn">
          <strong>Sour and bitter changed places.</strong>
          <span>A grind change this small rarely does that, so one of the two tastes may be off. The first one is the likelier mistake.</span>
          <details className="help"><summary>Sour or bitter?</summary><TasteTable /></details>
          <Link className="button small" to="/settings/taste">Do the taste check</Link>
        </Banner>
      )}
      {basket && <Banner tone="warn"><strong>{basket.title} first.</strong><span>{sentence(basket.why)}</span></Banner>}
      {s.checks.length > 0 && <><h3>Check first</h3><ul>{s.checks.map((c) => <li key={c}>{sentence(c)}</li>)}</ul></>}
      {s.checklist.length > 0 && <><h3>Puck prep checklist</h3><ul>{s.checklist.map((c) => <li key={c}>{sentence(c)}</li>)}</ul></>}
      {s.note && <p className="hint">{sentence(s.note)}</p>}
    </article>
  );
}
