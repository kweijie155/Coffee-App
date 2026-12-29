import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { beanLook } from '../app/beanLook';
import { chips, collection, pick, type Coffee, type Order } from '../app/collection';
import { useData, useNow } from '../app/data';
import { shelfSupply } from '../app/supply';
import { toneOf, toneStyle } from '../app/tone';
import { bagNames } from '../app/words';
import { AddBag, FirstBag } from '../ui/AddBag';
import { BagCard, BuyAgain } from '../ui/BagCard';
import { Choice, Page, SearchField } from '../ui/bits';
import { CoffeePicture } from '../ui/CoffeePicture';
import { useGlide } from '../ui/glide';
import { Icon } from '../ui/Icon';
import { PlacesCard } from '../ui/PlacesCard';
import { Shelf } from '../ui/Scenes';
import { onSight } from '../ui/seen';
import { ShelfLeft } from '../ui/WhatsLeft';

// What K looks for. Kept while the app is open, so it is still there on the way back
// from a coffee, and gone the next day.
interface Find { open: boolean; chip: string | null; text: string; order: Order }
let find: Find = { open: false, chip: null, text: '', order: 'last' };
function useFind(): [Find, (change: Partial<Find>) => void] {
  const [now, set] = useState(find);
  return [now, (change) => set(find = { ...now, ...change })];
}
const PARTS = '.find, .beans > :is(.chip-row, p), .bag-card, section > h2, .shelf > li'; // what moves, when K looks for something
const FEW = 8; // chips, until K asks for more. The others can be typed as well
const ORDERS: { value: Order; label: string }[] = [{ value: 'last', label: 'Last used' }, { value: 'fresh', label: 'Freshest' }, { value: 'name', label: 'Name' }];

// The collection: a card for each coffee K has, and a shelf for the ones that are
// finished.
export function Beans() {
  const data = useData();
  const now = useNow(60_000);
  const [{ open, chip, text, order }, set] = useFind();
  const all = useMemo(() => collection(data, now), [data, now]);
  const groups = useMemo(() => chips(all), [all]);
  const shelf = useMemo(() => shelfSupply(data, now), [data, now]);
  const found = useMemo(() => pick(all, { chip, text, order }), [all, chip, text, order]);
  const of = (state: Coffee['state']) => found.filter((c) => c.state === state);
  const [active, frozen, finished] = [of('active'), of('frozen'), of('finished')];
  const chosen = groups.find((g) => g.id === chip);
  const [every, setEvery] = useState(false);
  const short = !every && groups.length > FEW + 1;
  const glide = useGlide(PARTS, `${open} ${chip} ${text} ${order} ${every}`);
  const look = (change: Partial<Find>) => { glide(); set(change); };

  return (
    <Page title="Beans" className="beans" action={(
      <>
        {all.length > 1 && <button type="button" className="icon-button" aria-expanded={open} aria-label="Search and sort" onClick={() => look({ open: !open })}><Icon name="search" /></button>}
        {all.length > 0 && <AddBag />}
      </>
    )}>
      {all.length === 0 && <section className="empty"><Shelf /><h2>No beans yet</h2><p>Take a photo of a coffee bag, and the app fills in the rest.</p><FirstBag /></section>}
      {open && (
        <section className="find">
          <SearchField label="Search your beans" placeholder="Name, roaster, country, flavour" value={text} onChange={(typed) => set({ text: typed })} />
          <Choice label="Order" hideLabel options={ORDERS} value={order} onChange={(to) => look({ order: to })} />
          {groups.length > 0 && (
            <div className="chip-row">
              {groups.filter((g, i) => !short || i < FEW || g.id === chip).map((g) => <button key={g.id} type="button" aria-pressed={g.id === chip} onClick={() => look({ chip: g.id === chip ? null : g.id })}>{g.label} <small>{g.count}</small></button>)}
              {short && <button type="button" className="more-chips" onClick={() => { glide(); setEvery(true); }}>More</button>}
            </div>
          )}
        </section>
      )}
      {!open && (chosen || text.trim()) && (
        <div className="chip-row">
          {chosen && <button type="button" aria-pressed="true" onClick={() => look({ chip: null })}>{chosen.label}<Icon name="close" /><span className="visually-hidden">, show all</span></button>}
          {text.trim() && <button type="button" aria-pressed="true" onClick={() => look({ text: '' })}>{text.trim()}<Icon name="close" /><span className="visually-hidden">, show all</span></button>}
        </div>
      )}
      {all.length > 0 && found.length === 0 && <p role="status">No coffee like that. <button type="button" className="link" onClick={() => look({ chip: null, text: '' })}>Show all</button></p>}
      {shelf && !chosen && !text.trim() && <ShelfLeft shelf={shelf} />}
      {active.length > 0 && <section className="cards"><h2 className="visually-hidden">Open</h2>{active.map((c) => <BagCard key={c.bean.id} coffee={c} />)}</section>}
      {frozen.length > 0 && <section className="cards"><h2>In the freezer</h2>{frozen.map((c) => <BagCard key={c.bean.id} coffee={c} />)}</section>}
      {finished.length > 0 && <section><h2>Finished</h2><FinishedShelf coffees={finished} /></section>}
      {!chosen && !text.trim() && <PlacesCard coffees={all} />}
    </Page>
  );
}

// The ones K finished, in their own colours, three on a board.
const FinishedShelf = ({ coffees }: { coffees: Coffee[] }) => (
  <ul className="shelf">
    {coffees.map(({ bean, bag, roaster }) => (
      <li key={bean.id} ref={onSight}>
        <Link to={`/bags/${bag.id}`} style={toneStyle(toneOf(bean))}>
          <CoffeePicture look={beanLook(bean)} size="m" fly={`bag:${bag.id}`} />
          <span className="shelf-name">{bagNames(bean, roaster ? [roaster] : []).coffee}{bean.buy_again && <BuyAgain />}</span>
        </Link>
      </li>
    ))}
  </ul>
);
