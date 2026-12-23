import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { droppedBrewDraft, isBrewing, isUnsavedBrew, readBrewDraft, saveBrewDraft } from '../app/brewDraft';
import { brewStart, brewSteps } from '../app/brewSteps';
import { comparedWithLast, lastGround, turnAdvice } from '../app/compare';
import { useData, useNow, useStored, useUndo, type Data } from '../app/data';
import { showOnScreen } from '../app/device';
import { filterAnchorCandidate, type FilterLearning } from '../app/filterLearning';
import { grindLimits, ownGrind, withOwnGrind, type OwnGrinds } from '../app/grind';
import { activeAnchor, anchorCandidate, recipeFor, type BagLearning } from '../app/learning';
import { nextBrew, nextShot } from '../app/plan';
import { sessionState } from '../app/session';
import { monthsSince } from '../app/setup';
import { droppedDraft, isTiming, isUnsaved, readDraft, saveDraft } from '../app/shotDraft';
import { bagNames, bagTitle, clock, DRINK, FEED, flushBrief, PAPER, PROCESS_SHORT, range, ROAST } from '../app/words';
import { brewMoves, DRINK_TYPES, defaultRules, flushPlan, nextMoves, totalTimeRange, type DrinkType, type Recommendation } from '../engine';
import { backupReminder } from '../storage/backup';
import { basketRating } from '../storage/bags';
import { shortDate } from '../lib/dates';
import { db, logEvent } from '../storage/db';
import type { Bag, Bean, FilterAnchor } from '../storage/types';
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

  const { rec, learning, filter } = recipeFor(data.log, bag, bean, now);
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
      <Unsaved data={data} />
      <Choice label="Recipe" hideLabel value={mode} onChange={setMode} options={[{ value: 'espresso', label: 'Espresso' }, { value: 'filter', label: 'Filter' }]} />
      {mode === 'espresso'
        ? <EspressoToday key={bag.id} data={data} bag={bag} bean={bean} rec={rec} learning={learning} now={now} />
        : <FilterToday key={bag.id} data={data} bag={bag} bean={bean} rec={rec} learning={filter} now={now} />}
      <TasteNote data={data} now={now} />
      <BackupNote data={data} now={now} />
    </main>
  );
}

// The dial on the card: the recipe's setting until K slides it to another.
function useGrind(key: string, recipe: number, lastId: string | null) {
  const [own, setOwn] = useStored<OwnGrinds>('grind', {});
  const grind = ownGrind(own, key, lastId) ?? recipe;
  return { grind, setGrind: (v: number) => setOwn(withOwnGrind(own, key, v, recipe, lastId)) };
}

// The top of the card: what to do now. On a new bag that is where to begin,
// compared with the last coffee when there is one.
function NextMove({ after, headline, why, to }: { after: { kind: string; reason: string } | null; headline: string | null; why?: string | null; to: string }) {
  if (!after) {
    return (
      <div className="next-move start">
        <strong>{headline ?? 'Start here, then log the taste'}</strong>
        <span>{headline ? why : 'After that, this says finer, coarser or keep it.'}</span>
      </div>
    );
  }
  return (
    <Link className={`next-move ${after.kind}`} to={to}>
      <strong>{headline}</strong>
      <span>{why ?? after.reason} See why</span>
    </Link>
  );
}

// The grinder's setting, and which way to turn the dial from the last thing K
// ground. Leaving it alone is an answer too, so that is said as well.
function Grind({ value, recipe, data, tags, onChange }: { value: number; recipe: number; data: Data; tags: Tag[]; onChange: (v: number) => void }) {
  const from = lastGround(data.log)?.grind_setting ?? null;
  const advice = turnAdvice(from, value);
  return (
    <>
      <div className="grind-head">
        <span className="grind-label">Grinder dial</span>
        {advice && <strong className="grind-advice">{advice}</strong>}
        <Notes tags={tags} />
      </div>
      <GrindDial value={value} recipe={recipe} previous={from ?? undefined} limits={grindLimits(data.settings.chirp_point)} onChange={onChange} />
    </>
  );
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
  const first = after ? null : comparedWithLast(data.log, 'espresso', rec, learned, bag, bean, now);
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
        <NextMove after={after} headline={first?.title ?? next.headline} why={first?.why ?? next.drift} to={`/shots/${last?.id}`} />
        <Grind
          value={grind} recipe={plan.grind_setting} data={data} onChange={setGrind}
          tags={[rec.rest_warning && 'fresh', isLowConfidence(rec) && 'guess', rec.espresso.uncalibrated && 'uncalibrated']}
        />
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
type Tag = keyof typeof NOTES | false | null | undefined | '';

function Notes({ tags }: { tags: Tag[] }) {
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

// A shot or brew K started but hasn't saved, for example because the phone
// closed the app. Starting another one would replace it.
function Unsaved({ data }: { data: Data }) {
  const [shot, setShot] = useState(() => readDraft(data.bags));
  const [brew, setBrew] = useState(() => readBrewDraft(data.bags));
  const coffee = (bagId: string) => bagTitle(data.beans.get(data.bags.find((b) => b.id === bagId)!.bean_id), data.roasters);
  return (
    <>
      {isUnsaved(shot) && (
        <UnsavedBanner what="shot" timing={isTiming(shot)} coffee={coffee(shot.bag_id)} time={shot.time_s && `${shot.time_s} s`} timer="/timer" form="/shots/new" discard={() => { saveDraft(null); setShot(null); }} />
      )}
      {isUnsavedBrew(brew) && (
        <UnsavedBanner what="brew" timing={isBrewing(brew)} coffee={coffee(brew.bag_id)} time={brew.total_time_s && clock(brew.total_time_s)} timer="/brew" form="/brews/new" discard={() => { saveBrewDraft(null); setBrew(null); }} />
      )}
    </>
  );
}

function UnsavedBanner({ what, timing, coffee, time, timer, form, discard }: { what: string; timing: boolean; coffee: string; time: ReactNode; timer: string; form: string; discard: () => void }) {
  return (
    <Banner tone="warn">
      <span><strong>Unsaved {what}.</strong> {timing ? `The timer is still running for ${coffee}.` : <>{coffee}{time && <>, {time}</>}.</>}</span>
      <div className="buttons">
        <Link className="button small" to={timing ? timer : form}>{timing ? 'Back to the timer' : 'Finish logging it'}</Link>
        <button type="button" className="button small" onClick={discard}>Discard</button>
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

function FilterToday({ data, bag, bean, rec, learning, now }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; learning: FilterLearning; now: Date }) {
  const navigate = useNavigate();
  const [details, setDetails] = useState(false);
  const f = rec.filter;
  const { anchor, otherPaper, again, log } = learning;
  const { plan, after, headline, why } = nextBrew(rec, learning);
  const first = headline ? null : comparedWithLast(data.log, 'filter', rec, {}, bag, bean, now);
  const last = log.brews.at(-1);
  const { grind, setGrind } = useGrind(`${bag.id} filter`, plan.grind_setting, last?.id ?? null);
  const recipe = defaultRules.fil.recipes.find((r) => r.id === f.recipe_id);
  const total = totalTimeRange(f.recipe_id, plan);
  const { prepare } = brewStart(f.recipe_id, plan);
  const method = plan.technique && defaultRules.fil.techniques[plan.technique]?.title;
  const anchorRpm = anchor?.context.rpm ?? null;
  const [undo, setUndo] = useUndo(() => {
    const brew = droppedBrewDraft();
    return brew && { text: 'Brew cancelled.', run: () => { saveBrewDraft(brew); navigate('/brew'); } };
  });

  function start() {
    saveBrewDraft({ bag_id: bag.id, recipe_id: f.recipe_id, plan, grind_setting: grind, recommendation: rec, started_at: null, total_time_s: null });
    navigate('/brew');
  }

  return (
    <>
      <article className="card recipe" aria-label="Filter recipe">
        <NextMove after={after} headline={first?.title ?? headline} why={first?.why ?? why} to={`/brews/${last?.id}`} />
        <Grind value={grind} recipe={plan.grind_setting} data={data} onChange={setGrind} tags={[isLowConfidence(rec) && 'guess', f.uncalibrated && 'uncalibrated']} />
        <dl className="stats four">
          <Stat label="Coffee" value={`${plan.dose_g} g`} />
          <Stat label="Water" value={`${plan.water_g} g`} />
          <Stat label="Temperature" value={`${plan.water_temp_c} °C`} />
          {total && <Stat label="Time" value={total.map(clock).join('-')} />}
        </dl>
        <section>
          <h2>{recipe?.name}</h2>
          {method && <p><strong>{method}</strong></p>}
          {prepare && <p className="hint">{prepare}</p>}
        </section>
        <ol className="steps">
          {brewSteps(f.recipe_id, plan).map((s) => <li key={s.at_s}><span className="step-time">{clock(s.at_s)}</span><span>{s.say}</span></li>)}
        </ol>
        <dl className="facts">
          <div><dt>Paper</dt><dd>{PAPER[data.settings.filter_paper]}. <Link to="/settings">Change</Link></dd></div>
          <div><dt>Grinder RPM</dt><dd>{f.grind_rpm}{anchorRpm !== null && anchorRpm !== f.grind_rpm && `. Your anchor was set at ${anchorRpm}, so expect to adjust`}</dd></div>
        </dl>
        <ul className="moves">{brewMoves().map((move) => <li key={move}>{move}</li>)}<li>1 step is {defaultRules.gear.grinder.dial.step_unit} on your grinder's dial.</li></ul>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {f.uncalibrated && <UncalibratedFilter data={data} otherPaper={otherPaper} started={after !== null} />}
      <LowConfidence rec={rec} />
      <div className="action-bar">
        {undo && <UndoStrip undo={undo} onDone={() => setUndo(null)} />}
        <button type="button" className="button primary" onClick={start}>Start brew</button>
      </div>
      <RecipeDetails recipe="filter" rec={rec} bean={bean} data={data} anchor={anchor ?? otherPaper} again={again?.brew} open={details} onClose={() => setDetails(false)} changed={after !== null} />
    </>
  );
}

function UncalibratedFilter({ data, otherPaper, started }: { data: Data; otherPaper: FilterAnchor | null; started: boolean }) {
  const brew = filterAnchorCandidate(data.log.filter);
  if (brew) {
    return (
      <Banner tone="warn" id="note-uncalibrated">
        <strong>Uncalibrated, but you have a balanced brew.</strong>
        <span>Save its setting, {brew.grind_setting}, as your filter anchor, and new coffees start from it.</span>
        <Link className="button small" to={`/brews/${brew.id}`}>Look at it</Link>
      </Banner>
    );
  }
  return (
    <Banner id="note-uncalibrated">
      {otherPaper
        ? <span><strong>Uncalibrated for this paper.</strong> {started ? 'The grind follows your brews of this bag. A new bag starts' : 'The grind starts'} from your anchor for {PAPER[otherPaper.filter_paper]}, so expect to adjust. Once a brew tastes balanced, you can save it as the anchor for this paper.</span>
        : <span><strong>Uncalibrated.</strong> {started ? 'The grind follows your brews of this bag, but a new bag still starts from the default setting.' : 'The grind is a starting point, not yet matched to your grinder.'} Once a brew tastes balanced, you can save it as your filter anchor.</span>}
    </Banner>
  );
}

const isLowConfidence = (rec: Recommendation) => rec.confidence <= defaultRules.esp.low_confidence.roast_confidence_at_or_below;

function LowConfidence({ rec }: { rec: Recommendation }) {
  if (!isLowConfidence(rec)) return null;
  return <Banner id="note-guess"><strong>Low confidence.</strong> You guessed the roast level, so expect to adjust more than usual.</Banner>;
}

function BackupNote({ data, now }: { data: Data; now: Date }) {
  const reminder = backupReminder(data.shots.length + data.brews.length, data.backup, now);
  if (!reminder) return null;
  return (
    <Banner>
      <span>{reminder}</span>
      <button type="button" className="button small" onClick={() => void exportNow()}>Save backup</button>
    </Banner>
  );
}
