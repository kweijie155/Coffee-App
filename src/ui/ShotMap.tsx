import type { CSSProperties, ReactNode } from 'react';
import type { LogEntry } from '../app/log';
import type { Bead } from '../app/shotMap';
import { dial, tasteLine } from '../app/words';

// In the ring's own measure, 16 to a rem. Down is more, and the ring begins at 0.
const TALL = 84;
const LEVEL = 15.5; // from one taste to the next
const ON_RING = -9; // a choked shot has no taste, so it stays by the ring
const PILE = 3; // how far one lies beside the one under it
const MOST = 3; // on a pile. More would look like another grind
const AIM = 12; // how large the open ring is

const heightOf = (taste: number) => -TALL / 2 - taste * LEVEL;

// What stands still: which way is bitter, which is sour, and what K is after. On the
// ring there is a needle in it, too.
export const TasteGround = ({ children }: { children?: ReactNode }) => (
  <div className="map-ground" aria-hidden="true">
    <span>bitter</span><span>balanced</span><span>sour</span>
    {children}
  </div>
);
export const MapGround = () => <TasteGround><i className="map-needle" /></TasteGround>;

// How far along the line through these places each of them is, from 0 to 1.
function along(places: { x: number; y: number }[]): number[] {
  let far = 0;
  const reached = places.map((p, i) => (far += i ? Math.hypot(p.x - places[i - 1].x, p.y - places[i - 1].y) : 0));
  return reached.map((r) => r / (far || 1));
}

// The shots, on the same scale as the ring and turning with it. A line joins them in
// order, and a dashed one goes from the last to where the next one aims. at: where a
// grind is on the ring. seen: how many of them K has seen on it before. The line goes on
// from there.
export function ShotMap({ beads, next, at, seen }: { beads: Bead[]; next: number; at: (grind: number) => number; seen: number }) {
  const spots = beads.map(({ under, ...b }) => {
    const off = Math.min(under, MOST) * PILE;
    return { ...b, x: at(b.grind) + off, y: b.taste === null ? ON_RING : heightOf(b.taste) - off };
  });
  const tasted = spots.filter((s) => s.taste !== null);
  const aim = { x: at(next), y: heightOf(0) };
  const last = spots.at(-1)!;
  const far = Math.hypot(aim.x - last.x, aim.y - last.y);
  const edge = (from: number, to: number) => to - ((to - from) * AIM) / far; // stops at the open ring

  const fresh = beads.length - seen;
  const had = along(tasted)[tasted.filter((s) => spots.indexOf(s) < seen).length - 1] ?? 0; // how much of the line was there
  const when = along(spots.slice(Math.max(0, seen - 1))); // it gets to each new one, from 0 to 1
  const bead = (i: number) => (i < seen ? {} : { 'data-new': '', style: { '--at': when[seen ? i - seen + 1 : i] } as CSSProperties });
  return (
    <g className={fresh ? 'map fresh' : 'map'} style={fresh ? { '--had': had, '--new': fresh } as CSSProperties : undefined}>
      <path className="map-way" pathLength={1} d={tasted.map((s, i) => `${i ? 'L' : 'M'}${s.x} ${s.y}`).join('')} />
      {far > AIM * 1.5 && <path className="map-next" d={`M${last.x} ${last.y}L${edge(last.x, aim.x)} ${edge(last.y, aim.y)}`} />}
      <circle className="map-aim" cx={aim.x} cy={aim.y} r={AIM} />
      {spots.map((s, i) => (s.taste === null
        ? <path key={s.id} className="map-choked" {...bead(i)} d={`M${s.x - 5} ${s.y - 5}l10 10m0-10l-10 10`} />
        : <circle key={s.id} className={`map-bead ${s.feel}`} {...bead(i)} cx={s.x} cy={s.y} r="7.5" />))}
    </g>
  );
}

// The same for VoiceOver.
export const MapWords = ({ entries }: { entries: LogEntry[] }) => (
  <ol className="visually-hidden" aria-label="What you tried with this bag">
    {entries.map((e) => <li key={e.id}>Grind {dial(e.grind_setting)}: {tasteLine(e.taste)}</li>)}
  </ol>
);
