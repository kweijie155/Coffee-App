import { useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { useNavigate } from 'react-router';
import { LAST_DAYS } from '../config';
import { isShot } from '../app/collection';
import { nearest, type DayBead, type lastDays } from '../app/lastDays';
import { shortDate } from '../lib/dates';
import { TasteGround } from './ShotMap';

// The last two weeks: one place across for each day, and up or down for how the cup
// tasted, like the map on Dial in. A tap opens the one nearest to it. The list under
// it says the same in words, so VoiceOver gets only the sum.
const APART = 0.42; // how far a day's cups spread, to each side of its middle, in days

const across = ({ day, nth, of }: DayBead) => ((day + 0.5 + (of > 1 ? (nth / (of - 1) - 0.5) * 2 * APART * Math.min(1, (of - 1) / 2) : 0)) / LAST_DAYS) * 100;

export function LastDays({ days: { first, beads, words } }: { days: NonNullable<ReturnType<typeof lastDays>> }) {
  const navigate = useNavigate();
  const plot = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(-1); // the one under the finger
  const under = ({ clientX, clientY }: MouseEvent) => nearest([...plot.current!.children].map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  }), clientX, clientY);
  function open(e: MouseEvent) {
    const entry = beads[under(e)]?.entry;
    if (entry) navigate(`/${isShot(entry) ? 'shots' : 'brews'}/${entry.id}`);
  }
  const letGo = () => setHeld(-1);
  return (
    <section className="last-days">
      <div className="list-head"><h2>Last two weeks</h2><p>{words}</p></div>
      <div className="days" style={{ '--days': LAST_DAYS } as CSSProperties} aria-hidden="true" onClick={open} onPointerDown={(e) => setHeld(under(e))} onPointerUp={letGo} onPointerCancel={letGo}>
        <TasteGround />
        <div ref={plot} className="days-plot">
          {beads.map((b, i) => (
            <i key={b.entry.id} className={b.taste === null ? 'day-choked' : `bead ${b.feel}`} data-held={i === held || undefined} style={{ left: `${across(b)}%`, '--at': across(b) / 100, '--taste': b.taste ?? undefined } as CSSProperties} />
          ))}
        </div>
        <p className="days-ends"><span>{shortDate(first)}</span><span>today</span></p>
      </div>
    </section>
  );
}
