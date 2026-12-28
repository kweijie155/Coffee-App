import type { CSSProperties } from 'react';
import type { BrewMoment, Pour } from '../app/brewSteps';

// The Hario Switch, cut through the middle: a 60 degree cone, the base with its
// ball and lever, and the server. Only sizes of the picture, no coffee numbers.
const TIP = 172; // where the cone would end in a point
const FULL = 136; // how far the water stands above that with everything in
const COFFEE = 0.08; // the dry coffee's part of what is in the full cone
const side = (y: number) => (TIP - y) * Math.tan(Math.PI / 6); // half the cone's width there

// Where the surface is. A cone gets wide quickly, so the first pour already
// reaches more than half way up, as in the real one.
const surface = (water: number) => TIP - FULL * Math.cbrt(COFFEE + (1 - COFFEE) * water);

// Water with a wavy surface at 0. A wave is 60 wide, and one more than fits, so the
// whole can move along by one.
const SWELL = `M-70 0q15-7 30 0${'t30 0'.repeat(15)}V240H-70Z`;
const BUBBLES = [[128, 44, 3.4], [166, 60, 4.2], [147, 74, 2.6], [178, 36, 2.4], [116, 30, 2.8]];

const cone = (top: number, bottom: number, inset = 0) => `M${150 - side(top) + inset} ${top}H${150 + side(top) - inset}L${150 + side(bottom) - inset} ${bottom}H${150 - side(bottom) + inset}Z`;

// What the brewer should look like now. water: how much of the brew's water is in
// the cone, and served: how much has run through, both 0 to 1. lines: how far to
// pour, as marks on the cone. pour: the step that K pours in now, or null.
export function SwitchDrawing({ coffee, water, served = 0, lines, open, hand = null, pour = null }: { coffee: boolean; water: number; served?: number; lines: Pour[]; open: boolean; hand?: BrewMoment['hand']; pour?: number | null }) {
  const wet = coffee ? 'switch-water' : 'switch-water clear';
  const swirls = hand === 'swirl' ? 'switch-swirl' : undefined; // the brewer, not the server under it
  return (
    <svg className={open ? 'switch open' : 'switch'} viewBox="-10 0 320 236" aria-hidden="true">
      <clipPath id="in-cone"><path d={cone(22, 152)} /></clipPath>
      <clipPath id="in-server"><path d="M106 186h88l8 34q2 12-10 12h-84q-12 0-10-12z" /></clipPath>
      {/* Behind the brewer, and with room beside it, so a swirl never runs over the label */}
      {lines.map((s) => (
        <g key={s.g}>
          <path className="switch-line" d={`M-9 ${surface(s.water)}H${160 - side(surface(s.water))}`} />
          <text className="switch-g" x={136 - side(surface(s.water) - 24)} y={surface(s.water) - 9}>{s.g}</text>
        </g>
      ))}
      <g className={swirls}>
        <path className="switch-paper" d={cone(13, 150, 4)} />
        {/* Down to the coffee, and behind the water, so it always ends at the surface */}
        {pour !== null && <path key={pour} className="switch-pour" d={`M150 0V${surface(0)}`} />}
        <g clipPath="url(#in-cone)">
          <g className={wet} style={{ transform: `translateY(${surface(water)}px)` }}>
            <path className="switch-swell" d={SWELL} />
            {coffee && water > 0 && BUBBLES.map(([x, y, r]) => <circle key={x} className="switch-bubble" cx={x} cy={y} r={r} style={{ '--deep': `${y - 7}px` } as CSSProperties} />)}
          </g>
          {coffee && <path className="switch-coffee" d={cone(surface(0), 160)} />}
        </g>
        {hand === 'stir' && <path className="switch-spoon" d="M150 2v112" />}
        <path className="switch-glass" d={`${cone(22, 150)}M${150 - side(22) + 30} 24q14 74 42 122M150 24q0 74 0 60M${150 + side(22) - 30} 24q-14 74-42 122`} />
      </g>
      {open && water > 0 && <path className="switch-stream" d="M150 160v72" />}
      <g clipPath="url(#in-server)"><g className="switch-water" style={{ transform: `translateY(${236 - 40 * served}px)` }}><path className="switch-swell" d={SWELL} /></g></g>
      <path className="switch-glass" d="M106 186h88l8 34q2 12-10 12h-84q-12 0-10-12z" />
      <g className={swirls}>
        <path className="switch-base" d="M126 142h48l7 24h17v10h-96v-10h17z" />
        <path className="switch-lever" d="M184 164l30-1" />
        <circle className="switch-ball" cx="150" cy="154" r="7.5" />
      </g>
      <text className="switch-valve" x="222" y="160">Valve<tspan x="222" dy="21">{open ? 'open' : 'closed'}</tspan></text>
    </svg>
  );
}
