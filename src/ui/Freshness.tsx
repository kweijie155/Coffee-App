import { useEffect, useRef, type CSSProperties } from 'react';
import { calm } from '../app/device';
import { curve, track, type Freshness } from '../app/freshness';
import { cameBack } from '../app/move';
import { onSight } from './seen';

const NowBean = () => <svg className="fresh-now" viewBox="0 0 24 24"><g transform="rotate(38 12 12)"><ellipse cx="12" cy="12" rx="7" ry="9.6" /><path d="M12 2.4c-3.4 4 3.4 6.6 0 9.6s-3.4 5.6 0 9.6" /></g></svg>;

// A line of all the days of a coffee, with its best ones filled, and a bean on the
// day it is now. The words under it say the same.
export function FreshTrack({ of }: { of: Freshness }) {
  const { first, last, now } = track(of);
  return (
    <span className="fresh" style={{ '--first': first, '--last': last, '--now': now } as CSSProperties}>
      <span className="fresh-track" aria-hidden="true">
        <i className="fresh-best" />
        <NowBean />
      </span>
      <strong>{of.words}</strong>
    </span>
  );
}

// The same days as a hill: it has to rest, is at its best for a while, and fades. The
// bean rolls along it to today. For VoiceOver the sentences under it say the same.
const ROLL = { duration: 640, delay: 180, easing: 'cubic-bezier(0.5, 0, 0.1, 1)', fill: 'backwards' } as const;
const TURNS = 2.2; // from one side of the bag to the other

export function FreshCurve({ of }: { of: Freshness }) {
  const t = track(of);
  const { points, at } = curve(t);
  const hill = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (calm() || cameBack()) return;
    const { clientWidth: wide, clientHeight: high } = hill.current!;
    const way = points.filter(([x]) => x < t.now).concat([[t.now, at(t.now)]]);
    hill.current!.animate({ clipPath: ['inset(-10% 100% 0 0)', 'inset(-10% 0 0 0)'] }, { ...ROLL, delay: 40 });
    hill.current!.parentElement!.querySelector('.fresh-now')!.animate(way.map(([x, y]) => ({ offset: t.now && x / t.now, transform: `translate(${(x - t.now) * wide}px, ${(at(t.now) - y) * high}px) rotate(${(x - t.now) * TURNS}turn)` })), ROLL);
  }, []);
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * 100).toFixed(2)} ${(100 - y * 100).toFixed(2)}`).join('');
  return (
    <div ref={onSight} className="hill" style={{ '--first': t.first, '--last': t.last, '--now': t.now, '--high': at(t.now) } as CSSProperties}>
      <strong>{of.words}</strong>
      <div className="hill-view" aria-hidden="true">
        <svg ref={hill} viewBox="0 0 100 100" preserveAspectRatio="none"><path className="hill-ground" d={`${line}V100H0Z`} /><path className="hill-line" d={line} /></svg>
        <i className="hill-best">{of.best.map((day) => <span key={day}><span className="hill-word">day </span>{day}</span>)}</i>
        <i className="hill-day"><span>Day {of.day}</span><NowBean /></i>
      </div>
      <p>{of.why}</p>
    </div>
  );
}
