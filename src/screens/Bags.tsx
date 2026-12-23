import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useData, useNow, writeStored } from '../app/data';
import { currentLog, recipeFor } from '../app/learning';
import { currentBrewLog } from '../app/filterLearning';
import { newestFirst } from '../app/log';
import { dialedBrew, dialedShot } from '../app/plan';
import { bagNames, bagTitle, clock, dayCount, daysAgo, dial, PROCESS_SHORT, range, ROAST, sentence } from '../app/words';
import { dayOf, daysBetween, localDate, longDate, shortDate } from '../lib/dates';
import { frozenDays, moveBag } from '../storage/bags';
import { db } from '../storage/db';
import type { Bag } from '../storage/types';
import { Icon } from '../ui/Icon';
import { Banner, Page } from '../ui/bits';
import { Trail } from '../ui/LogList';

export function Bags() {
  const { bags, beans, roasters } = useData();
  const today = localDate(useNow(60_000));
  const groups: [string, Bag[]][] = [
    ['Active', bags.filter((b) => b.status === 'active')], ['In the freezer', bags.filter((b) => b.status === 'frozen')], ['Finished', bags.filter((b) => b.status === 'finished')],
  ];
  return (
    <Page title="Bags" action={<Link className="button small" to="/bags/new">Add a bag</Link>}>
      {bags.length === 0 && <section className="empty"><h2>No bags yet</h2><p>Type in what's on the bag, or paste the label text and check it.</p></section>}
      {groups.filter(([, list]) => list.length > 0).map(([name, list]) => (
        <section key={name}>
          <h2 className="list-head">{name}</h2>
          <ul className="list">
            {list.map((b) => {
              const bean = beans.get(b.bean_id);
              return (
                <li key={b.id}>
                  <Link to={`/bags/${b.id}`}>
                    <span className="row-main">
                      <strong className="two-lines">{bagTitle(bean, roasters)}</strong>
                      {bean && <span>{ROAST[bean.roast_class_resolved]}, {PROCESS_SHORT[bean.process_normalised].toLowerCase()}{bean.decaf && ', decaf'}</span>}
                      <span className="row-note">Roasted {shortDate(b.roast_date)}{b.status !== 'finished' && `, ${daysAgo(daysBetween(b.roast_date, today))}`}</span>
                    </span>
                    <Icon name="next" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Page>
  );
}

export function BagDetails() {
  const { id } = useParams();
  const data = useData();
  const navigate = useNavigate();
  const now = useNow(60_000);
  const bag = data.bags.find((b) => b.id === id);
  const bean = bag && data.beans.get(bag.bean_id);
  if (!bag || !bean) return <Navigate to="/bags" replace />;
  const today = localDate(now);
  const { rec } = recipeFor(data.log, bag, bean, now);
  const logged = newestFirst(data.shots, data.brews).filter((e) => e.bag_id === bag.id);
  const shot = dialedShot(currentLog(data.log, bag.id));
  const brew = dialedBrew(currentBrewLog(data.log.filter, bag.id));
  const frozen = frozenDays(bag, today);
  const alt = bean.altitude_masl;
  const { coffee, roaster } = bagNames(bean, data.roasters);
  const move = (to: Bag['status']) => void db.bags.put(moveBag(bag, to, today));

  return (
    <Page title={coffee} under={roaster} back="/bags">
      {rec.rest_warning && bag.status !== 'finished' && <Banner tone="warn"><strong>Still fresh.</strong> {rec.rest_warning}.</Banner>}
      {bag.status === 'active' && <button type="button" className="button primary wide" onClick={() => { writeStored('bag', bag.id); navigate('/'); }}>Use this bag today</button>}
      {([['Shots', logged.filter((e) => 'yield_g' in e)], ['Brews', logged.filter((e) => !('yield_g' in e))]] as const).map(([name, list]) => list.length > 0 && (
        <section key={name}>
          <h2 className="list-head">{name} of this bag</h2>
          <Trail entries={list} day={(e) => dayOf(e.timestamp)} />
        </section>
      ))}
      <section className="card">
        <h2>Bag</h2>
        <dl className="facts">
          <div><dt>Roasted</dt><dd>{longDate(bag.roast_date)}, {daysAgo(daysBetween(bag.roast_date, today))}</dd></div>
          {bag.status !== 'finished' && <div><dt>Age in your climate</dt><dd>{dayCount(rec.espresso.effective_age_days)}</dd></div>}
          {frozen > 0 && <div><dt>In the freezer</dt><dd>{dayCount(frozen)}, not counted in its age</dd></div>}
          {bag.open_date && <div><dt>Opened</dt><dd>{longDate(bag.open_date)}</dd></div>}
          {bag.finished_date && <div><dt>Finished</dt><dd>{longDate(bag.finished_date)}</dd></div>}
          {bag.net_weight_g !== null && <div><dt>Weight</dt><dd>{bag.net_weight_g} g</dd></div>}
          {bag.best_before && <div><dt>Best before</dt><dd>{bag.best_before}</dd></div>}
          <div><dt>Dialed espresso</dt><dd>{shot ? sentence(`Grind ${dial(shot.grind_setting)}, ${shot.dose_g} g in, ${shot.yield_g} g out, ${shot.time_s} s`) : 'Not yet'}</dd></div>
          <div><dt>Dialed filter</dt><dd>{brew ? sentence(`Grind ${dial(brew.grind_setting)}, ${brew.dose_g} g to ${brew.water_g} g at ${brew.water_temp_c} °C${brew.total_time_s === null ? '' : `, ${clock(brew.total_time_s)}`}`) : 'Not yet'}</dd></div>
        </dl>
        <div className="buttons">
          {bag.status !== 'active' && <button type="button" className="button" onClick={() => move('active')}>{bag.status === 'frozen' ? 'Take out of the freezer' : 'Open again'}</button>}
          {bag.status === 'active' && <button type="button" className="button" onClick={() => move('frozen')}>Move to the freezer</button>}
          {bag.status !== 'finished' && <button type="button" className="button" onClick={() => move('finished')}>Finish bag</button>}
        </div>
      </section>
      <section className="card">
        <div className="section-head"><h2>Coffee</h2><Link className="link" to={`/bags/${bag.id}/edit`}>Edit</Link></div>
        <dl className="facts">
          <div><dt>Roast level</dt><dd>{ROAST[bean.roast_class_resolved]}</dd></div>
          <div><dt>Process</dt><dd>{PROCESS_SHORT[bean.process_normalised]}</dd></div>
          {[['Origin', bean.origin_country], ['Region', bean.region], ['Producer', bean.producer_or_farm], ['Variety', bean.variety]].map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          {alt.min !== null && <div><dt>Altitude</dt><dd>{alt.max !== null && alt.max !== alt.min ? range([alt.min, alt.max], 'masl') : `${alt.min} masl`}{alt.defaulted_from_origin && ' (typical for this origin)'}</dd></div>}
          <div><dt>Species</dt><dd>{bean.species.map((s) => s[0].toUpperCase() + s.slice(1)).join(', ')}</dd></div>
          {bean.decaf && <div><dt>Decaf</dt><dd>Yes</dd></div>}
          {[['Tasting notes', bean.tasting_notes], ["Roaster's recipe", bean.roaster_recipe], ['Notes', bean.notes]].map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>
    </Page>
  );
}
