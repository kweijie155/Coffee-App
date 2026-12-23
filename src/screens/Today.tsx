import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { beanLook } from '../app/beanLook';
import { droppedBrewDraft, isBrewing, isUnsavedBrew, newBrewDraft, readBrewDraft, saveBrewDraft, type BrewDraft } from '../app/brewDraft';
import { brewStart, brewSteps } from '../app/brewSteps';
import { comparedWithLast, lastGround } from '../app/compare';
import { useData, useNow, useStored, useUndo, type Data } from '../app/data';
import { showOnScreen } from '../app/device';
import { drinkLook } from '../app/drinkLook';
import { filterAnchorCandidate, type FilterLearning } from '../app/filterLearning';
import { grindLimits, ownGrind, withOwnGrind, type OwnGrinds } from '../app/grind';
import { activeAnchor, anchorCandidate, recipeFor, type BagLearning } from '../app/learning';
import { newestFirst } from '../app/log';
import { nextBrew, nextShot } from '../app/plan';
import { recipeInUse } from '../app/recipes';
import { sessionState, type SessionState } from '../app/session';
import { monthsSince } from '../app/setup';
import { droppedDraft, isTiming, isUnsaved, newShotDraft, readDraft, saveDraft, type ShotDraft } from '../app/shotDraft';
import { bagNames, bagTitle, clock, dayCount, dial, DRINK, FEED, flushBrief, PAPER, PROCESS, range, ROAST, sentence } from '../app/words';
import { brewMoves, DRINK_TYPES, defaultRules, flushPlan, nextMoves, totalTimeRange, type DrinkType, type Recommendation } from '../engine';
import { backupReminder } from '../storage/backup';
import { basketRating } from '../storage/bags';
import { shortDate } from '../lib/dates';
import { db, logEvent } from '../storage/db';
import type { Bag, Bean, FilterAnchor } from '../storage/types';
import { EXPORT_FAILED, exportNow } from './exportNow';
import { Banner, Choice, Fact, Heading, Stat, UndoStrip } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { DrinkPicture } from '../ui/DrinkPicture';
import { useGhost } from '../ui/ghost';
import { GrindDial } from '../ui/GrindDial';
import { Icon } from '../ui/Icon';
import { MachineButton } from '../ui/MachineButton';
import { RecipeDetails } from '../ui/RecipeDetails';
import { Bar } from '../ui/Scenes';
import { Sheet } from '../ui/Sheet';

type Mode = 'espresso' | 'filter';
// What K last chose for each bag. So the bag for filter opens on filter, and the
// one for milk drinks on its drink, without another tap.
type Picks = Record<string, { mode?: Mode; drink?: DrinkType }>;

const MACHINE_OFF = 'Machine off.';

export function Today() {
  const data = useData();
  const navigate = useNavigate();
  const [bagId, setBagId] = useStored<string | null>('bag', null);
  const [lastMode, setLastMode] = useStored<Mode>('mode', 'espresso');
  const [picks, setPicks] = useStored<Picks>('picks', {});
  const now = useNow(15_000);
  // Which side the next card comes in from: the side of what K picked. Nothing moves
  // before the first choice, because the screen itself does then.
  const [turn, setTurn] = useState<string>();
  // What was cancelled on the screen before, or the machine switched off here.
  const [undo, setUndo] = useUndo(() => {
    const shot = droppedDraft();
    if (shot) return { text: 'Shot cancelled.', run: () => { saveDraft(shot); navigate('/timer'); } };
    const brew = droppedBrewDraft();
    return brew && { text: 'Brew cancelled.', run: () => { saveBrewDraft(brew); navigate('/brew'); } };
  });
  const open = [...data.bags.filter((b) => b.status === 'active'), ...data.bags.filter((b) => b.status === 'frozen')];
  const bag = open.find((b) => b.id === bagId) ?? open[0];
  const bean = bag && data.beans.get(bag.bean_id);

  if (!bag || !bean) {
    return (
      <main className="page">
        <header className="page-head"><h1>Today</h1></header>
        <Unsaved data={data} />
        <section className="empty">
          <Bar gap />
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
  const { coffee, roaster } = bagNames(bean, data.roasters);
  const session = sessionState(data.shots, data.events, now);
  const mode = picks[bag.id]?.mode ?? lastMode;
  const pick = (picked: Picks[string]) => setPicks({ ...picks, [bag.id]: { ...picks[bag.id], ...picked } });
  function pickBag(id: string) {
    setTurn(open.findIndex((b) => b.id === id) < open.indexOf(bag!) ? 'bag left' : 'bag right');
    setBagId(id);
  }
  function pickMode(m: Mode) {
    setTurn(m === 'espresso' ? 'left' : 'right');
    setLastMode(m);
    pick({ mode: m });
  }
  const undoStrip = undo && <UndoStrip undo={undo} onDone={() => setUndo(null)} />;
  // Above the bar with the button, which lies over whatever comes after it.
  const reminders = <><TasteNote data={data} now={now} /><BackupNote data={data} now={now} /></>;

  async function switchMachine() {
    const on = session.warmupMinutes !== null;
    // Off by mistake and straight on again: the warm-up goes on counting.
    if (!on && undo?.text === MACHINE_OFF) {
      undo.run();
      return setUndo(null);
    }
    const id = await logEvent(on ? 'machine_off' : 'machine_on');
    setUndo(on ? { text: MACHINE_OFF, run: () => void db.events.delete(id) } : null);
  }
  return (
    <main className="page today washed-over" data-process={bean.process_normalised} data-turn={turn}>
      <header className="bag-head">
        <h1 className="visually-hidden">Today</h1>
        <OnTheCounter key={bag.id}><CoffeePicture look={beanLook(bean, bag.status)} size="m" fly={`bag:${bag.id}`} /></OnTheCounter>
        {/* The phone's own menu lies over the name, which can then use two lines.
            The roaster stands under it when there is room for that. */}
        <div className="bag-pick">
          <select aria-label="Bag" value={bag.id} onChange={(e) => pickBag(e.target.value)}>
            {open.map((b) => <option key={b.id} value={b.id}>{name(b)}</option>)}
          </select>
          <div key={bag.id} className="bag-name" aria-hidden="true">
            <strong>{coffee}</strong>
            {roaster && <span>{roaster}</span>}
          </div>
          <Icon name="down" />
        </div>
        {/* What changes comes first. The rest is cut off when there is no room. */}
        <div key={`line ${bag.id}`} className="bag-line">
          <p><span>{dayCount(rec.days_off_roast ?? 0)} off roast</span><span>, {[bag.status === 'frozen' && 'in the freezer', ROAST[bean.roast_class_resolved].toLowerCase(), PROCESS[bean.process_normalised].toLowerCase()].filter(Boolean).join(', ')}</span></p>
          <Notes tags={[mode === 'espresso' && rec.rest_warning && 'fresh', isLowConfidence(rec) && 'guess']} />
        </div>
      </header>
      <Unsaved data={data} />
      <div className="today-bar">
        <Choice label="Recipe" hideLabel value={mode} onChange={pickMode} options={[{ value: 'espresso', label: 'Espresso' }, { value: 'filter', label: 'Filter' }]} />
        <MachineButton minutes={session.warmupMinutes} onTap={() => void switchMachine()} />
      </div>
      {mode === 'espresso'
        ? <EspressoToday key={bag.id} data={data} bag={bag} bean={bean} rec={rec} learning={learning} now={now} session={session} picked={picks[bag.id]?.drink} onDrink={(drink) => pick({ drink })} undo={undoStrip}>{reminders}</EspressoToday>
        : <FilterToday key={bag.id} data={data} bag={bag} bean={bean} rec={rec} learning={filter} now={now} undo={undoStrip}>{reminders}</FilterToday>}
    </main>
  );
}

// The bag K has out. When it is another one, this one is lifted away and the next
// is put down.
function OnTheCounter({ children }: { children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  useGhost(place, 'bag-away');
  return <div ref={place} className="on-counter">{children}</div>;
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
        <span>{headline ? why : 'After that it says finer, coarser or keep.'}</span>
      </div>
    );
  }
  return (
    <Link className={`next-move ${after.kind}`} to={to}>
      <strong>{headline && sentence(headline)}</strong>
      <span>{sentence(why ?? after.reason)}</span>
      <Icon name="next" />
    </Link>
  );
}

function EspressoToday({ data, bag, bean, rec, learning, now, session, picked, onDrink, undo, children }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; learning: BagLearning; now: Date; session: SessionState; picked: DrinkType | undefined; onDrink: (drink: DrinkType) => void; undo: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const [details, setDetails] = useState(false);
  const [unsaved, setUnsaved] = useState<ShotDraft | null>(null); // in the way of the next shot
  const last = learning.log.shots.at(-1);
  const drink = picked ?? last?.drink_type ?? 'straight';
  const next = nextShot(rec, learning, drink, bean.roast_class_resolved, session.warmupMinutes, data.settings.chirp_point, basketRating(data.settings));
  const { plan, after, drink: target } = next;
  const flush = flushPlan(plan.flush_level, session);
  const moves = nextMoves(next.time_window_s);
  const { grind, setGrind } = useGrind(`${bag.id} espresso`, plan.grind_setting, last?.id ?? null);
  const { anchor, learned } = learning;
  const first = after ? null : comparedWithLast(data.log, 'espresso', rec, learned, bag, bean, now);
  const { feed_method, grind_rpm } = rec.espresso;
  const anchorRpm = anchor?.context.rpm ?? null;

  function pull(replace = false) {
    const old = readDraft(data.bags);
    if (!replace && isUnsaved(old)) return setUnsaved(old);
    saveDraft(newShotDraft(bag, data.settings, { drink, recipe_id: recipeInUse(bean, 'espresso')?.id, plan, grind_setting: grind, yield_range_g: next.yield_range_g, time_window_s: next.time_window_s, recommendation: rec }));
    navigate('/timer');
  }

  return (
    <>
      <article className="card recipe" aria-label="Espresso recipe">
        <NextMove after={after} headline={first?.title ?? next.headline} why={first?.why ?? next.drift} to={`/shots/${last?.id}`} />
        <GrindDial value={grind} recipe={plan.grind_setting} stands={lastGround(data.log)} before={last ?? newestFirst(data.shots, [])[0]} limits={grindLimits(data.settings.chirp_point)} onChange={setGrind}>
          <Notes tags={[rec.espresso.uncalibrated && 'uncalibrated']} />
        </GrindDial>
        <dl className="stats four">
          <Stat icon="basket" label="Dose" value={`${plan.dose_g.toFixed(1)} g`} />
          <Stat icon="espresso" label="Yield" value={`${plan.yield_g} g`} note={range(next.yield_range_g, 'g')} />
          <Stat icon="stopwatch" label="Time" value={range(next.time_window_s, 's')} />
          <Stat icon="thermometer" label="TCA preset" value={String(plan.tca_preset)} />
        </dl>
        <section className="flush">
          <p><Icon name="drop" /><strong>{flushBrief(plan.flush_level, flush.title)}</strong></p>
          <p className="hint">{sentence(`${flush.instruction} ${flush.why}`)}</p>
          {next.note && <p>{next.note}</p>}
        </section>
        <div className="drink">
          <DrinkPicture key={drink} look={drinkLook(drink, plan.yield_g, target)} />
          <label htmlFor="drink">Drink</label>
          <select id="drink" value={drink} onChange={(e) => onDrink(e.target.value as DrinkType)}>
            {DRINK_TYPES.map((d) => <option key={d} value={d}>{DRINK[d]}</option>)}
          </select>
        </div>
        {target && (
          <p className="drink-note">
            {sentence(`Usual shot for this drink: ${range(target.yield_range_g, 'g')}.`)}
            {target.milk_g && target.milk_temp_c && sentence(` Steam ${range(target.milk_g, 'g')} of milk to ${range(target.milk_temp_c, '°C')}.`)}
            {target.ice_g && sentence(` Pull it onto ${range(target.ice_g, 'g')} of ice`)}
            {target.cold_milk_g && sentence(`, then add ${range(target.cold_milk_g, 'g')} of cold milk.`)}
            {target.cold_water_g && sentence(` with ${range(target.cold_water_g, 'g')} of cold water.`)}
            {target.warning && <> <strong>{target.warning}</strong></>}
          </p>
        )}
        <dl className="facts">
          <Fact icon="hopper" name="Feeding">{FEED[feed_method]}</Fact>
          <Fact icon="grinder" name="Grinder RPM">{grind_rpm ?? <>Not set. <Link to="/settings">Add yours</Link></>}{grind_rpm !== null && anchorRpm !== null && anchorRpm !== grind_rpm && `. Your anchor was set at ${anchorRpm}, so expect to adjust`}</Fact>
        </dl>
        <ul className="moves"><li>{sentence(moves.if_fast)}</li><li>{sentence(moves.if_slow)}</li><li>1 step is {defaultRules.gear.grinder.dial.step_unit} on your grinder's dial.</li></ul>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {rec.rest_warning && <Banner tone="warn" id="note-fresh"><strong>Still fresh.</strong> {rec.rest_warning}. Expect gassy, uneven shots.</Banner>}
      {!after && learned.grind_offset?.source === 'similar_coffee' && <Banner><strong>Starts from a coffee you know.</strong> The grind comes {learned.grind_offset.from}.</Banner>}
      {rec.espresso.uncalibrated && <Uncalibrated data={data} started={after !== null} />}
      <LowConfidence rec={rec} />
      {rec.espresso.dose_note && <Banner><strong>Basket size unknown.</strong> Using {plan.dose_g.toFixed(1)} g. <Link to="/settings/basket">Enter the size or do the coin test</Link>.</Banner>}
      {children}
      <div className="action-bar">
        {undo}
        <button type="button" className="button primary" data-grows onClick={() => pull()}><Icon name="lever" />Pull shot</button>
      </div>
      {unsaved && <InTheWay what="shot" timing={isTiming(unsaved)} coffee={coffeeOf(data, unsaved.bag_id)} onClose={() => setUnsaved(null)} onReplace={() => pull(true)} />}
      <RecipeDetails recipe="espresso" rec={rec} bean={bean} data={data} anchor={anchor} open={details} onClose={() => setDetails(false)} changed={after !== null} />
    </>
  );
}

// Warnings to see before pulling the shot: about the beans in the header, about
// the grind beside its number. The full text is further down, and a tap goes there.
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
        <span>Save its setting, {dial(shot.grind_setting)}, as your grinder anchor, and new coffees start from it.</span>
        <Link className="button small" to={`/shots/${shot.id}`}>Look at it</Link>
      </Banner>
    );
  }
  return (
    <Banner id="note-uncalibrated">
      <span><strong>Uncalibrated.</strong> {started ? 'The grind follows your shots of this bag, but a new bag still starts from the default setting.' : 'The grind is a starting point, not yet matched to your grinder.'} Once a straight shot tastes balanced, you can save it as your anchor.</span>
      {before && <span>Your earlier anchor, {dial(before.setting)}, is from before something changed, so it isn't used any more.</span>}
      {other && <span>Your anchor at {dial(other.setting)} is for feeding {FEED[other.feed_method].toLowerCase()}, so it isn't used here.</span>}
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

const coffeeOf = (data: Data, bagId: string) => bagTitle(data.beans.get(data.bags.find((b) => b.id === bagId)!.bean_id), data.roasters);

type Unfinished = { what: 'shot' | 'brew'; timing: boolean; coffee: string };

// Back to an unsaved shot or brew: to its timer while that runs, or else the form.
function FinishLink({ what, timing, className }: Pick<Unfinished, 'what' | 'timing'> & { className: string }) {
  const [timer, form] = what === 'shot' ? ['/timer', '/shots/new'] : ['/brew', '/brews/new'];
  return <Link className={className} to={timing ? timer : form}>{timing ? 'Back to the timer' : 'Finish logging it'}</Link>;
}

// There is room for one unsaved shot and one unsaved brew. Before another one
// takes that place, K decides.
function InTheWay({ what, timing, coffee, onClose, onReplace }: Unfinished & { onClose: () => void; onReplace: () => void }) {
  return (
    <Sheet title={`Unsaved ${what}`} open onClose={onClose}>
      <p>{timing ? `The timer is still running for your ${what} of ${coffee}.` : `Your ${what} of ${coffee} isn't saved yet.`} Starting another one throws it away.</p>
      <FinishLink what={what} timing={timing} className="button primary" />
      <button type="button" className="button" onClick={onReplace}>Discard it and start another</button>
    </Sheet>
  );
}

// A shot or brew K started but hasn't saved, for example because the phone
// closed the app.
function Unsaved({ data }: { data: Data }) {
  const [shot, setShot] = useState(() => readDraft(data.bags));
  const [brew, setBrew] = useState(() => readBrewDraft(data.bags));
  return (
    <>
      {isUnsaved(shot) && (
        <UnsavedBanner what="shot" timing={isTiming(shot)} coffee={coffeeOf(data, shot.bag_id)} time={shot.time_s && `${shot.time_s} s`} discard={() => { saveDraft(null); setShot(null); }} />
      )}
      {isUnsavedBrew(brew) && (
        <UnsavedBanner what="brew" timing={isBrewing(brew)} coffee={coffeeOf(data, brew.bag_id)} time={brew.total_time_s && clock(brew.total_time_s)} discard={() => { saveBrewDraft(null); setBrew(null); }} />
      )}
    </>
  );
}

function UnsavedBanner({ what, timing, coffee, time, discard }: Unfinished & { time: ReactNode; discard: () => void }) {
  return (
    <Banner tone="warn">
      <span><strong>Unsaved {what}.</strong> {timing ? `The timer is still running for ${coffee}.` : <>{coffee}{time && <>, {time}</>}.</>}</span>
      <div className="buttons">
        <FinishLink what={what} timing={timing} className="button small" />
        <button type="button" className="button small" onClick={discard}>Discard</button>
      </div>
    </Banner>
  );
}

function FilterToday({ data, bag, bean, rec, learning, now, undo, children }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; learning: FilterLearning; now: Date; undo: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const [details, setDetails] = useState(false);
  const [unsaved, setUnsaved] = useState<BrewDraft | null>(null); // in the way of the next brew
  const f = rec.filter;
  const { anchor, otherPaper, again, log } = learning;
  const { plan, after, headline, why } = nextBrew(rec, learning);
  const first = headline ? null : comparedWithLast(data.log, 'filter', rec, {}, bag, bean, now);
  const last = log.brews.at(-1);
  const { grind, setGrind } = useGrind(`${bag.id} filter`, plan.grind_setting, last?.id ?? null);
  const recipe = data.rules.fil.recipes.find((r) => r.id === f.recipe_id);
  const total = totalTimeRange(f.recipe_id, plan, data.rules);
  const { prepare } = brewStart(f.recipe_id, plan, data.rules);
  const method = plan.technique && defaultRules.fil.techniques[plan.technique]?.title;
  const anchorRpm = anchor?.context.rpm ?? null;

  function start(replace = false) {
    const old = readBrewDraft(data.bags);
    if (!replace && isUnsavedBrew(old)) return setUnsaved(old);
    saveBrewDraft(newBrewDraft(bag, data.settings, data.log.filter.gear.brewer, { recipe_id: f.recipe_id, plan, grind_setting: grind, recommendation: rec }));
    navigate('/brew');
  }

  return (
    <>
      <article className="card recipe" aria-label="Filter recipe">
        <NextMove after={after} headline={first?.title ?? headline} why={first?.why ?? why} to={`/brews/${last?.id}`} />
        <GrindDial value={grind} recipe={plan.grind_setting} stands={lastGround(data.log)} before={last ?? newestFirst([], data.brews)[0]} limits={grindLimits(data.settings.chirp_point)} onChange={setGrind}>
          <Notes tags={[f.uncalibrated && 'uncalibrated']} />
        </GrindDial>
        <dl className="stats four">
          <Stat icon="bean" label="Coffee" value={`${plan.dose_g} g`} />
          <Stat icon="drop" label="Water" value={`${plan.water_g} g`} />
          <Stat icon="thermometer" label="Temperature" value={`${plan.water_temp_c} °C`} />
          {total && <Stat icon="stopwatch" label="Time" value={total.map(clock).join('-')} />}
        </dl>
        <section>
          <Heading icon="filter">{recipe?.name}</Heading>
          {method && <p><strong>{method}</strong></p>}
          {prepare && <p className="hint">{sentence(prepare)}</p>}
        </section>
        <ol className="steps">
          {brewSteps(f.recipe_id, plan, data.rules).map((s) => <li key={s.at_s}><span className="step-time">{clock(s.at_s)}</span><span>{sentence(s.say)}</span></li>)}
        </ol>
        <dl className="facts">
          <Fact icon="paper" name="Paper">{PAPER[data.settings.filter_paper]}. <Link to="/settings">Change</Link></Fact>
          <Fact icon="grinder" name="Grinder RPM">{f.grind_rpm}{anchorRpm !== null && anchorRpm !== f.grind_rpm && `. Your anchor was set at ${anchorRpm}, so expect to adjust`}</Fact>
        </dl>
        <ul className="moves">{brewMoves().map((move) => <li key={move}>{sentence(move)}</li>)}<li>1 step is {defaultRules.gear.grinder.dial.step_unit} on your grinder's dial.</li></ul>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {f.uncalibrated && <UncalibratedFilter data={data} otherPaper={otherPaper} started={after !== null} />}
      <LowConfidence rec={rec} />
      {children}
      <div className="action-bar">
        {undo}
        <button type="button" className="button primary" data-grows onClick={() => start()}><Icon name="kettle" />Start brew</button>
      </div>
      {unsaved && <InTheWay what="brew" timing={isBrewing(unsaved)} coffee={coffeeOf(data, unsaved.bag_id)} onClose={() => setUnsaved(null)} onReplace={() => start(true)} />}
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
        <span>Save its setting, {dial(brew.grind_setting)}, as your filter anchor, and new coffees start from it.</span>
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
  const [failed, setFailed] = useState(false);
  const reminder = backupReminder(data.shots.length + data.brews.length, data.backup, now);
  if (!reminder) return null;
  return (
    <Banner>
      <span>{reminder}</span>
      {failed && <span role="alert">{EXPORT_FAILED}</span>}
      <button type="button" className="button small" onClick={() => void exportNow().then((r) => setFailed(r === 'failed'))}>Save backup</button>
    </Banner>
  );
}
