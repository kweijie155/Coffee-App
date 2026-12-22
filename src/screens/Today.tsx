import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useData, bagTitle, useNow, useStored, type Data } from '../app/data';
import { isInstalled, isPhone } from '../app/device';
import { nextShot, suggestionsFor } from '../app/plan';
import { sessionState } from '../app/session';
import { readDraft, saveDraft } from '../app/shotDraft';
import { DRINK, FEED, PROCESS_SHORT, range, ROAST } from '../app/words';
import { DRINK_TYPES, defaultRules, flushPlan, nextMoves, recommend, type DrinkType, type Recommendation } from '../engine';
import { backupReminder } from '../storage/backup';
import { shortDate } from '../lib/dates';
import { beanInput, userProfile } from '../storage/bags';
import { db, newId } from '../storage/db';
import type { Bag, Bean } from '../storage/types';
import { exportNow } from './exportNow';
import { Banner, Choice, DialStrip, Stat } from '../ui/bits';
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
        <InstallNote />
        <section className="empty">
          <h2>No open bags</h2>
          <p>Add the coffee you're using and you'll get an espresso recipe and a filter recipe for it.</p>
          <Link className="button primary" to="/bags/new">Add a bag</Link>
        </section>
      </main>
    );
  }

  const rec = recommend(beanInput(bean, bag, data.settings, now), userProfile(data.settings), now);
  const title = (b: Bag) => bagTitle(data.beans.get(b.bean_id), data.roasters);
  // Two bags of the same coffee are told apart by their roast dates.
  const name = (b: Bag) =>
    title(b) + (open.some((o) => o !== b && title(o) === title(b)) ? `, roasted ${shortDate(b.roast_date)}` : '') + (b.status === 'frozen' ? ' (in freezer)' : '');
  const days = rec.days_off_roast ?? 0;
  return (
    <main className="page">
      <header className="bag-head">
        <h1 className="visually-hidden">Today</h1>
        <label>
          <span className="visually-hidden">Bag</span>
          <select className="bag-select" value={bag.id} onChange={(e) => setBagId(e.target.value)}>
            {open.map((b) => <option key={b.id} value={b.id}>{name(b)}</option>)}
          </select>
        </label>
        <p>{ROAST[bean.roast_class_resolved]}, {PROCESS_SHORT[bean.process_normalised].toLowerCase()}, {days} {days === 1 ? 'day' : 'days'} off roast</p>
      </header>
      <InstallNote />
      <UnfinishedShot data={data} />
      <Choice label="Recipe" hideLabel value={mode} onChange={setMode} options={[{ value: 'espresso', label: 'Espresso' }, { value: 'filter', label: 'Filter' }]} />
      {mode === 'espresso'
        ? <EspressoToday key={bag.id} data={data} bag={bag} bean={bean} rec={rec} now={now} />
        : <FilterToday rec={rec} bean={bean} />}
      <BackupNote data={data} now={now} />
    </main>
  );
}

function EspressoToday({ data, bag, bean, rec, now }: { data: Data; bag: Bag; bean: Bean; rec: Recommendation; now: Date }) {
  const navigate = useNavigate();
  const [drink, setDrink] = useStored<DrinkType>('drink', 'straight');
  const [details, setDetails] = useState(false);
  const shots = data.shots.filter((s) => s.bag_id === bag.id);
  const session = sessionState(data.shots, data.events, now);
  const next = nextShot(rec, shots, suggestionsFor(shots, bean, data.settings), drink, bean.roast_class_resolved, session.warmupMinutes);
  const { plan, after, drink: target } = next;
  const flush = flushPlan(plan.flush_level, session);
  const moves = nextMoves(next.time_window_s);
  const last = shots.at(-1);

  function pull() {
    saveDraft({
      bag_id: bag.id, drink, plan, yield_range_g: next.yield_range_g, time_window_s: next.time_window_s,
      recommendation: rec, lever_up_at: null, time_s: null, first_drip_s: null,
    });
    navigate('/timer');
  }

  return (
    <>
      <Machine session={session} />
      <article className="card recipe" aria-label="Espresso recipe">
        {after && last && (
          <Link className={`next-move ${after.kind}`} to={`/shots/${last.id}`}>
            <strong>{next.headline}</strong>
            <span>{after.reason} See why</span>
          </Link>
        )}
        <div className="grind">
          <div>
            <span className="grind-label">Grind{rec.espresso.uncalibrated && <span className="tag">Uncalibrated</span>}</span>
            <span className="grind-value figure">{plan.grind_setting.toFixed(2)}</span>
          </div>
          <DialStrip value={plan.grind_setting} previous={last?.grind_setting} />
        </div>
        <dl className="stats">
          <Stat label="Dose" value={`${plan.dose_g.toFixed(1)} g`} />
          <Stat label="Yield" value={`${plan.yield_g} g`} note={range(next.yield_range_g, 'g')} />
          <Stat label="Time" value={range(next.time_window_s, 's')} />
        </dl>
        <section className="flush">
          <h2>TCA preset {plan.tca_preset}</h2>
          <p><strong>{flush.title}.</strong> {flush.instruction}</p>
          <p className="hint">{flush.why}</p>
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
          <div><dt>Feeding</dt><dd>{FEED[rec.espresso.feed_method]}</dd></div>
          <div><dt>Grinder RPM</dt><dd>{rec.espresso.grind_rpm ?? <>Not set. <Link to="/settings">Add yours</Link></>}</dd></div>
        </dl>
        <ul className="moves"><li>{moves.if_fast}</li><li>{moves.if_slow}</li></ul>
        <button type="button" className="link" onClick={() => setDetails(true)}>How this was worked out</button>
      </article>
      {rec.rest_warning && <Banner tone="warn"><strong>Still fresh.</strong> {rec.rest_warning}. Expect gassy, uneven shots.</Banner>}
      {rec.espresso.uncalibrated && !after && <Banner><strong>Uncalibrated.</strong> The grind is a starting point, not yet matched to your grinder. Your first shots correct it.</Banner>}
      {rec.espresso.uncalibrated && after && <Banner><strong>Uncalibrated.</strong> The grind now follows your shots of this bag. A new bag still starts from the default setting.</Banner>}
      <LowConfidence rec={rec} />
      {rec.espresso.dose_note && <Banner><strong>Basket size unknown.</strong> Using {plan.dose_g.toFixed(1)} g. <Link to="/settings">Enter your basket size</Link>, or find it with the coin test there.</Banner>}
      <div className="action-bar"><button type="button" className="button primary" onClick={pull}>Pull shot</button></div>
      <RecipeDetails recipe="espresso" rec={rec} bean={bean} open={details} onClose={() => setDetails(false)} changed={after !== null} />
    </>
  );
}

// A shot K started but hasn't saved, for example because the phone closed the
// app. Pulling another one would replace it.
function UnfinishedShot({ data }: { data: Data }) {
  const [draft, setDraft] = useState(() => readDraft(data.bags));
  if (!draft || (draft.lever_up_at === null && draft.time_s === null)) return null;
  const coffee = bagTitle(data.beans.get(data.bags.find((b) => b.id === draft.bag_id)!.bean_id), data.roasters);
  return (
    <Banner tone="warn">
      <span><strong>Unsaved shot.</strong> {draft.time_s === null ? `The timer is still running for ${coffee}.` : `${coffee}, ${draft.time_s} s.`}</span>
      <div className="buttons">
        <Link className="button small" to={draft.time_s === null ? '/timer' : '/shots/new'}>{draft.time_s === null ? 'Back to the timer' : 'Finish logging it'}</Link>
        <button type="button" className="button small" onClick={() => { saveDraft(null); setDraft(null); }}>Discard</button>
      </div>
    </Banner>
  );
}

function Machine({ session }: { session: ReturnType<typeof sessionState> }) {
  const minutes = session.warmupMinutes;
  const on = minutes !== null;
  const wait = defaultRules.esp.tca_mapping.warmup_warning_below_min;
  const cold = on && minutes < wait;
  const tap = () => void db.events.add({ id: newId(), type: on ? 'machine_off' : 'machine_on', at: new Date().toISOString() });
  return (
    <div className={cold ? 'machine cold' : 'machine'}>
      <span>{!on ? 'Tap when you switch it on' : cold ? `On for ${minutes} min, wait until ${wait}` : `On for ${minutes} min, warmed up`}</span>
      <button type="button" className="button small" onClick={tap}>{on ? 'Machine off' : 'Machine on'}</button>
    </div>
  );
}

function FilterToday({ rec, bean }: { rec: Recommendation; bean: Bean }) {
  const [details, setDetails] = useState(false);
  const f = rec.filter;
  const recipe = defaultRules.fil.recipes.find((r) => r.id === f.recipe_id);
  return (
    <>
      <article className="card recipe" aria-label="Filter recipe">
        <h2>{recipe?.name}</h2>
        <div className="grind">
          <div>
            <span className="grind-label">Grind{f.uncalibrated && <span className="tag">Uncalibrated</span>}</span>
            <span className="grind-value figure">{f.grind_setting.toFixed(2)}</span>
          </div>
          <DialStrip value={f.grind_setting} />
        </div>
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
      {f.uncalibrated && <Banner><strong>Uncalibrated.</strong> The grind is a starting point, not yet matched to your grinder.</Banner>}
      <LowConfidence rec={rec} />
      <p className="hint">Filter brews can't be logged yet, so this recipe doesn't adjust to your taste.</p>
      <RecipeDetails recipe="filter" rec={rec} bean={bean} open={details} onClose={() => setDetails(false)} changed={false} />
    </>
  );
}

function LowConfidence({ rec }: { rec: Recommendation }) {
  if (rec.confidence > defaultRules.esp.low_confidence.roast_confidence_at_or_below) return null;
  return <Banner><strong>Low confidence.</strong> You guessed the roast level, so expect to adjust more than usual.</Banner>;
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

// A Safari tab and the Home Screen app keep separate data, so ask K to install
// before entering anything.
function InstallNote() {
  const [dismissed, setDismissed] = useStored('install-note', false);
  if (dismissed || isInstalled() || !isPhone()) return null;
  return (
    <Banner tone="warn">
      <strong>Add this app to your Home Screen first.</strong>
      <span>In Safari, tap Share, then Add to Home Screen, and open it from there. The Home Screen app doesn't share data with this tab.</span>
      <button type="button" className="button small" onClick={() => setDismissed(true)}>Keep using this tab</button>
    </Banner>
  );
}
