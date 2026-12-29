import { useMemo, type CSSProperties, type MouseEvent } from 'react';
import { FRAME, nearest, onMap, PLACES, REGIONS, shortName, type Place, type RegionId } from '../app/places';
import { dotsOf, LAND } from '../app/worldDots';

const DOT = 1.36; // how wide a dot is, in degrees. They are 2 apart
const LARGER = 0.2; // with each further coffee
const drawn = (letter: string) => dotsOf(letter).map(([x, y]) => `M${x} ${y}h.01`).join('');

// The world in dots (src/app/worldDots.ts). Where K had a coffee from is lit, larger
// with more of them. With a region it is close up, with names. onPick: a tap takes the
// nearest place. The list beside it has the same in words, so VoiceOver skips the map.
export function WorldMap({ lit, region, chosen, onPick }: { lit: Map<string, unknown[]>; region?: RegionId; chosen?: string; onPick?: (place: Place) => void }) {
  const land = useMemo(() => drawn(LAND), []);
  const dots = useMemo(() => PLACES.map((p) => ({ p, d: drawn(p.dots) })), []);
  const { centre: [x, y], scale } = REGIONS[region ?? 'world'].view;
  const many = (p: Place) => lit.get(p.name)?.length ?? 0;
  function pick(e: MouseEvent<SVGSVGElement>) {
    const named = (e.target as Element).closest<SVGGElement>('[data-place]')?.dataset.place;
    const box = e.currentTarget.getBoundingClientRect();
    const to = FRAME.width / box.width;
    const hit = PLACES.find((p) => p.name === named) ?? nearest([(e.clientX - box.left) * to, (e.clientY - box.top) * to], REGIONS[region ?? 'world'].view, region);
    if (hit) onPick?.(hit);
  }
  return (
    <svg className="world" viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} aria-hidden="true" onClick={onPick && pick}>
      <g className="world-land" style={{ transform: `translate(${FRAME.width / 2 - x * scale}px, ${FRAME.height / 2 - y * scale}px) scale(${scale})` }}>
        <path d={land} strokeWidth={DOT} />
        {dots.map(({ p, d }) => <path key={p.name} d={d} className={p.name === chosen ? 'chosen' : !many(p) ? undefined : region && p.region !== region ? 'lit beyond' : 'lit'} strokeWidth={DOT + (many(p) && LARGER * Math.min(many(p), 3))} />)}
        {!region && PLACES.filter(many).map((p) => <circle key={p.name} className="glow" cx={p.at[0]} cy={p.at[1]} r={2.6 + Math.min(many(p), 4)} />)}
      </g>
      {region && (
        <g key={region} className="world-names">
          {PLACES.filter((p) => p.region === region).map((p, i) => {
            const [px, py] = onMap(p.at, REGIONS[region].view);
            const [lx, ly, side, line] = p.label;
            const n = many(p);
            return (
              <g key={p.name} data-place={p.name} className={[n > 0 && 'lit', p.name === chosen && 'chosen'].filter(Boolean).join(' ') || undefined} style={{ '--i': i } as CSSProperties}>
                {line && <path className="lead" d={`M${px} ${py}L${side === 'middle' ? `${lx} ${ly - 14}` : `${side === 'end' ? lx + 4 : lx - 4} ${ly - 4.5}`}`} />}
                <circle cx={px} cy={py} r={n ? 9 : 4} />
                {n > 0 && <text className="count" x={px} y={py + 4.6} textAnchor="middle">{n}</text>}
                <text x={lx} y={ly} textAnchor={side}>{shortName(p)}</text>
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
}
