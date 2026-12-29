import { useEffect, useState, type PointerEvent } from 'react';
import { Link } from 'react-router';
import type { Coffee, Line } from '../app/collection';
import { isShot } from '../app/collection';
import { nameStyle } from '../app/fit';
import { putOnCounter } from '../app/picks';
import { leftWords } from '../app/supply';
import { toneOf, toneStyle } from '../app/tone';
import { bagNames, dial, feel, KIND, PROCESS, ROAST, tasteBrief } from '../app/words';
import { BeansDish } from './BeansDish';
import { FreshTrack } from './Freshness';
import { Icon } from './Icon';
import { onSight } from './seen';
import { CupsLeft } from './WhatsLeft';
import { Window } from './Window';

// A coffee as its bag: teeth and a seal at the top, a window with K's photo, a dish
// with its beans once K took a photo of them, how many cups are left, and a line for
// each way K brews it. src/beans.css draws the bag, in the coffee's colour.
// The top opens the coffee's own page, a line the Dial in tab.
export function BagCard({ coffee: { bean, roaster, bag, lines, state, fresh, left } }: { coffee: Coffee }) {
  const names = bagNames(bean, roaster ? [roaster] : []);
  const dialed = lines.some((l) => l.dialed);
  return (
    <article className="bag-card toned" data-card={bean.id} onPointerDown={leanTo} style={{ ...toneStyle(toneOf(bean)), ...nameStyle(names.coffee) }}>
      <i className="foil" />
      <div className="bag-top" ref={onSight}>
        <div className="bag-says">
          <h3><Link to={`/bags/${bag.id}`}>{names.coffee}{bean.buy_again && <BuyAgain />}</Link></h3>
          {names.roaster && <p>{names.roaster}</p>}
          <p>{ROAST[bean.roast_class_resolved]}, {PROCESS[bean.process_normalised].toLowerCase()}{bean.decaf && ', decaf'}</p>
          <FreshTrack of={fresh} />
          {left && <span className="visually-hidden">{leftWords(left)}</span>}
        </div>
        <Window bean={bean} frozen={state === 'frozen'} fly={`bag:${bag.id}`}>
          {bean.beans_photo && <BeansDish bean={bean} />}
          {left && <CupsLeft left={left} />}
          {dialed && <Sticker coffee={bean.id} since={Math.min(...lines.map((l) => l.since ?? Infinity))} />}
        </Window>
      </div>
      <ul className="bag-lines">
        {lines.map((line) => <li key={line.kind}><Link to="/" onClick={() => putOnCounter(bag.id, line.kind)}><DialLine line={line} /><Icon name="next" /></Link></li>)}
      </ul>
    </article>
  );
}

// A coffee K has dialed in while the app was open gets its sticker in front of K, once.
const stuck = new Set<string>();
function Sticker({ coffee, since }: { coffee: string; since: number }) {
  const [now] = useState(since > performance.timeOrigin && !stuck.has(coffee));
  useEffect(() => { stuck.add(coffee); }, [coffee]);
  return <span className={now ? 'sticker is-new' : 'sticker'}>Dialed<br />in</span>;
}

// The bag gives way where the finger is (.bag-card in src/motion.css).
function leanTo({ currentTarget: card, clientX, clientY }: PointerEvent<HTMLElement>) {
  const { left, top, width, height } = card.getBoundingClientRect();
  card.style.setProperty('--lean-x', (((clientX - left) / width) * 2 - 1).toFixed(2));
  card.style.setProperty('--lean-y', (((clientY - top) / height) * 2 - 1).toFixed(2));
}

// Beside a name
export const BuyAgain = () => <><Icon name="heart" /><span className="visually-hidden">, buy again</span></>;

// The numbers that worked, or the last ones K tried.
function DialLine({ line: { kind, entry: e } }: { line: Line }) {
  const name = KIND[kind];
  if (!e) return <><Icon name={kind} /><span className="line-new">{name}, not tried yet</span></>;
  return (
    <>
      <Icon name={kind} />
      <span className="visually-hidden">{name}, grind </span>
      <b className="figure">{dial(e.grind_setting)}</b>
      <span className="line-amounts">{e.dose_g}&nbsp;g to {isShot(e) ? e.yield_g : e.water_g}&nbsp;g</span>
      <span className="line-taste"><i className={`bead ${feel(e.taste)}`} aria-hidden="true" />{tasteBrief(e.taste)}</span>
    </>
  );
}
