import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Data } from '../app/data';
import { freshness } from '../app/freshness';
import { toneOf, toneStyle } from '../app/tone';
import { bagNames } from '../app/words';
import { shortDate } from '../lib/dates';
import type { Bag } from '../storage/types';
import { AddBag } from './AddBag';
import { useGhost } from './ghost';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Window } from './Window';

// The coffee K has out, as the top of its bag. Its name opens the list of all open
// bags, its photo the coffee's own page. children: what else to know about it.
export function CoffeeInUse({ data, bags, bag, now, onPick, children }: { data: Data; bags: Bag[]; bag: Bag; now: Date; onPick: (id: string) => void; children?: ReactNode }) {
  const [picking, setPicking] = useState(false);
  const bean = data.beans.get(bag.bean_id)!;
  const { coffee, roaster } = bagNames(bean, data.roasters);
  return (
    <>
      <OnTheCounter key={bag.id}>
        <header className="bag-card in-use toned" data-card={bean.id} style={toneStyle(toneOf(bean))}>
          <i className="foil" />
          <h1 className="visually-hidden">Dial in</h1>
          <button type="button" className="in-use-pick" aria-haspopup="dialog" onClick={() => setPicking(true)}>
            <span className="in-use-name"><strong>{coffee}</strong><Icon name="down" /></span>
            {roaster && <span className="in-use-roaster">{roaster}</span>}
            <span className="visually-hidden">, use another coffee</span>
          </button>
          <div className="in-use-line"><p>{dayAndWords(bean, bag, now)}</p>{children}</div>
          <Link className="in-use-photo" to={`/bags/${bag.id}`} aria-label={`About ${coffee}`}><Window bean={bean} size="s" frozen={bag.status === 'frozen'} fly={`bag:${bag.id}`} /></Link>
        </header>
      </OnTheCounter>
      <Sheet title="Which coffee?" open={picking} onClose={() => setPicking(false)}>
        <ul className="which">
          {bags.map((b) => <li key={b.id}><Choose data={data} bags={bags} bag={b} now={now} chosen={b === bag} onPick={() => { setPicking(false); onPick(b.id); }} /></li>)}
        </ul>
        <AddBag />
      </Sheet>
    </>
  );
}

const dayAndWords = (bean: Parameters<typeof freshness>[0], bag: Bag, now: Date) => {
  const { day, words, frozen } = freshness(bean, bag, now);
  return frozen ? words : `Day\u00a0${day}. ${words}`;
};

// One bag in the list. Two bags of the same coffee are told apart by their roast dates.
function Choose({ data, bags, bag, now, chosen, onPick }: { data: Data; bags: Bag[]; bag: Bag; now: Date; chosen: boolean; onPick: () => void }) {
  const bean = data.beans.get(bag.bean_id)!;
  const { coffee, roaster } = bagNames(bean, data.roasters);
  const twice = bags.some((b) => b !== bag && b.bean_id === bag.bean_id);
  return (
    <button type="button" className="toned" style={toneStyle(toneOf(bean))} aria-current={chosen || undefined} onClick={onPick}>
      <Window bean={bean} size="s" frozen={bag.status === 'frozen'} />
      <span>
        <strong>{coffee}</strong>
        <span>{twice ? `Roasted ${shortDate(bag.roast_date)}` : roaster}</span>
        <span>{dayAndWords(bean, bag, now)}</span>
      </span>
      {chosen && <Icon name="check" />}
    </button>
  );
}

// When it is another one, this bag is lifted away and the next is put down.
function OnTheCounter({ children }: { children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  useGhost(place, 'bag-away');
  return <div ref={place} className="on-counter">{children}</div>;
}
