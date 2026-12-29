import { useMemo, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { beanLook } from '../app/beanLook';
import { collection, type Coffee } from '../app/collection';
import { useData, useNow } from '../app/data';
import { about, grown, PLACES, placeOf, REGIONS, shortName, type Place, type RegionId } from '../app/places';
import { bagNames } from '../app/words';
import { BuyAgain } from '../ui/BagCard';
import { Page } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { Icon } from '../ui/Icon';
import { onSight } from '../ui/seen';
import { WorldMap } from '../ui/WorldMap';

const REGION_IDS = Object.keys(REGIONS).filter((id) => id !== 'world') as RegionId[];
const of = (region: RegionId) => PLACES.filter((p) => p.region === region);
const STATE = { active: 'Open', frozen: 'In the freezer', finished: 'Finished' };

// Where K's coffees grew. First the whole world, then one part of it close up, with the
// coffees from the place K picks. What is shown is in the address (?at=africa, ?at=Kenya),
// so the way back goes out to the world again, and is still there after a look at a coffee.
export function Places() {
  const data = useData();
  const now = useNow(3_600_000);
  const [params, setParams] = useSearchParams();
  const fromWorld = Boolean(useLocation().state?.fromWorld); // the way back leads there
  const navigate = useNavigate();
  const at = params.get('at') ?? '';
  const all = useMemo(() => collection(data, now), [data, now]);
  const { lit, blends, elsewhere, unknown } = useMemo(() => grown(all), [all]);
  const many = (p: Place) => lit.get(p.name)?.length ?? 0;
  const region = REGION_IDS.find((id) => id === at) ?? placeOf(at)?.region;
  // Without a tap: the place with the most coffees
  const chosen = region && (placeOf(at) ?? of(region).reduce((best, p) => (many(p) > many(best) ? p : best)));
  const go = (to: string) => setParams({ at: to }, region ? { replace: true, state: { fromWorld } } : { state: { fromWorld: true } });
  const out = () => (fromWorld ? navigate(-1) : setParams({}, { replace: true }));
  const apart = [
    blends.length > 0 && `${blends.length} ${blends.length === 1 ? 'blend' : 'blends'}`,
    elsewhere.length > 0 && `${elsewhere.length} from ${elsewhere.length === 1 ? 'a country' : 'countries'} the app doesn't know`,
  ].filter(Boolean);
  return (
    <Page title="Where they grew" back={true} className="places">
      <div className="world-panel" data-card="world">
        <WorldMap lit={lit} region={region} chosen={chosen?.name} onPick={(p) => go(region ? p.name : p.region)} ways />
        {region
          ? <button type="button" className="world-out" onClick={out}><Icon name="globe" />World</button>
          : <p className="world-sum"><b>{lit.size}</b> of {PLACES.length} origins</p>}
      </div>
      {region ? (
        <>
          <div className="list-head"><h2>{REGIONS[region].name}</h2><p>{of(region).filter(many).length} of {of(region).length}</p></div>
          <div className="chip-row">
            {of(region).sort((a, b) => many(b) - many(a)).map((p, i) => (
              <button key={p.name} style={{ '--nth': i } as CSSProperties} type="button" className={many(p) ? undefined : 'none-yet'} aria-pressed={p === chosen} onClick={() => go(p.name)}>{shortName(p)}{many(p) > 0 && <b>{many(p)}</b>}<span className="visually-hidden">{many(p) ? '' : ', none yet'}</span></button>
            ))}
          </div>
          <OnePlace key={chosen!.name} place={chosen!} coffees={lit.get(chosen!.name) ?? []} />
        </>
      ) : (
        <>
          <ul className="regions">
            {REGION_IDS.map((id) => (
              <li key={id}>
                <button type="button" onClick={() => go(id)}>
                  <strong>{REGIONS[id].name}</strong>
                  <span className="region-beads" aria-hidden="true">{of(id).sort((a, b) => many(b) - many(a)).map((p, i) => <i key={p.name} className={many(p) ? 'lit' : undefined} style={{ '--nth': i } as CSSProperties} />)}</span>
                  <span>{of(id).filter(many).length} of {of(id).length}</span>
                </button>
              </li>
            ))}
          </ul>
          {apart.length > 0 && <p className="hint">Not on the map: {apart.join(' and ')}.</p>}
          {unknown.length > 0 && <p className="hint">No origin yet: {unknown.slice(0, 5).map((c, i) => <span key={c.bean.id}>{i > 0 && ', '}<Link to={`/bags/${c.bag.id}/edit`}>{bagNames(c.bean, data.roasters).coffee}</Link></span>)}. Add it, and it lights up on the map.</p>}
        </>
      )}
    </Page>
  );
}

function OnePlace({ place, coffees }: { place: Place; coffees: Coffee[] }) {
  const { regions, metres: [low, high] } = about(place);
  return (
    <section className="card place">
      <h2>{place.name}</h2>
      {coffees.length === 0 && <p>None from here yet.</p>}
      {coffees.length > 0 && (
        <ul ref={onSight}>
          {coffees.map(({ bean, bag, roaster, state }, i) => (
            <li key={bean.id} style={{ '--nth': Math.min(i, 6) } as CSSProperties}>
              <Link to={`/bags/${bag.id}`}>
                <CoffeePicture look={beanLook(bean)} fly={`bag:${bag.id}`} />
                <span className="row-main"><strong className="two-lines">{bagNames(bean, roaster ? [roaster] : []).coffee}{bean.buy_again && <BuyAgain />}</strong><span className="row-note">{[roaster?.name, STATE[state]].filter(Boolean).join(', ')}</span></span>
                <Icon name="next" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="place-fact"><Icon name="pin" />{regions.length > 0 ? `On a bag it can say ${regions.slice(0, -1).join(', ')}${regions.length > 1 ? ' or ' : ''}${regions.at(-1)}.` : 'The app knows no regions here yet.'}</p>
      <p className="place-fact"><Icon name="mountain" />Usually grown at {low} to {high} m.</p>
    </section>
  );
}
