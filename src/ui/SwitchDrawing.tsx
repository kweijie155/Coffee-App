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
const BED = surface(0);
const [SERVER, HIGH] = [236, 40]; // the server's floor, and how high the coffee gets in it

// Water with a wavy surface at 0. A wave is 60 wide, and one more than fits, so the
// whole can move along by one.
const SWELL = `M-70 0q15-7 30 0${'t30 0'.repeat(15)}V240H-70Z`;
const BUBBLES = [[128, 44, 3.4], [166, 60, 4.2], [147, 74, 2.6], [178, 36, 2.4], [116, 30, 2.8]];
// The coffee swells into a crust, and gas comes out of it: where, and how big.
const CRUST = 'M78 146V104c10-7 20-10 28-9s13-6 22-5 15-6 23-4 14 2 21 4 14 3 22 5 14 4 28 9v42Z';
const PUFFS = [[127, 93, 5], [146, 88, 7], [164, 90, 5.4], [178, 95, 4], [154, 96, 3.6], [136, 97, 3.2]];
const DROPS = [-15, 10, -8, 16]; // off the water, where the stream lands: how far to the side
const GROUNDS = [0, -11, 8, -4, 13, -15, 4, -8, 11, -1, 6, -13, 15, 2]; // the coffee as K adds it

const cone = (top: number, bottom: number, inset = 0) => `M${150 - side(top) + inset} ${top}H${150 + side(top) - inset}L${150 + side(bottom) - inset} ${bottom}H${150 - side(bottom) + inset}Z`;
const to = (y: number): CSSProperties => ({ transform: `translateY(${y}px)` });
const nth = (i: number, more?: object) => ({ '--nth': i, ...more }) as CSSProperties;

export interface Brewer {
  coffee: boolean;
  water: number; // how much of the brew's water is in the cone, 0 to 1
  lines: Pour[]; // how far to pour, as marks on the cone
  open: boolean;
  served?: number; // how much has run through, 0 to 1
  wet?: number; // how high the water has stood
  blooms?: boolean;
  hand?: BrewMoment['hand'];
  pour?: number | null; // the step that K pours in now
  adds?: boolean; // K adds the coffee now, to the water
  arrives?: boolean; // it is put together, piece by piece
}

// What the brewer should look like now.
export function SwitchDrawing({ coffee, water, served = 0, wet = water, lines, open, blooms, hand = null, pour = null, adds, arrives }: Brewer) {
  const runs = open && water > 0;
  return (
    <svg className={open ? 'switch open' : 'switch'} data-arrives={arrives || undefined} viewBox="-10 -18 320 254" aria-hidden="true">
      <clipPath id="in-cone"><path d={cone(22, 152)} /></clipPath>
      <clipPath id="in-server"><path d="M106 186h88l8 34q2 12-10 12h-84q-12 0-10-12z" /></clipPath>
      {/* Behind the brewer, and with room beside it, so a swirl never runs over the label */}
      {lines.map((s, i) => (
        <g key={s.g} className="switch-mark" style={nth(i)}>
          <path className="switch-line" d={`M-9 ${surface(s.water)}H${160 - side(surface(s.water))}`} />
          <text className="switch-g" x={136 - side(surface(s.water) - 24)} y={surface(s.water) - 9}>{s.g}</text>
        </g>
      ))}
      <g className={hand === 'swirl' ? 'switch-swirl' : undefined}>
        <g className="switch-top">
          <path className="switch-paper" d={cone(13, 150, 4)} />
          <g clipPath="url(#in-cone)"><g className="switch-water wet" style={to(surface(wet))}><path d="M-10 0H310V240H-10Z" /></g></g>
          {/* The kettle reaches in from the right, and pours in circles. The stream goes
              down to the coffee, behind the water, so it always ends at the surface. */}
          {pour !== null && (
            <g key={pour} className="switch-circles">
              <path className="switch-pour" d={`M168-5C156-6 150 5 150 25V${BED}`} />
              <g className="switch-kettle">
                <path className="switch-neck" d="M169-5C186-17 224-18 248-6C284 12 292 66 336 86" />
                <path d="M334 100l12-82q1-8 9-8h54q8 0 9 8l12 82q1 9-8 9h-80q-9 0-8-9zM364 6q0-5 5-5h26q5 0 5 5zM375 0a7 7 0 1 1 14 0z" />
                <path className="switch-handle" d="M416 24c44-10 50 58 12 62" />
              </g>
            </g>
          )}
          <g clipPath="url(#in-cone)">
            <g className={coffee ? 'switch-water' : 'switch-water clear'} style={to(surface(water))}>
              <g className="switch-level">
                <path className="switch-swell" d={SWELL} />
                {coffee && water > 0 && BUBBLES.map(([x, y, r], i) => <circle key={x} className="switch-bubble" cx={x} cy={y} r={r} style={nth(i, { '--deep': `${y - 7}px` })} />)}
              </g>
              {pour !== null && (
                <g key={pour} className="switch-circles switch-lands">
                  <ellipse className="switch-ripple" cx="150" cy="1" rx="17" ry="3.6" />
                  <ellipse className="switch-ripple" cx="150" cy="1" rx="17" ry="3.6" />
                  {DROPS.map((x, i) => <circle key={x} className="switch-splash" cx="150" cy="0" r="2" style={nth(i, { '--x': `${x}px` })} />)}
                </g>
              )}
            </g>
            {coffee && (
              <g className="switch-bed" data-blooms={blooms || undefined} data-adds={adds || undefined}>
                <path className="switch-crust" d={CRUST} />
                {blooms && PUFFS.map(([x, y, r], i) => <circle key={x} className="switch-puff" cx={x} cy={y} r={r} style={nth(i)} />)}
                <path className="switch-coffee" d={cone(BED, 160)} />
              </g>
            )}
            {adds && GROUNDS.map((x, i) => <circle key={x} className="switch-ground" cx={150 + x} cy={BED + 4} r={2.4 + (i % 3)} style={nth(i)} />)}
          </g>
          <path className="switch-spoon" data-on={hand === 'stir' || undefined} d="M150-14v128" />
          <path className="switch-glass" d={`${cone(22, 150)}M${150 - side(22) + 30} 24q14 74 42 122M150 24q0 74 0 60M${150 + side(22) - 30} 24q-14 74-42 122`} />
        </g>
      </g>
      <g className="switch-out" data-runs={runs || undefined}>
        <path className="switch-stream" d={`M150 160V${SERVER - 4}`} style={{ strokeWidth: 2 + 3.6 * Math.sqrt(water) }} />
        {open && !runs && served > 0 && <circle className="switch-drip" cx="150" cy="178" r="3.4" style={{ '--deep': `${SERVER - HIGH * served - 178}px` } as CSSProperties} />}
      </g>
      <g className="switch-server">
        <g clipPath="url(#in-server)">
          <g className="switch-water" style={to(SERVER - HIGH * served)}>
            <path className="switch-swell" d={SWELL} />
            {open && served > 0 && <ellipse className={runs ? 'switch-ripple' : 'switch-ripple slow'} cx="150" cy="1" rx="22" ry="4" />}
          </g>
        </g>
        <path className="switch-glass" d="M106 186h88l8 34q2 12-10 12h-84q-12 0-10-12z" />
      </g>
      <g className={hand === 'swirl' ? 'switch-swirl' : undefined}>
        <g className="switch-foot">
          <path className="switch-base" d="M126 142h48l7 24h17v10h-96v-10h17z" />
          <path className="switch-lever" d="M184 164l30-1" />
          <circle className="switch-ball" cx="150" cy="154" r="7.5" />
        </g>
      </g>
      <text className="switch-valve" x="222" y="160">Valve<tspan key={String(open)} x="222" dy="21">{open ? 'open' : 'closed'}</tspan></text>
    </svg>
  );
}
