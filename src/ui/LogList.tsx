import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { beanLook } from '../app/beanLook';
import type { LogEntry } from '../app/log';
import { bagNames, clock, dial, DRINK, tasteLine } from '../app/words';
import { defaultRules, DRAINED, type Taste } from '../engine';
import type { Bean, Roaster } from '../storage/types';
import { CoffeePicture } from './CoffeePicture';
import { Icon } from './Icon';
import { useSeen } from './seen';

// Shots and brews in one list. The sign on the bag says which, and so do the words
// behind it. Taste and grind stand out: they are what K looks back for.
export function LogList({ entries, beans, roasters }: { entries: LogEntry[]; beans: Map<string, Bean>; roasters: Roaster[] }) {
  return (
    <ul className="list">
      {entries.map((e) => {
        const bean = beans.get(e.bean_id);
        const shot = 'yield_g' in e;
        return (
          <li key={e.id}>
            <LogRow entry={e} mark={bean && <CoffeePicture look={beanLook(bean)} fly={`log:${e.id}`} mark={<Icon name={shot ? 'espresso' : 'filter'} />} />}>
              <strong className="two-lines"><span className="visually-hidden">{shot ? 'Espresso' : 'Filter'}: </span>{bagNames(bean, roasters).coffee}</strong>
              <span className="row-taste"><i className={`bead ${feel(e.taste)}`} aria-hidden="true" />{tasteLine(e.taste)}</span>
            </LogRow>
          </li>
        );
      })}
    </ul>
  );
}

// The shots, or the brews, of one bag, newest first. Each has a bead where its
// grind is, finer to the left, in the colour of its taste button. The line shows
// how the grind moved from one to the next, and where it came to rest: it is drawn
// from the oldest to the newest, once K can see it.
const STEPS = 8; // the column is at least this many steps wide, so one step looks small
const FIRST = 6; // rows until K asks for more, so what is below them stays near
export function Trail({ entries, day }: { entries: LogEntry[]; day: (e: LogEntry) => string }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const seen = useSeen(list);
  const long = entries.length > FIRST + 2; // for one or two more, a button saves nothing
  const grinds = entries.map((e) => e.grind_setting);
  const [finest, coarsest] = [Math.min(...grinds), Math.max(...grinds)];
  const width = Math.max(STEPS * defaultRules.gear.grinder.dial.step_unit, coarsest - finest);
  const x = grinds.map((g) => 50 + ((g - (finest + coarsest) / 2) / width) * 76); // in percent
  const half = (i: number, to: number) => (x[to] === undefined ? x[i] : (x[i] + x[to]) / 2);
  return (
    <>
      {entries.length > 1 && <p className="trail-ends" aria-hidden="true"><span>finer</span><span>coarser</span></p>}
      <ul ref={list} className={seen ? 'list trails drawn' : 'list trails'}>
        {entries.slice(0, long && !all ? FIRST : undefined).map((e, i, shown) => (
          <li key={e.id} style={{ '--from': (shown.length - 1 - i) / shown.length, '--part': 1 / shown.length } as CSSProperties}>
            <LogRow entry={e} day={day(e)} mark={(
              <span className={entries.length > 1 ? 'trail' : 'trail one'} aria-hidden="true">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d={`M${half(i, i - 1)} ${i === 0 ? 50 : 0}L${x[i]} 50L${half(i, i + 1)} ${i === entries.length - 1 ? 50 : 100}`} /></svg>
                <i className={`bead ${feel(e.taste)}`} style={{ left: `${x[i]}%` }} />
              </span>
            )}>
              <strong>{tasteLine(e.taste)}</strong>
            </LogRow>
          </li>
        ))}
      </ul>
      {long && <button type="button" className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${entries.length} ${'yield_g' in entries[0] ? 'shots' : 'brews'}`}</button>}
    </>
  );
}

const feel = (t: Taste | null) => (!t ? '' : t.extraction < 0 ? 'sour' : t.extraction > 0 ? 'bitter' : t.strength === 0 && !t.flags?.length ? 'balanced' : '');

function LogRow({ entry: e, mark, day, children }: { entry: LogEntry; mark: ReactNode; day?: string; children: ReactNode }) {
  const [to, what, note] = 'yield_g' in e
    ? [`/shots/${e.id}`, `${e.time_s}\u00a0s, ${e.dose_g}\u00a0g\u00a0in, ${e.yield_g}\u00a0g\u00a0out`, e.drink_type !== 'straight' && DRINK[e.drink_type]]
    : [`/brews/${e.id}`, `${e.total_time_s === null ? 'not timed' : clock(e.total_time_s)}, ${e.dose_g}\u00a0g to ${e.water_g}\u00a0g`, e.drawdown !== 'normal' && DRAINED[e.drawdown].toLowerCase()];
  return (
    <Link to={to}>
      {mark}
      <span className="row-main">
        {children}
        <span className="row-note">{[day, what, note].filter(Boolean).join(', ')}</span>
      </span>
      <span className="row-figure"><span className="figure">{dial(e.grind_setting)}</span><small>grind</small></span>
      <Icon name="next" />
    </Link>
  );
}
