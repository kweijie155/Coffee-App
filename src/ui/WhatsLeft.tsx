import type { CSSProperties, ReactNode } from 'react';
import { isLow, leftWords, type Left, type Shelf, type Supply } from '../app/supply';
import { dayCount, ROAST } from '../app/words';
import { dayOf, longDate } from '../lib/dates';
import { defaultRules } from '../engine';
import { db } from '../storage/db';
import type { Bag, Bean } from '../storage/types';
import { Heading } from './bits';
import { Icon, type IconName } from './Icon';
import { Jar } from './Jar';
import { SavedNumber } from './SavedNumber';

// On the window of a bag: how many cups are in it, inside a ring that empties. The
// words of the card say it for VoiceOver.
export function CupsLeft({ left }: { left: Left }) {
  const { cups, g } = left;
  return (
    <span className={isLow(left) ? 'cups-left low' : 'cups-left'} style={{ '--share': left.share } as CSSProperties}>
      <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" /><circle className="cups-way" cx="24" cy="24" r="21" pathLength="1" /></svg>
      <span><b>{cups ?? Math.round(g)}</b>{cups === null ? 'g' : cups === 1 ? 'cup' : 'cups'}</span>
    </span>
  );
}

const A_FEW = 0.14; // in the jar, while the app doesn't know
const Line = ({ icon, children }: { icon: IconName; children: ReactNode }) => <li><Icon name={icon} /><span>{children}</span></li>;

// On the coffee's own page: a jar with what is left, how long it lasts, and the roast
// date to look for on the next bag.
export function WhatsLeft({ bean, bag, left }: { bean: Bean; bag: Bag; left: Supply | null }) {
  const rest = defaultRules.esp.min_rest_days[bean.roast_class_resolved];
  function weigh(g: number | null) {
    if (g === (bag.weighed?.g ?? null)) return;
    const { weighed: _before, ...rest } = bag;
    void db.bags.put(g === null ? rest : { ...rest, weighed: { g, at: new Date().toISOString() } });
  }
  return (
    <section className="card whats-left">
      <Heading icon="scale">What's left</Heading>
      <div className="left-head">
        <Jar roast={bean.roast_class_resolved} share={left?.share ?? A_FEW} />
        <div>
          {left ? (
            <>
              <p className="left-cups">{left.cups ? <><b className="figure">{left.cups}</b> {left.cups === 1 ? 'cup' : 'cups'}</> : leftWords(left)}</p>
              {left.g > 0 && <p>{left.cups !== null && 'About '}{Math.round(left.g)}&nbsp;g{bag.net_weight_g !== null && ` of ${bag.net_weight_g}\u00a0g`}</p>}
            </>
          ) : <p>This bag has no weight yet, so the app can't count what's left.</p>}
          {left?.g === 0 && <p>If it is, tap Finish bag below.</p>}
        </div>
      </div>
      {left && left.g > 0 && (
        <ul className="left-facts">
          {left.until && <Line icon="calendar">Lasts until about <strong>{longDate(left.until)}</strong>, as you use it now.</Line>}
          {left.roast_by && <Line icon="bags">For the next one, look for a roast date of <strong>{longDate(left.roast_by)}</strong> or earlier. It needs {dayCount(rest)} of rest.</Line>}
          {left.late > 0 && <Line icon="clock">{leftWords({ ...left, cups: left.late }).replace(' left', '')} will come after its best days. The freezer stops the clock.</Line>}
          {!left.until && bag.status === 'active' && <Line icon="calendar">Use it on {defaultRules.esp.supply.min_days_used} different days, and the app says how long it lasts.</Line>}
        </ul>
      )}
      <details open={!left}>
        <summary>{left ? 'Not right? Weigh the beans' : 'Weigh the beans'}</summary>
        <SavedNumber
          key={bag.weighed?.at ?? 'none'} label="Beans in the bag now" unit="g" saved={bag.weighed?.g ?? null} valid={(g) => g >= 0} problem="Enter grams, for example 120." onSave={weigh}
          hint={bag.weighed ? `Weighed on ${dayOf(bag.weighed.at)}. The app counts on from there. Leave it empty to go by the weight on the bag.` : 'The app counts on from there, with every shot and brew you log.'}
        />
      </details>
    </section>
  );
}

// Over the bags on the Beans tab: all open ones together, and when to buy.
export function ShelfLeft({ shelf }: { shelf: Shelf }) {
  const until = <>Yours lasts until about {longDate(shelf.until)}.</>;
  return (
    <section className={shelf.soon ? 'shelf-left soon' : 'shelf-left'}>
      <Jar roast={shelf.roast} share={shelf.share} />
      <div>
        <h2>{shelf.soon ? 'Time for the next bag' : `Coffee until about ${longDate(shelf.until)}`}</h2>
        <p>{shelf.soon && until} Next bag: roasted {longDate(shelf.roast_by)} or earlier, so it has its {dayCount(shelf.rest)} of rest{` (${ROAST[shelf.roast].toLowerCase()})`}.</p>
        {shelf.frozen_g > 0 && <p>You also have {Math.round(shelf.frozen_g)}&nbsp;g in the freezer.</p>}
      </div>
    </section>
  );
}
