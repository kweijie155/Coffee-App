import { useLiveQuery } from 'dexie-react-hooks';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { deleteBrew } from '../app/actions';
import { useData } from '../app/data';
import { activeFilterAnchor, brewLogOf, currentBrewLog, filterAnchorCandidate } from '../app/filterLearning';
import { bagTitle, clock, DRAWDOWN, FLAG, PAPER, tasteWords, timeOfDay } from '../app/words';
import { defaultRules, totalTimeRange, valveOpensAt, type BrewSuggestion } from '../engine';
import { localDate, longDate } from '../lib/dates';
import { db } from '../storage/db';
import type { Brew } from '../storage/types';
import { FilterAnchorCard } from '../ui/AnchorCard';
import { BeanMark } from '../ui/BeanMark';
import { Banner, Page } from '../ui/bits';
import { DialStrip } from '../ui/DialStrip';

// One brew, and what to change after it. Opens right after saving a brew, and
// from History.
export function BrewDetails() {
  const { id } = useParams();
  const data = useData();
  const navigate = useNavigate();
  const brew = data.brews.find((b) => b.id === id);
  const bean = brew && data.beans.get(brew.bean_id);
  // Right after saving, the shared data can be a moment behind (see ShotDetails).
  const inDb = useLiveQuery(async () => (id && (await db.brews.get(id))) || null, [id]);
  if (!brew || !bean) return inDb === null ? <Navigate to="/history" replace /> : null;
  const { filter } = data.log;
  const { brews: together, suggestions } = brewLogOf(filter, brew);
  const suggestion = suggestions[together.findIndex((b) => b.id === brew.id)];
  const isLast = currentBrewLog(filter, brew.bag_id).brews.at(-1)?.id === brew.id;
  const anchor = activeFilterAnchor(filter);
  const offer = !anchor && filterAnchorCandidate(filter)?.id === brew.id;
  const { plan } = brew;
  const target = totalTimeRange(brew.recipe_id, plan);
  const method = plan.technique && defaultRules.fil.techniques[plan.technique]?.title;

  async function remove() {
    if (!window.confirm(`Delete this brew? This can't be undone.${anchor?.brew_id === brew!.id ? ' It\'s your filter anchor, so the anchor goes too.' : ''}`)) return;
    await deleteBrew(brew!, data);
    navigate('/history', { replace: true });
  }

  return (
    <Page title={isLast ? 'Next brew' : 'Brew'} back="/history">
      <SuggestionCard suggestion={suggestion} brew={brew} isLast={isLast} />
      {offer && <FilterAnchorCard brew={brew} data={data} />}
      {anchor?.brew_id === brew.id && <Banner><strong>This is your filter anchor.</strong><span>New coffees start from it. <Link to="/settings">See your anchors</Link></span></Banner>}
      <section className="card">
        <h2>This brew</h2>
        <p className="subtitle">{bagTitle(bean, data.roasters)}<br />{longDate(localDate(new Date(brew.timestamp)))}, {timeOfDay(brew.timestamp)}</p>
        <dl className="facts">
          <div><dt>Coffee and water</dt><dd>{`${brew.dose_g}\u00a0g, ${brew.water_g}\u00a0g at ${brew.water_temp_c}\u00a0°C`}</dd></div>
          <div><dt>Time</dt><dd>{brew.total_time_s === null ? 'Not timed' : clock(brew.total_time_s)}{target && <>. It should take <span className="nowrap">{target.map(clock).join('-')}</span></>}</dd></div>
          {method && <div><dt>Method</dt><dd>{method}</dd></div>}
          {plan.steep_s !== undefined && <div><dt>Valve</dt><dd>Opened at {clock(plan.steep_s)}</dd></div>}
          <div><dt>Drained</dt><dd>{DRAWDOWN[brew.drawdown]}</dd></div>
          <div><dt>Grind</dt><dd>{brew.grind_setting}{brew.grind_rpm !== undefined && ` at ${brew.grind_rpm} RPM`}</dd></div>
          <div><dt>Paper</dt><dd>{PAPER[brew.filter_paper] ?? brew.filter_paper}</dd></div>
          <div><dt>Recipe</dt><dd>{defaultRules.fil.recipes.find((r) => r.id === brew.recipe_id)?.name ?? brew.recipe_id}</dd></div>
          <div><dt>Taste</dt><dd>{tasteWords(brew.taste)}{brew.taste.flags?.length ? `. ${brew.taste.flags.map((f) => FLAG[f]).join(', ')}` : ''}</dd></div>
          {brew.notes && <div><dt>Notes</dt><dd>{brew.notes}</dd></div>}
        </dl>
        <div className="buttons">
          <Link className="button" to={`/brews/${brew.id}/edit`}>Edit</Link>
          <button type="button" className="button danger" onClick={() => void remove()}>Delete</button>
        </div>
      </section>
      {isLast && <div className="action-bar"><Link className="button primary" to="/">Back to Today</Link></div>}
    </Page>
  );
}

function SuggestionCard({ suggestion: s, brew, isLast }: { suggestion: BrewSuggestion; brew: Brew; isLast: boolean }) {
  const { next, variable } = s;
  const opens = valveOpensAt(brew.recipe_id, next);
  return (
    <article className={`card suggestion ${s.kind}`}>
      <p className="reason">{s.reason}</p>
      <h2>{s.kind === 'dialed' && <BeanMark />}{s.title}</h2>
      <p>{s.kind === 'dialed' ? 'Repeat these settings. They are saved for this bag, whatever the time was.' : s.explain}</p>
      {s.technique.length > 0 && <ol className="technique">{s.technique.map((t) => <li key={t}>{t}</li>)}</ol>}
      {s.note && <p className="hint">{s.note}</p>}
      {isLast && variable === 'grind' && <DialStrip value={next.grind_setting} previous={brew.grind_setting} />}
      {isLast && (
        <dl className="next-settings">
          <div className={variable === 'grind' ? 'changed' : undefined}><dt>Grinder dial</dt><dd>{next.grind_setting.toFixed(2)}{variable === 'grind' && <small>was {brew.grind_setting.toFixed(2)}</small>}</dd></div>
          <div className={variable === 'dose' ? 'changed' : undefined}><dt>Coffee</dt><dd>{next.dose_g} g{variable === 'dose' && <small>was {brew.dose_g}</small>}</dd></div>
          <div><dt>Water</dt><dd>{next.water_g} g</dd></div>
          <div className={variable === 'temperature' ? 'changed' : undefined}><dt>Temperature</dt><dd>{next.water_temp_c} °C{variable === 'temperature' && <small>was {brew.water_temp_c}</small>}</dd></div>
          {opens !== null && next.steep_s !== undefined && (
            <div className={variable === 'steep' ? 'changed' : undefined}><dt>Open the valve</dt><dd>{clock(opens)}{variable === 'steep' && <small>was {clock(valveOpensAt(brew.recipe_id, brew.plan)!)}</small>}</dd></div>
          )}
        </dl>
      )}
    </article>
  );
}
