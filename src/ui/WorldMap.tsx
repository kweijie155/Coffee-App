import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { calm } from '../app/device';
import { cameBack } from '../app/move';
import { FRAME, HOME, LIGHT, nearest, onMap, PIN, pinOn, PLACES, REGIONS, shortName, wayHome, type Place, type RegionId, type View } from '../app/places';
import { dotsOf, LAND } from '../app/worldDots';

const DOT = 1.36; // how wide a dot is, in degrees. They are 2 apart
const LARGER = 0.2; // with each further coffee
const drawn = (letter: string) => dotsOf(letter).map(([x, y]) => `M${x} ${y}h.01`).join('');
const FAR = new Map(PLACES.map((p) => [p.name, wayHome(p).far]));

// The world in dots (src/app/worldDots.ts). Where K had a coffee from is lit, larger
// with more of them. With a region it is close up, with names. onPick: a tap takes the
// nearest place. The list beside it has the same in words, so VoiceOver skips the map.
// ways: beans fly home from there, and the ways they took stay.
export function WorldMap({ lit, region, chosen, onPick, ways = false }: { lit: Map<string, unknown[]>; region?: RegionId; chosen?: string; onPick?: (place: Place) => void; ways?: boolean }) {
  const land = useMemo(() => drawn(LAND), []);
  const dots = useMemo(() => PLACES.map((p) => ({ p, d: drawn(p.dots) })), []);
  const { view } = REGIONS[region ?? 'world'];
  const { centre: [x, y], scale } = view;
  const many = (p: Place) => lit.get(p.name)?.length ?? 0;
  // Back on this page, the map is as K left it
  const map = useRef<SVGSVGElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current && cameBack()) map.current!.dataset.still = '';
    else delete map.current!.dataset.still;
    first.current = false;
  }, [region]);
  function pick(e: MouseEvent<SVGSVGElement>) {
    const named = (e.target as Element).closest<SVGGElement>('[data-place]')?.dataset.place;
    const box = e.currentTarget.getBoundingClientRect();
    const to = FRAME.width / box.width;
    const hit = PLACES.find((p) => p.name === named) ?? nearest([(e.clientX - box.left) * to, (e.clientY - box.top) * to], view, region);
    if (hit) onPick?.(hit);
  }
  return (
    <svg ref={map} className={region ? 'world zoomed' : 'world'} viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} aria-hidden="true" onClick={onPick && pick}>
      <g className="world-land" style={{ transform: `translate(${FRAME.width / 2 - x * scale}px, ${FRAME.height / 2 - y * scale}px) scale(${scale})` }}>
        <path d={land} strokeWidth={DOT} />
        {dots.map(({ p, d }) => <path key={p.name} d={d} className={p.name === chosen ? 'chosen' : !many(p) ? undefined : region && p.region !== region ? 'lit beyond' : 'lit'} strokeWidth={DOT + (many(p) && LARGER * Math.min(many(p), 3))} style={{ '--far': FAR.get(p.name) } as CSSProperties} />)}
        {PLACES.filter(many).map((p) => <circle key={p.name} className="glow" cx={p.at[0]} cy={p.at[1]} r={2.6 + Math.min(many(p), 4)} style={{ '--far': FAR.get(p.name) } as CSSProperties} />)}
      </g>
      {ways && <WaysHome from={PLACES.filter(many)} away={region !== undefined} />}
      {region && (
        <g key={region} className="world-names">
          {PLACES.filter((p) => p.region === region).map((p, i) => {
            const [px, py] = onMap(p.at, view);
            const [lx, ly, side, line] = p.label;
            const n = many(p);
            return (
              <g key={p.name} data-place={p.name} className={[n > 0 && 'lit', p.name === chosen && 'chosen'].filter(Boolean).join(' ') || undefined} style={{ '--i': i } as CSSProperties}>
                {line && <path className="lead" pathLength="1" d={`M${px} ${py}L${side === 'middle' ? `${lx} ${ly - 14}` : `${side === 'end' ? lx + 4 : lx - 4} ${ly - 4.5}`}`} />}
                <circle cx={px} cy={py} r={n ? 9 : 4} />
                {n > 0 && <text className="count" x={px} y={py + 4.6} textAnchor="middle">{n}</text>}
                <text x={lx} y={ly} textAnchor={side}>{shortName(p)}</text>
              </g>
            );
          })}
          {region === HOME.region && <Home view={view}><text x={HOME.label[0]} y={HOME.label[1]}>home</text></Home>}
          {chosen && <Pin key="pin" on={PLACES.find((p) => p.name === chosen)!} />}
        </g>
      )}
    </svg>
  );
}

function Home({ view, children }: { view: View; children?: ReactNode }) {
  const [x, y] = onMap(HOME.at, view);
  return <g className="home"><circle cx={x} cy={y} r="3" />{children}</g>;
}

// It is lifted out and stuck in again at the next place K picks.
function Pin({ on }: { on: Place }) {
  const { tip: [x, y], lean } = pinOn(on);
  return (
    <g className="pin" style={{ translate: `${x}px ${y}px` }}>
      <g key={on.name} className="pin-stuck" style={{ rotate: `${lean + 90}deg` }}>
        <path d={`M0 0V${-PIN.long}`} />
        <circle cy={-PIN.long} r={PIN.head} />
        <circle className="shine" cx="-1.7" cy={-PIN.long - 1.8} r="1.5" />
      </g>
    </g>
  );
}

// Each bean starts when a light from home would get there, so the nearest comes first.
const FLIES = { after: 320, light: 700, least: 560, more: 760, easing: 'cubic-bezier(0.45, 0.05, 0.4, 1)' }; // ms
function WaysHome({ from, away }: { from: Place[]; away: boolean }) {
  const box = useRef<SVGGElement>(null);
  const flew = useRef(false);
  useEffect(() => {
    if (away || flew.current) return;
    flew.current = true;
    if (calm() || cameBack()) return;
    const [all, home] = box.current!.children;
    [...all.children].forEach((el, i) => {
      const { far, points } = wayHome(from[i]);
      const [way, bean] = el.children;
      const time = { delay: FLIES.after + FLIES.light * far, duration: FLIES.least + FLIES.more * far, easing: FLIES.easing };
      way.animate({ strokeDashoffset: ['1', '0'] }, { ...time, fill: 'backwards' });
      bean.animate(points.map(([x, y], n) => {
        const part = n / (points.length - 1);
        return { opacity: 1, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${Math.round((part - 1) * 540 * far - 30)}deg) scale(${(0.5 + 2.4 * part * (1 - part)).toFixed(2)})` };
      }), time);
      home.animate({ scale: ['1', '1.9', '1'] }, { delay: time.delay + time.duration - 90, duration: 340, easing: 'ease-out' });
    });
  }, [away, from]);
  return (
    <g ref={box} className="ways">
      <g>
        {from.map((p) => {
          const { points } = wayHome(p);
          const [[x, y], [middle, top], [homeX, homeY]] = [points[0], points[points.length >> 1], points.at(-1)!];
          return (
            <g key={p.name}>
              <path pathLength="1" d={`M${x} ${y}Q${middle} ${2 * top - (y + homeY) / 2} ${homeX} ${homeY}`} />
              <g className="home-bean"><ellipse rx="5.4" ry="3.9" /><path d="M-5.2 .6C-2.6-2.4 2.6 2.4 5.2-.6" /></g>
            </g>
          );
        })}
      </g>
      <Home view={REGIONS.world.view} />
    </g>
  );
}

// The light that runs out from home on the card of the map, and wakes each place it
// gets to (src/places.css).
export function LightFromHome() {
  const [x, y] = onMap(HOME.at, REGIONS.world.view);
  const part = (a: number, b: number) => `${(100 * a) / b}%`;
  return <i className="world-light" aria-hidden="true" style={{ left: part(x, FRAME.width), top: part(y, FRAME.height), width: part(2 * LIGHT, FRAME.width) }} />;
}
