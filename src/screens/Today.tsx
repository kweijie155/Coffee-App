import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useData, useNow, useStored, useUndo, type Data } from '../app/data';
import { showOnScreen } from '../app/device';
import { grindLimits, ownGrind, withOwnGrind, type OwnGrinds } from '../app/grind';
import { activeAnchor, anchorCandidate, recipeFor, type BagLearning } from '../app/learning';
import { nextShot } from '../app/plan';
import { sessionState } from '../app/session';
import { monthsSince } from '../app/setup';
import { droppedDraft, isTiming, isUnsaved, readDraft, saveDraft } from '../app/shotDraft';
import { bagNames, bagTitle, DRINK, FEED, flushBrief, PROCESS_SHORT, range, ROAST } from '../app/words';
import { DRINK_TYPES, defaultRules, flushPlan, nextMoves, type DrinkType, type Recommendation } from '../engine';
import { backupReminder } from '../storage/backup';
import { basketRating } from '../storage/bags';
import { shortDate } from '../lib/dates';
import { db, logEvent } from '../storage/db';
import type { Bag, Bean } from '../storage/types';
import { exportNow } from './exportNow';
import { Banner, Choice, Stat, UndoStrip } from '../ui/bits';
import { GrindDial } from '../ui/GrindDial';
import { Icon } from '../ui/Icon';
import { RecipeDetails } from '../ui/RecipeDetails';

export function Today() {
  const data = useData();
  const [bagId, setBagId] = useStored<string | null>('bag', null);
  const [mode, setMode] = useStored<'espresso' | 'filter'>('mode', 'espresso');
  const now = useNow(15_000);
  const open = [...data.bags.filter((b) => b.status === 'active'), ...data.bags.filter((b) => b.status === 'frozen')];
  const bag = open.find((b) => b.id === bagId) ?? open[0];
  const bean = bag && data.beans.get(bag.bean_id);

  if (!bag || !bean) {
    return (
      <main className="page">
        <header className="page-head"><h1>Today</h1></header>
        <section className="empty">
          <h2>No open bags</h2>
          <p>Add the coffee you're using and you'll get an espresso recipe and a filter recipe for it.</p>
          <Link className="button primary" to="/bags/new">Add a bag</Link>
        </section>
      </main>
    );
  }

  const { rec, learning } = recipeFor(data.log, bag, bean, now);
  const title = (b: Bag) => bagTitle(data.beans.get(b.bean_id), data.roasters);
  // Two bags of the same coffee are told apart by their roast dates.
  const name = (b: Bag) =>
    title(b) + (open.some((o) => o !== b && title(o) === title(b)) ? `, roasted ${shortDate(b.roast_date)}` : '') + (b.status === 'frozen' ? ' (in freezer)' : '');
  const days = rec.days_off_roast ?? 0;
  const { coffee, roaster } = bagNames(bean, data.roasters);
  return (
    <main className="page today">
      <header className="bag-head">
        <h1 className="visually-hidden">Today</h1>
        {/* The phone's own menu lies over the name, which can then use two lines. */}
        <div className="bag-pick">
          <select aria-label="Bag" value={bag.id} onChange={(e) => setBagId(e.target.value)}>
            {open.map((b) => <option key={b.id} value={b.id}>{name(b)}</option>)}
          </select>
          <strong aria-hidden="true">{coffee}</strong>
          <Icon name="down" />
        </div>
        <p>{roaster && `${roaster}. `}{ROAST[bean.roast_class_resolved]}, {PROCESS_SHORT[bean.process_normalised].toLowerCase()}, {days} {days === 1 ? 'day' : 'days'} off roast{bag.status === 'frozen' && ', in the freezer'}</p>
      </header>
      <UnfinishedShot data={data} />
      <Choice label="Recipe" hideLabel value={mode} onChange={setMode} options={[{ value: 'espresso', label: 'Espresso' }, { value: 'filter', label: 'Filter' }]} />
      {mode === 'espresso'
        ? <EspressoToday key={bag.id} data={data} bag={bag} bean={bean} rec={rec} learning={learning} now={now} />
        : <FilterToday key={bag.id} data={data} bag={bag} rec={rec} bean={bean} />}
      <TasteNote data={data} now={now} />
      <BackupNote data={data} now={now} />
    </main>
  );
}

// The dial on the card: the recipe's setting until K slides it to another.
function useGrind(key: string, recipe: number, lastShotId: string | null) {
  const [own, setOwn] = useStored<OwnGrinds>('grind', {});
  const grind = ownGrind(own, key, lastShotId) ?? recipe;
  return { grind, setGrind: (v: number) => setOwn(withOwnGrind(own, key, v, recipe, lastShotId)) };
}

function EspressoToday({ data, bag, bean, rec, learning, now }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; learning: BagLearning; now: Date }) {
  const navigate = useNavigate();
  const [drink, setDrink] = useStored<DrinkType>('drink', 'straight');
  const [details, setDetails] = useState(false);
  const session = sessionState(data.shots, data.events, now);
  const next = nextShot(rec, learning, drink, bean.roast_class_resolved, session.warmupMinutes, data.settings.chirp_point, basketRating(data.settings));
  const { plan, after, drink: target } = next;
  const flush = flushPlan(plan.flush_level, session);
  const moves = nextMoves(next.time_window_s);
  const last = learning.log.shots.at(-1);
  const { grind, setGrind } = useGrind(`${bag.id} espresso`, plan.grind_setting, last?.id ?? null);
  const { anchor, learned } = learning;
  const { feed_method, grind_rpm } = rec.espresso;
  const anchorRpm = anchor?.context.rpm ?? null;
  const [undo, setUndo] = useUndo(() => {
    const shot = droppedDraft();
    return shot && { text: 'Shot cancelled.', run: () => { saveDraft(shot); navigate('/timer'); } };
  });

  async function switchMachine() {
    const on = session.warmupMinutes !== null;
    const id = await logEvent(on ? 'machine_off' : 'machine_on');
    setUndo(on ? { text: 'Machine off.', run: () => void db.events.delete(id) } : null);
  }

  function pull() {
    saveDraft({
      bag_id: bag.id, drink, plan, grind_setting: grind, yield_range_g: next.yield_range_g, time_window_s: next.time_window_s,
      recommendation: rec, lever_up_at: null, time_s: null, first_drip_s: null,
    });
    navigate('/timer');
  }

  return (
    <>
      <Machine session={session} onTap={() => void switchMachine()} />
      <article className="card recipe" aria-label="Espresso recipe">
        {after && last && (
          <Link className={`next-move ${after.kind}`} to={`/shots/${last.id}`}>
            <strong>{next.headline}</strong>
            <span>{next.drift ?? after.reason} See why</span>
          </Link>
        )}
        <div className="grind-head"><span className="grind-label">Grinder dial</span><Notes tags={[rec.rest_warning && 'fresh', isLowConfidence(rec) && 'guess', rec.espresso.uncalibrated && 'uncalibrated']} /></div>
        <GrindDial value={grind} recipe={plan.grind_setting} previous={last?.grind_setting} limits={grindLimits(data.settings.chirp_point)} onChange={setGrind} />
        <dl className="stats four">
          <Stat label="Dose" value={`${plan.dose_g.toFixed(1)} g`} />
          <Stat label="Yield" value={`${plan.yield_g} g`} note={range(next.yield_range_g, 'g')} />
          <Stat label="Time" value={range(next.time_window_s, 's')} />
          <Stat label="TCA preset" value={String(plan.tca_preset)} />
        </dl>
        <section className="flush">
          <p><strong>{flushBrief(plan.flush_level, flush.title)}</strong></p>
          <p className="hint">{flush.instruction} {flush.why}</p>
          {next.note && <p>{next.note}</p>}
        </section>
        <div className="drink">
          <label htmlFor="drink">Drink</label>
          <select id="drink" value={drink} onChange={(e) => setDrink(e.target.value as DrinkType)}>
            {DRINK_TYPES.map((d) => <option key={d} value={d}>{DRINK[d]}</option>)}
          </select>
        </div>
        {target && (
          <p className="drink-note">
            Usual shot for this drink: {range(target.yield_range_g, 'g')}.
            {target.milk_g && target.milk_temp_c && ` Steam ${range(target.milk_g, 'g')} of milk to ${range(target.milk_temp_c, '°C')}.`}
            {target.ice_g && ` Pull it onto ${range(target.ice_g, 'g')} of ice`}
            {target.cold_milk_g && `, then add ${range(target.cold_milk_g, 'g')} of cold milk.`}
            {target.cold_water_g && ` with ${range(target.cold_water_g, 'g')} of cold water.`}
            {target.warning && <> <strong>{target.warning}</strong></>}
          </p>
        )}
        <dl className="facts">
          <div><dt>Feeding</dt><dd>{FEED[feed_method]}</dd></div>
          <div><dt>Grinder RPM</dt><dd>{grind_rpm ?? <>Not set. <Link to="/settings">Add yours</Link></>}{grind_rpm !== null && anchorRpm !== null && anchorRpm !== grind_rpm && `. Your anchor was set at ${anchorRpm}, so expect to adjust`}</dd></div>
        </dl>
        <ul className="moves"><li>{moves.if_fast}</li><li>{moves.if_slow}</li><li>1 step is {defaultRules.gear.grinder.dial.step_unit} on your grinder's dial.</li></ul>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {rec.rest_warning && <Banner tone="warn" id="note-fresh"><strong>Still fresh.</strong> {rec.rest_warning}. Expect gassy, uneven shots.</Banner>}
      {!after && learned.grind_offset?.source === 'similar_coffee' && <Banner><strong>Starts from a coffee you know.</strong> The grind comes {learned.grind_offset.from}.</Banner>}
      {rec.espresso.uncalibrated && <Uncalibrated data={data} started={after !== null} />}
      <LowConfidence rec={rec} />
      {rec.espresso.dose_note && <Banner><strong>Basket size unknown.</strong> Using {plan.dose_g.toFixed(1)} g. <Link to="/settings/basket">Enter the size or do the coin test</Link>.</Banner>}
      <div className="action-bar">
        {undo && <UndoStrip undo={undo} onDone={() => setUndo(null)} />}
        <button type="button" className="button primary" onClick={pull}>Pull shot</button>
      </div>
      <RecipeDetails recipe="espresso" rec={rec} bean={bean} data={data} anchor={anchor} open={details} onClose={() => setDetails(false)} changed={after !== null} />
    </>
  );
}

// Warnings to see before pulling the shot. The full text is further down, and a
// tap goes there.
const NOTES = { fresh: 'Still fresh', guess: 'Low confidence', uncalibrated: 'Uncalibrated' };

function Notes({ tags }: { tags: (keyof typeof NOTES | false | null | undefined | '')[] }) {
  const shown = tags.filter((t): t is keyof typeof NOTES => Boolean(t));
  if (shown.length === 0) return null;
  return shown.map((t) => <button key={t} type="button" className="note-tag" onClick={() => showOnScreen(`note-${t}`)}><span>{NOTES[t]}</span></button>);
}

// No anchor for this way of feeding yet, and what to do about it.
function Uncalibrated({ data, started }: { data: Data; started: boolean }) {
  const { log, settings } = data;
  const shot = anchorCandidate(log, settings.feed_method);
  const other = activeAnchor(log, settings.feed_method === 'slow' ? 'dump' : 'slow');
  const before = data.anchors.filter((a) => a.feed_method === settings.feed_method).sort((a, b) => a.created_at.localeCompare(b.created_at)).at(-1);
  if (shot) {
    return (
      <Banner tone="warn" id="note-uncalibrated">
        <strong>Uncalibrated, but you have a balanced shot.</strong>
        <span>Save its setting, {shot.grind_setting}, as your grinder anchor, and new coffees start from it.</span>
        <Link className="button small" to={`/shots/${shot.id}`}>Look at it</Link>
      </Banner>
    );
  }
  return (
    <Banner id="note-uncalibrated">
      <span><strong>Uncalibrated.</strong> {started ? 'The grind follows your shots of this bag, but a new bag still starts from the default setting.' : 'The grind is a starting point, not yet matched to your grinder.'} Once a straight shot tastes balanced, you can save it as your anchor.</span>
      {before && <span>Your earlier anchor, {before.setting}, is from before something changed, so it isn't used any more.</span>}
      {other && <span>Your anchor at {other.setting} is for feeding {FEED[other.feed_method].toLowerCase()}, so it isn't used here.</span>}
    </Banner>
  );
}

// The reference cups were skipped, or it has been a few months (10).
function TasteNote({ data, now }: { data: Data; now: Date }) {
  const done = data.settings.taste_calibration;
  const [hidden, setHidden] = useStored<string | null>('taste-note', null);
  const months = done ? monthsSince(done.at, now) : null;
  const key = done?.at ?? 'never';
  if (hidden === key || (months !== null && months < defaultRules.tasting.reference_cups.repeat_every_months[1])) return null;
  return (
    <Banner>
      <span>{months === null ? 'You haven\'t done the taste check yet.' : `Your last taste check was ${months} months ago.`} It takes {defaultRules.tasting.reference_cups.minutes} minutes, and shows how well you tell sour from bitter.</span>
      <div className="buttons">
        <Link className="button small" to="/settings/taste">Do it now</Link>
        <button type="button" className="button small" onClick={() => setHidden(key)}>Not now</button>
      </div>
    </Banner>
  );
}

// A shot K started but hasn't saved, for example because the phone closed the
// app. Pulling another one would replace it.
function UnfinishedShot({ data }: { data: Data }) {
  const [draft, setDraft] = useState(() => readDraft(data.bags));
  if (!isUnsaved(draft)) return null;
  const timing = isTiming(draft);
  const coffee = bagTitle(data.beans.get(data.bags.find((b) => b.id === draft.bag_id)!.bean_id), data.roasters);
  return (
    <Banner tone="warn">
      <span><strong>Unsaved shot.</strong> {timing ? `The timer is still running for ${coffee}.` : `${coffee}${draft.time_s === null ? '' : `, ${draft.time_s} s`}.`}</span>
      <div className="buttons">
        <Link className="button small" to={timing ? '/timer' : '/shots/new'}>{timing ? 'Back to the timer' : 'Finish logging it'}</Link>
        <button type="button" className="button small" onClick={() => { saveDraft(null); setDraft(null); }}>Discard</button>
      </div>
    </Banner>
  );
}

function Machine({ session, onTap }: { session: ReturnType<typeof sessionState>; onTap: () => void }) {
  const minutes = session.warmupMinutes;
  const on = minutes !== null;
  const wait = defaultRules.esp.tca_mapping.warmup_warning_below_min;
  const cold = on && minutes < wait;
  return (
    <div className={cold ? 'machine cold' : 'machine'}>
      <span>{!on ? 'Tap when you switch it on' : cold ? `On for ${minutes} min, wait until ${wait}` : `On for ${minutes} min, warmed up`}</span>
      <button type="button" className="button small" onClick={onTap}>{on ? 'Machine off' : 'Machine on'}</button>
    </div>
  );
}

function FilterToday({ data, bag, rec, bean }: { data: Data; bag: Bag; rec: Recommendation; bean: Bean }) {
  const [details, setDetails] = useState(false);
  const f = rec.filter;
  const { grind, setGrind } = useGrind(`${bag.id} filter`, f.grind_setting, null);
  const recipe = defaultRules.fil.recipes.find((r) => r.id === f.recipe_id);
  return (
    <>
      <article className="card recipe" aria-label="Filter recipe">
        <h2>{recipe?.name}</h2>
        <div className="grind-head"><span className="grind-label">Grinder dial</span><Notes tags={[isLowConfidence(rec) && 'guess', f.uncalibrated && 'uncalibrated']} /></div>
        <GrindDial value={grind} recipe={f.grind_setting} limits={grindLimits(data.settings.chirp_point)} onChange={setGrind} />
        <dl className="stats">
          <Stat label="Coffee" value={`${f.dose_g} g`} />
          <Stat label="Water" value={`${f.water_g} g`} />
          <Stat label="Temperature" value={`${f.water_temp_c} °C`} />
        </dl>
        <ol className="steps">
          {recipe?.steps?.map((s) => (
            <li key={s.t}>
              <span className="step-time">{s.t}</span>
              <span>
                {s.action[0].toUpperCase() + s.action.slice(1)}
                {s.to_g_range && ` ${range(s.to_g_range, 'g')}`}
                {s.to_g && ` to ${s.to_g} g`}
                {s.note && ` (${s.note})`}
              </span>
            </li>
          ))}
        </ol>
        <dl className="facts">
          <div><dt>Grinder RPM</dt><dd>{f.grind_rpm}</dd></div>
          {f.target_total && <div><dt>Total time</dt><dd>{f.target_total}</dd></div>}
        </dl>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {f.uncalibrated && <Banner id="note-uncalibrated"><strong>Uncalibrated.</strong> The grind is a starting point, not yet matched to your grinder.</Banner>}
      <LowConfidence rec={rec} />
      <p className="hint">Filter brews can't be logged yet, so this recipe doesn't adjust to your taste.</p>
      <RecipeDetails recipe="filter" rec={rec} bean={bean} data={data} open={details} onClose={() => setDetails(false)} />
    </>
  );
}

const isLowConfidence = (rec: Recommendation) => rec.confidence <= defaultRules.esp.low_confidence.roast_confidence_at_or_below;

function LowConfidence({ rec }: { rec: Recommendation }) {
  if (!isLowConfidence(rec)) return null;
  return <Banner id="note-guess"><strong>Low confidence.</strong> You guessed the roast level, so expect to adjust more than usual.</Banner>;
}

function BackupNote({ data, now }: { data: Data; now: Date }) {
  const reminder = backupReminder(data.shots.length, data.backup, now);
  if (!reminder) return null;
  return (
    <Banner>
      <span>{reminder}</span>
      <button type="button" className="button small" onClick={() => void exportNow()}>Save backup</button>
    </Banner>
  );
}
