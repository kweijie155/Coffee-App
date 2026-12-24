import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { beanLook } from '../app/beanLook';
import { useData, useNow, writeStored } from '../app/data';
import { currentLog, recipeFor } from '../app/learning';
import { currentBrewLog } from '../app/filterLearning';
import { newestFirst } from '../app/log';
import { usePicks } from '../app/picks';
import { dialedBrew, dialedShot } from '../app/plan';
import { bagNames, clock, dayCount, daysAgo, dial, PROCESS, range, ROAST, sentence } from '../app/words';
import { dayOf, daysBetween, localDate, longDate, shortDate } from '../lib/dates';
import { frozenDays, moveBag } from '../storage/bags';
import { db } from '../storage/db';
import type { Bag } from '../storage/types';
import { Banner, Fact, Heading, Page } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { Flavours } from '../ui/Flavours';
import { Icon } from '../ui/Icon';
import { Trail } from '../ui/LogList';
import { RecipeRow } from '../ui/RecipeRow';
import { Shelf } from '../ui/Scenes';

export function Bags() {
  const { bags, beans, roasters } = useData();
  const today = localDate(useNow(60_000));
  const groups: [string, Bag[]][] = [
    ['Active', bags.filter((b) => b.status === 'active')], ['In the freezer', bags.filter((b) => b.status === 'frozen')], ['Finished', bags.filter((b) => b.status === 'finished')],
  ];
  return (
    <Page title="Bags" action={<Link className="button small" to="/bags/new">Add a bag</Link>}>
      {bags.length === 0 && <section className="empty"><Shelf /><h2>No bags yet</h2><p>Type in what's on the bag, or paste the label text and check it.</p></section>}
      {groups.filter(([, list]) => list.length > 0).map(([name, list]) => (
        <section key={name}>
          <h2 className="list-head">{name}</h2>
          <ul className="list">
            {list.map((b) => {
              const bean = beans.get(b.bean_id);
              const { coffee, roaster } = bagNames(bean, roasters);
              const days = daysBetween(b.roast_date, today);
              return (
                <li key={b.id}>
                  <Link to={`/bags/${b.id}`}>
                    {bean && <CoffeePicture look={beanLook(bean, b.status)} fly={`bag:${b.id}`} />}
                    <span className="row-main">
                      <strong className="two-lines">{coffee}</strong>
                      {roaster && <span className="row-note">{roaster}</span>}
                      {bean && <span>{ROAST[bean.roast_class_resolved]}, {PROCESS[bean.process_normalised].toLowerCase()}{bean.decaf && ', decaf'}</span>}
                      {b.status === 'finished' && <span className="row-note">Roasted {shortDate(b.roast_date)}</span>}
                    </span>
                    {b.status !== 'finished' && <span className="row-figure"><span className="figure">{days}</span><small>{days === 1 ? 'day' : 'days'}<span className="visually-hidden"> off roast</span></small></span>}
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
  const { pick } = usePicks(id);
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
  const look = beanLook(bean, bag.status);
  const move = (to: Bag['status']) => void db.bags.put(moveBag(bag, to, today));

  return (
    <Page title={coffee} under={roaster} picture={<CoffeePicture look={look} size="l" fly={`bag:${bag.id}`} />} look={look} back="/bags" className="bag-page">
      {bean.tasting_notes && <Flavours notes={bean.tasting_notes} />}
      {rec.rest_warning && bag.status !== 'finished' && <Banner tone="warn"><strong>Still fresh.</strong> {rec.rest_warning}.</Banner>}
      {bag.status === 'active' && <button type="button" className="button primary wide" onClick={() => { writeStored('bag', bag.id); navigate('/'); }}>Use this bag today</button>}
      {([['Shots', logged.filter((e) => 'yield_g' in e)], ['Brews', logged.filter((e) => !('yield_g' in e))]] as const).map(([name, list]) => list.length > 0 && (
        <section key={name}>
          <h2 className="list-head">{name} of this bag</h2>
          <Trail entries={list} day={(e) => dayOf(e.timestamp)} />
        </section>
      ))}
      <section className="card">
        <Heading icon="bags">Bag</Heading>
        <dl className="facts">
          <Fact icon="calendar" name="Roasted">{longDate(bag.roast_date)}, {daysAgo(daysBetween(bag.roast_date, today))}</Fact>
          {bag.status !== 'finished' && <Fact icon="hourglass" name="Age in your climate">{dayCount(rec.espresso.effective_age_days)}</Fact>}
          {frozen > 0 && <Fact icon="snow" name="In the freezer">{dayCount(frozen)}, not counted in its age</Fact>}
          {bag.open_date && <Fact icon="calendar" name="Opened">{longDate(bag.open_date)}</Fact>}
          {bag.finished_date && <Fact icon="flag" name="Finished">{longDate(bag.finished_date)}</Fact>}
          {bag.net_weight_g !== null && <Fact icon="scale" name="Weight">{bag.net_weight_g} g</Fact>}
          {bag.best_before && <Fact icon="clock" name="Best before">{bag.best_before}</Fact>}
          <Fact icon="espresso" name="Dialed espresso">{shot ? sentence(`Grind ${dial(shot.grind_setting)}, ${shot.dose_g} g in, ${shot.yield_g} g out, ${shot.time_s} s`) : 'Not yet'}</Fact>
          <Fact icon="filter" name="Dialed filter">{brew ? sentence(`Grind ${dial(brew.grind_setting)}, ${brew.dose_g} g to ${brew.water_g} g at ${brew.water_temp_c} °C${brew.total_time_s === null ? '' : `, ${clock(brew.total_time_s)}`}`) : 'Not yet'}</Fact>
        </dl>
        <div className="buttons">
          {bag.status !== 'active' && <button type="button" className="button" onClick={() => move('active')}>{bag.status === 'frozen' ? 'Take out of the freezer' : 'Open again'}</button>}
          {bag.status === 'active' && <button type="button" className="button" onClick={() => move('frozen')}>Move to the freezer</button>}
          {bag.status !== 'finished' && <button type="button" className="button" onClick={() => move('finished')}>Finish bag</button>}
        </div>
      </section>
      <section className="card">
        <Heading icon="book">Recipes</Heading>
        <div className="recipe-rows">
          {(['espresso', 'filter'] as const).map((kind) => <RecipeRow key={kind} to={`/bags/${bag.id}/recipes`} bean={bean} kind={kind} icon={kind} onOpen={() => pick({ mode: kind })} />)}
        </div>
      </section>
      <section className="card">
        <div className="section-head"><Heading icon="bean">Coffee</Heading><Link className="link" to={`/bags/${bag.id}/edit`}>Edit</Link></div>
        <dl className="facts">
          <Fact icon="flame" name="Roast level">{ROAST[bean.roast_class_resolved]}</Fact>
          <Fact icon="drop" name="Process">{PROCESS[bean.process_normalised]}</Fact>
          {bean.origin_country && <Fact icon="globe" name="Origin">{bean.origin_country}</Fact>}
          {bean.region && <Fact icon="pin" name="Region">{bean.region}</Fact>}
          {bean.producer_or_farm && <Fact icon="person" name="Producer">{bean.producer_or_farm}</Fact>}
          {bean.variety && <Fact icon="sprout" name="Variety">{bean.variety}</Fact>}
          {alt.min !== null && <Fact icon="mountain" name="Altitude">{alt.max !== null && alt.max !== alt.min ? range([alt.min, alt.max], 'masl') : `${alt.min} masl`}{alt.defaulted_from_origin && ' (typical for this origin)'}</Fact>}
          <Fact icon="bean" name="Species">{bean.species.map((s) => s[0].toUpperCase() + s.slice(1)).join(', ')}</Fact>
          {bean.decaf && <Fact icon="moon" name="Decaf">Yes</Fact>}
          {bean.tasting_notes && <Fact icon="spoon" name="Tasting notes">{bean.tasting_notes}</Fact>}
          {bean.roaster_recipe && <Fact icon="book" name="Roaster's recipe">{bean.roaster_recipe}</Fact>}
          {bean.notes && <Fact icon="note" name="Notes">{bean.notes}</Fact>}
        </dl>
      </section>
    </Page>
  );
}
