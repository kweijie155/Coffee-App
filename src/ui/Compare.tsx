import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { isShot } from '../app/collection';
import type { Data } from '../app/data';
import type { LogEntry } from '../app/log';
import { madeIn } from '../app/recipeCards';
import { besides, firstChoice, compareTwo } from '../app/compareTwo';
import { dial, feel, sentence, tasteLine, timeOfDay } from '../app/words';
import { dayOf } from '../lib/dates';
import { Fact, Heading } from './bits';
import { Icon } from './Icon';
import { RecipePicture } from './RecipePicture';
import { useSeen } from './seen';

const FEW = 4; // to pick from, before "More"

// On the page of a shot or a brew: another one of the same coffee beside it, with what
// is different. Nothing when it is the only one.
export function Compare({ entry, data }: { entry: LogEntry; data: Data }) {
  const others = useMemo(() => besides(entry, [...data.shots, ...data.brews]), [entry, data.shots, data.brews]);
  const [picked, setPicked] = useState<string | null>(null);
  const there = others.find((e) => e.id === picked) ?? firstChoice(entry, others, data.log);
  return there && <Beside here={entry} there={there} others={others} data={data} onPick={setPicked} />;
}

function Beside({ here, there, others, data, onPick }: { here: LogEntry; there: LogEntry; others: LogEntry[]; data: Data; onPick: (id: string) => void }) {
  const box = useRef<HTMLElement>(null);
  const seen = useSeen(box);
  const [every, setEvery] = useState(false);
  const { rows, says } = compareTwo(here, there, data.rules);
  const kind = isShot(here) ? 'shot' : 'brew';
  const differ = rows.filter((r) => r.by !== null || r.name === 'Taste');
  const same = rows.filter((r) => !differ.includes(r));
  const shown = others.filter((e, i) => every || i < FEW || e.id === there.id);
  const twice = (e: LogEntry) => others.some((o) => o.id !== e.id && dayOf(o.timestamp) === dayOf(e.timestamp));
  return (
    <section ref={box} className={seen ? 'card found compare seen' : 'card found compare'}>
      <Heading icon="compare">Compare</Heading>
      <div className="chip-row" role="group" aria-label={`Compare with another ${kind}`}>
        {shown.map((e) => (
          <button key={e.id} type="button" aria-pressed={e.id === there.id} onClick={() => onPick(e.id)}>
            <i className={`bead ${feel(e.taste)}`} aria-hidden="true" />{dayOf(e.timestamp)}{twice(e) && `, ${timeOfDay(e.timestamp)}`} <small>{dial(e.grind_setting)}<span className="visually-hidden">, {tasteLine(e.taste)}</span></small>
          </button>
        ))}
        {shown.length < others.length && <button type="button" className="more-chips" onClick={() => setEvery(true)}>More</button>}
      </div>
      <p className="says" role="status">{says}</p>
      <div key={there.id} className="sides" role="table" aria-label={`The ${kind} of ${dayOf(there.timestamp)}, and this one`}>
        <div role="row" className="sides-head">
          <span role="cell" />
          <span role="columnheader"><RecipePicture made={madeIn(there, data.rules)} />{dayOf(there.timestamp)}</span>
          <span role="columnheader"><RecipePicture made={madeIn(here, data.rules)} />This one</span>
        </div>
        {differ.map((r, i) => (
          <div role="row" key={r.name} data-same={r.by === null || undefined} style={{ '--nth': i } as CSSProperties}>
            <span role="rowheader"><Icon name={r.icon} />{r.name}</span>
            <span role="cell">{sentence(r.there)}</span>
            <span role="cell" className="side-yours"><strong>{sentence(r.here)}</strong>{r.by && r.by !== 'different' && <small>{sentence(r.by)}</small>}</span>
          </div>
        ))}
      </div>
      {same.length > 0 && (
        <details>
          <summary>The same in both</summary>
          <dl className="facts">{same.map((r) => <Fact key={r.name} icon={r.icon} name={r.name}>{sentence(r.here)}</Fact>)}</dl>
        </details>
      )}
    </section>
  );
}
