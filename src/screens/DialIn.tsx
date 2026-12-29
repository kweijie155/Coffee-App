import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { droppedBrewDraft, isBrewing, isUnsavedBrew, newBrewDraft, readBrewDraft, saveBrewDraft, type BrewDraft } from '../app/brewDraft';
import { brewStart, brewSteps } from '../app/brewSteps';
import { comparedWithLast, lastGround } from '../app/compare';
import { useData, useNow, useStored, useUndo, type Data } from '../app/data';
import { drinkLook } from '../app/drinkLook';
import { currentBrewLog, filterAnchorCandidate, type FilterLearning } from '../app/filterLearning';
import { grindLimits, ownGrind, withOwnGrind, type OwnGrinds } from '../app/grind';
import { activeAnchor, anchorCandidate, currentLog, logUsing, type BagLearning } from '../app/learning';
import { byTime, newestFirst, type LogEntry } from '../app/log';
import { usePicks, type Mode } from '../app/picks';
import { nextBrew, nextShot } from '../app/plan';
import { recipeInUse } from '../app/recipes';
import { differsNow, recipeAgain, repeating, withoutRepeat, type Repeats } from '../app/repeat';
import { sessionState, type SessionState } from '../app/session';
import { monthsSince } from '../app/setup';
import { droppedDraft, isTiming, isUnsaved, newShotDraft, readDraft, saveDraft, type ShotDraft } from '../app/shotDraft';
import { basis, expected } from '../app/whatIf';
import { bagTitle, clock, daysAgo, dial, DRINK, FEED, flushBrief, PAPER, range, sentence } from '../app/words';
import { brewMoves, DRINK_TYPES, defaultRules, flushPlan, nextMoves, totalTimeRange, type DrinkType, type Recommendation } from '../engine';
import { backupReminder } from '../storage/backup';
import { basketRating } from '../storage/bags';
import { daysBetween, localDate } from '../lib/dates';
import { db, logEvent } from '../storage/db';
import type { Bag, Bean, FilterAnchor } from '../storage/types';
import { EXPORT_FAILED, exportNow } from './exportNow';
import { FirstBag } from '../ui/AddBag';
import { Banner, Choice, Fact, Stat, UndoStrip } from '../ui/bits';
import { DrinkServed } from '../ui/DrinkPicture';
import { GrindDial } from '../ui/GrindDial';
import { Icon } from '../ui/Icon';
import { MachineButton } from '../ui/MachineButton';
import { isLowConfidence, LowConfidence, Notes } from '../ui/Notes';
import { RecipeDetails } from '../ui/RecipeDetails';
import { RecipeRow } from '../ui/RecipeRow';
import { Bar } from '../ui/Scenes';
import { Sheet } from '../ui/Sheet';
import { UpkeepNote } from '../ui/UpkeepNote';
import { CoffeeInUse } from '../ui/WhichCoffee';

const MACHINE_OFF = 'Machine off.';

export function DialIn() {
  const data = useData();
  const navigate = useNavigate();
  const [bagId, setBagId] = useStored<string | null>('bag', null);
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
  const { mode, drink, pick } = usePicks(bag?.id);
  const [repeats, setRepeats] = useStored<Repeats>('repeat', {});

  if (!bag || !bean) {
    return (
      <main className="page">
        <header className="page-head"><h1>Dial in</h1></header>
        <Unsaved data={data} />
        <section className="empty">
          <Bar gap />
          <h2>No open bags</h2>
          <p>Add the coffee you're using and you'll get an espresso recipe and a filter recipe for it.</p>
          <FirstBag />
        </section>
      </main>
    );
  }

  // What K repeats was made with a recipe too, which then is the one in use here.
  const { bean: using, rec, learning, filter, repeats: repeated } = recipeAgain(data.log, bag, bean, now, repeating(repeats, bag.id, data)[mode]);
  const own: Own | undefined = repeated ? { differs: differsNow(repeated, data.settings), goOn: () => setRepeats(withoutRepeat(repeats, bag.id, mode)) } : undefined;
  const session = sessionState(data.shots, data.events, now);
  function pickBag(id: string) {
    setTurn(open.findIndex((b) => b.id === id) < open.indexOf(bag!) ? 'bag left' : 'bag right');
    setBagId(id);
  }
  function pickMode(m: Mode) {
    setTurn(m === 'espresso' ? 'left' : 'right');
    pick({ mode: m });
  }
  const undoStrip = undo && <UndoStrip undo={undo} onDone={() => setUndo(null)} />;
  // Above the bar with the button, which lies over whatever comes after it.
  const reminders = <><UpkeepNote data={data} now={now} onDone={setUndo} /><TasteNote data={data} now={now} /><BackupNote data={data} now={now} /></>;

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
    <main className="page dial-in" data-turn={turn}>
      <CoffeeInUse data={data} bags={open} bag={bag} now={now} onPick={pickBag}>
        <Notes tags={[isLowConfidence(rec) && 'guess']} />
      </CoffeeInUse>
      <Unsaved data={data} />
      <div className="dial-in-bar">
        <Choice label="Recipe" hideLabel value={mode} onChange={pickMode} options={[{ value: 'espresso', label: 'Espresso' }, { value: 'filter', label: 'Filter' }]} />
        <MachineButton minutes={session.warmupMinutes} onTap={() => void switchMachine()} />
      </div>
      {mode === 'espresso'
        ? <Espresso key={bag.id} data={data} bag={bag} bean={using} rec={rec} own={own} learning={learning} now={now} session={session} picked={drink} onDrink={(d) => pick({ drink: d })} undo={undoStrip}>{reminders}</Espresso>
        : <Filter key={bag.id} data={data} bag={bag} bean={using} rec={rec} own={own} learning={filter} now={now} undo={undoStrip}>{reminders}</Filter>}
    </main>
  );
}

// The dial on the card: the recipe's setting until K slides it to another.
function useGrind(key: string, recipe: number, lastId: string | null) {
  const [own, setOwn] = useStored<OwnGrinds>('grind', {});
  const grind = ownGrind(own, key, lastId) ?? recipe;
  return { grind, setGrind: (v: number) => setOwn(withOwnGrind(own, key, v, recipe, lastId)) };
}

// K repeats a shot from before ("Use again"): what K does differently now, and the way
// back to the app's own next step.
interface Own { differs: string | null; goOn: () => void }

// The top of the card: what to do now. On a new bag that is where to begin,
// compared with the last coffee when there is one.
function NextMove({ after, headline, why, to, own }: { after: { kind: string; reason: string } | null; headline: string | null; why?: string | null; to: string; own?: Own }) {
  if (!after) {
    return (
      <div className="next-move start">
        <strong>{headline ?? 'Start here, then log the taste'}</strong>
        <span>{headline ? why : 'After that it says finer, coarser or keep.'}</span>
      </div>
    );
  }
  const move = (
    <Link className={`next-move ${own ? 'own' : after.kind}`} to={to}>
      <strong>{headline && sentence(headline)}</strong>
      <span>{sentence(why ?? after.reason)}</span>
      <Icon name="next" />
    </Link>
  );
  if (!own) return move;
  return (
    <div className="own-move">
      {move}
      {own.differs && <p>{sentence(own.differs)}</p>}
      <button type="button" className="link" onClick={own.goOn}>Back to the app's next step</button>
    </div>
  );
}

function Espresso({ data, bag, bean, rec, own, learning, now, session, picked, onDrink, undo, children }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; own?: Own; learning: BagLearning; now: Date; session: SessionState; picked: DrinkType | undefined; onDrink: (drink: DrinkType) => void; undo: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const [details, setDetails] = useState(false);
  const [unsaved, setUnsaved] = useState<ShotDraft | null>(null); // in the way of the next shot
  const [served, setServed] = useState(false); // K picked another drink on this screen
  const last = learning.log.shots.at(-1);
  const drink = picked ?? last?.drink_type ?? 'straight';
  const next = nextShot(rec, learning, drink, bean.roast_class_resolved, session.warmupMinutes, data.settings.chirp_point, basketRating(data.settings));
  const { plan, after, drink: target } = next;
  const flush = flushPlan(plan.flush_level, session);
  const moves = nextMoves(next.time_window_s);
  const { grind, setGrind } = useGrind(`${bag.id} espresso`, plan.grind_setting, last?.id ?? null);
  const { anchor, learned } = learning;
  const first = after ? null : comparedWithLast(data.log, 'espresso', rec, learned, bag, bean, now);
  const known = basis(data.log, bag, bean, learning, plan, now);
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
        <NextMove after={after} headline={first?.title ?? next.headline} why={first?.why ?? next.drift} to={`/shots/${last?.id}`} own={own && { ...own, goOn: () => { setGrind(plan.grind_setting); own.goOn(); } }} />
        <GrindDial value={grind} recipe={plan.grind_setting} stands={lastGround(data.log)} before={last ?? newestFirst(data.shots, [])[0]} tried={currentLog(logUsing(data.log, bean), bag.id).shots} limits={grindLimits(data.settings.chirp_point)} run={known && expected(known, grind, plan.yield_g, next.time_window_s)} onChange={setGrind}>
          <Notes tags={[rec.espresso.uncalibrated && 'uncalibrated']} />
        </GrindDial>
        <dl className="stats four">
          <Stat of="shot" icon="basket" label="Dose" value={`${plan.dose_g.toFixed(1)} g`} />
          <Stat of="shot" icon="espresso" label="Yield" value={`${plan.yield_g} g`} note={range(next.yield_range_g, 'g')} />
          <Stat of="shot" icon="stopwatch" label="Time" value={range(next.time_window_s, 's')} />
          <Stat of="shot" icon="thermometer" label="TCA preset" value={String(plan.tca_preset)} />
        </dl>
        <details className="flush" open={data.shots.length === 0}>
          <summary><Icon name="drop" />{flushBrief(plan.flush_level, flush.title)}</summary>
          <p className="hint">{sentence(`${flush.instruction} ${flush.why}`)}</p>
        </details>
        {next.note && <p>{next.note}</p>}
        <div className="drink">
          <DrinkServed key={drink} look={drinkLook(drink, plan.yield_g, target)} again={served} />
          <label htmlFor="drink">Drink</label>
          <select id="drink" value={drink} onChange={(e) => { setServed(true); onDrink(e.target.value as DrinkType); }}>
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
        <div className="rows">
          <RecipeRow to={`/bags/${bag.id}/recipes`} bean={bean} kind="espresso" />
          <SoFar bag={bag} entries={data.shots} now={now} what="shot" />
        </div>
        <dl className="facts">
          <Fact icon="hopper" name="Feeding">{FEED[feed_method]}</Fact>
          <Fact icon="grinder" name="Grinder RPM">{grind_rpm ?? <>Not set. <Link to="/settings">Add yours</Link></>}{grind_rpm !== null && anchorRpm !== null && anchorRpm !== grind_rpm && `. Your anchor was set at ${anchorRpm}, so expect to adjust`}</Fact>
        </dl>
        <ul className="moves"><li>{sentence(moves.if_fast)}</li><li>{sentence(moves.if_slow)}</li><li>1 step is {defaultRules.gear.grinder.dial.step_unit} on your grinder's dial.</li></ul>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {rec.rest_warning && <Banner tone="warn"><strong>Still fresh.</strong> {rec.rest_warning}. Expect gassy, uneven shots.</Banner>}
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

// What K pulled or brewed from this coffee so far, which its own page lists.
function SoFar({ bag, entries, now, what }: { bag: Bag; entries: LogEntry[]; now: Date; what: 'shot' | 'brew' }) {
  const mine = entries.filter((e) => e.bean_id === bag.bean_id).sort(byTime);
  if (!mine.length) return null;
  return (
    <Link className="recipe-row" to={`/bags/${bag.id}`}>
      <Icon name="history" />
      <strong>{mine.length} {what}{mine.length > 1 && 's'} of this coffee</strong>
      <span>The last one was {daysAgo(daysBetween(localDate(new Date(mine.at(-1)!.timestamp)), localDate(now)))}</span>
      <Icon name="next" />
    </Link>
  );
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

function Filter({ data, bag, bean, rec, own, learning, now, undo, children }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; own?: Own; learning: FilterLearning; now: Date; undo: ReactNode; children: ReactNode }) {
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
        <NextMove after={after} headline={first?.title ?? headline} why={first?.why ?? why} to={`/brews/${last?.id}`} own={own && { ...own, goOn: () => { setGrind(plan.grind_setting); own.goOn(); } }} />
        <GrindDial value={grind} recipe={plan.grind_setting} stands={lastGround(data.log)} before={last ?? newestFirst([], data.brews)[0]} tried={currentBrewLog(logUsing(data.log, bean).filter, bag.id).brews} limits={grindLimits(data.settings.chirp_point)} onChange={setGrind}>
          <Notes tags={[f.uncalibrated && 'uncalibrated']} />
        </GrindDial>
        <dl className="stats four">
          <Stat of="brew" icon="bean" label="Coffee" value={`${plan.dose_g} g`} />
          <Stat of="brew" icon="drop" label="Water" value={`${plan.water_g} g`} />
          <Stat of="brew" icon="thermometer" label="Temperature" value={`${plan.water_temp_c} °C`} />
          {total && <Stat of="brew" icon="stopwatch" label="Time" value={total.map(clock).join('-')} />}
        </dl>
        <div className="rows">
          <RecipeRow to={`/bags/${bag.id}/recipes`} bean={bean} kind="filter" own={recipe?.name} />
          <SoFar bag={bag} entries={data.brews} now={now} what="brew" />
        </div>
        {(method || prepare) && (
          <section>
            {method && <p><strong>{method}</strong></p>}
            {prepare && <p className="hint">{sentence(prepare)}</p>}
          </section>
        )}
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
