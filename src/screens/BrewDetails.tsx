import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useNavigationType, useParams } from 'react-router';
import { deleteBrew, saveFilterAnchor } from '../app/actions';
import { beanLook } from '../app/beanLook';
import { useData } from '../app/data';
import { activeFilterAnchor, brewLogOf, currentBrewLog, filterAnchorCandidate } from '../app/filterLearning';
import { putBack } from '../app/picks';
import { bagFor } from '../app/repeat';
import { shareEntry } from '../app/share';
import { bagNames, bagTitle, clock, dial, DRAWDOWN, PAPER, sentence, tasteLine, timeOfDay } from '../app/words';
import { defaultRules, totalTimeRange, valveOpensAt, type BrewPlan, type BrewSuggestion, type Rules } from '../engine';
import { localDate, longDate } from '../lib/dates';
import { db } from '../storage/db';
import type { Brew } from '../storage/types';
import { FilterAnchorCard } from '../ui/AnchorCard';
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

// One brew, and what to change after it. Opens right after saving a brew, and
// from History.
export function BrewDetails() {
  const { id } = useParams();
  const data = useData();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const brew = data.brews.find((b) => b.id === id);
  const bean = brew && data.beans.get(brew.bean_id);
  // Right after saving, the shared data can be a moment behind (see ShotDetails).
  const inDb = useLiveQuery(async () => (id && (await db.brews.get(id))) || null, [id]);
  if (!brew || !bean) return inDb === null ? <Navigate to="/history" replace /> : null;
  const { filter } = data.log;
  const { brews: together, suggestions } = brewLogOf(filter, brew);
  const at = together.findIndex((b) => b.id === brew.id);
  const suggestion = suggestions[at];
  const isLast = currentBrewLog(filter, brew.bag_id).brews.at(-1)?.id === brew.id;
  const anchor = activeFilterAnchor(filter);
  const offer = !anchor && filterAnchorCandidate(filter)?.id === brew.id;
  const { plan } = brew;
  const target = totalTimeRange(brew.recipe_id, plan, data.rules);
  const look = beanLook(bean);
  const again = bagFor(brew, data.log); // an open bag to repeat it with
  const method = plan.technique && defaultRules.fil.techniques[plan.technique]?.title;

  async function remove(card: HTMLElement) {
    if (!window.confirm(`Delete this brew? This can't be undone.${anchor?.brew_id === brew!.id ? ' It\'s your filter anchor, so the anchor goes too.' : ''}`)) return;
    grindUp(card);
    await deleteBrew(brew!, data);
    navigate('/history', { replace: true });
  }

  return (
    <Page title={isLast ? 'Next brew' : 'Brew'} under={bagTitle(bean, data.roasters)} picture={<CoffeePicture look={look} fly={`log:${brew.id} bag:${brew.bag_id}`} />} to={`/bags/${brew.bag_id}`} look={look} back={true}>
      <SuggestionCard suggestion={suggestion} brew={brew} isLast={isLast} rules={data.rules} before={suggestions.slice(0, at).some((x) => x.kind === 'dialed') ? [] : together.slice(0, at)} />
      {offer && <FilterAnchorCard brew={brew} data={data} asks={false} />}
      {anchor?.brew_id === brew.id && <Banner><strong>This is your filter anchor.</strong><span>New coffees start from it. <Link to="/settings">See your anchors</Link></span></Banner>}
      <Receipt>
        <section className="card">
          <Heading icon="filter">This brew</Heading>
          <p className="subtitle">{longDate(localDate(new Date(brew.timestamp)))}, {timeOfDay(brew.timestamp)}</p>
          <dl className="facts">
            <Fact icon="kettle" name="Coffee and water">{sentence(`${brew.dose_g} g, ${brew.water_g} g at ${brew.water_temp_c} °C`)}</Fact>
            <Fact icon="stopwatch" name="Time">{brew.total_time_s === null ? 'Not timed' : clock(brew.total_time_s)}{target && sentence(`. It should take ${target.map(clock).join('-')}`)}</Fact>
            {method && <Fact icon="flag" name="Method">{method}</Fact>}
            {plan.steep_s !== undefined && <Fact icon="hourglass" name="Valve">Opened at {clock(plan.steep_s)}</Fact>}
            <Fact icon="drop" name="Drained">{DRAWDOWN[brew.drawdown]}</Fact>
            <Fact icon="grinder" name="Grind">{sentence(`${dial(brew.grind_setting)}${brew.grind_rpm === undefined ? '' : ` at ${brew.grind_rpm} RPM`}`)}</Fact>
            <Fact icon="paper" name="Paper">{PAPER[brew.filter_paper] ?? brew.filter_paper}</Fact>
            <Fact icon="book" name="Recipe">{data.rules.fil.recipes.find((r) => r.id === brew.recipe_id)?.name ?? brew.recipe_id}</Fact>
            <Fact icon="spoon" name="Taste">{tasteLine(brew.taste)}</Fact>
            {brew.notes && <Fact icon="note" name="Notes">{brew.notes}</Fact>}
          </dl>
          <div className="buttons">
            <ShareButton what="this brew" text={() => shareEntry(brew, { bean, roasters: data.roasters }, data.rules)} />
            <Link className="button" to={`/brews/${brew.id}/edit`}>Edit</Link>
            <button type="button" className="button danger" onClick={(e) => void remove(e.currentTarget.closest<HTMLElement>('.card')!)}>Delete</button>
          </div>
        </section>
      </Receipt>
      <Compare key={brew.id} entry={brew} data={data} />
      {(isLast || offer) && (
        <div className="action-bar">
          <Link className={offer ? 'button' : 'button primary'} to="/">{offer ? 'Not now' : suggestion.kind === 'dialed' ? 'Done' : 'See the next recipe'}</Link>
          {offer && <button type="button" className="button primary" disabled={saving} onClick={() => { setSaving(true); void saveFilterAnchor(brew, data); }}>Save as my anchor</button>}
        </div>
      )}
      {!isLast && !offer && again && (
        <div className="action-bar">
          <button type="button" className="button primary" onClick={() => { putBack(brew, again, data); navigate('/'); }}><Icon name="dial" />Use again</button>
        </div>
      )}
    </Page>
  );
}

// before: the brews it took to get here, for the first one that is dialed in.
function SuggestionCard({ suggestion: s, brew, isLast, rules, before }: { suggestion: BrewSuggestion; brew: Brew; isLast: boolean; rules: Rules; before: Brew[] }) {
  const { next, variable: changed } = s;
  const dialed = s.kind === 'dialed';
  const justSaved = useNavigationType() === 'REPLACE';
  const opens = (plan: BrewPlan) => clock(valveOpensAt(brew.recipe_id, plan, rules)!);
  const settings = {
    grind: { now: dial(next.grind_setting), was: dial(brew.grind_setting), words: `grind ${dial(next.grind_setting)}` },
    dose: { now: `${next.dose_g} g`, was: `${brew.dose_g} g`, words: `${next.dose_g}\u00a0g of coffee`, more: next.dose_g > brew.dose_g },
    water: { now: `${next.water_g} g`, was: `${brew.water_g} g`, words: `${next.water_g}\u00a0g of water`, more: next.water_g > brew.water_g },
    temperature: { now: `${next.water_temp_c} °C`, was: `${brew.water_temp_c} °C`, words: `${next.water_temp_c}\u00a0°C`, more: next.water_temp_c > brew.water_temp_c },
    // Only when it isn't the recipe's own time.
    ...(next.steep_s !== undefined && { steep: { now: opens(next), was: opens(brew.plan), words: `valve open at ${opens(next)}`, more: valveOpensAt(brew.recipe_id, next, rules)! > valveOpensAt(brew.recipe_id, brew.plan, rules)! } }),
  };
  const stays = next.technique !== undefined && s.technique.length === 0 && defaultRules.fil.techniques[next.technique]?.title;
  return (
    <article className={`card suggestion ${s.kind}`}>
      {dialed && <BeanMark joins={justSaved} />}
      <h2>{sentence(s.title)}</h2>
      <p className="reason">{sentence(s.reason)}</p>
      {isLast && (
        <NextSettings settings={settings} changed={dialed ? null : changed} show={dialed ? 'grind' : changed}>
          {(dialed || changed === 'grind') && <DialRing value={next.grind_setting} earlier={(dialed ? before : [brew]).map((b) => b.grind_setting)} />}
        </NextSettings>
      )}
      {isLast && stays && <p>{stays}, as last time.</p>}
      <p>{!dialed ? sentence(s.explain) : `${before.length > 0 ? `It took ${before.length + 1} brews. ` : ''}Saved for this bag. Repeat it, whatever the time was.`}</p>
      {s.technique.length > 0 && <ol className="technique">{s.technique.map((t) => <li key={t}>{sentence(t)}</li>)}</ol>}
      {s.note && <p className="hint">{sentence(s.note)}</p>}
    </article>
  );
}
