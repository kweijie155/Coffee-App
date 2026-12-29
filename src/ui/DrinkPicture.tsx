import { useRef, type CSSProperties } from 'react';
import type { DrinkLook } from '../app/drinkLook';
import { useGhost } from './ghost';

// The drink beside its name: the glass, with as much coffee, milk and water in it
// as the recipe says.
const GLASSES = {
  small: { inside: 'M12 22h21v5.5a9.5 9.5 0 0 1-9.5 9.5h-2a9.5 9.5 0 0 1-9.5-9.5Z', top: 26, bottom: 37, more: 'M33 24.5h2a4 4 0 0 1 0 8h-2.6M8 41.5h29', steam: [22.5, 19] },
  cup: { inside: 'M7 16h29v8.5a12.5 12.5 0 0 1-12.5 12.5h-4a12.5 12.5 0 0 1-12.5-12.5Z', top: 19.5, bottom: 37, more: 'M36 19h2.2a5 5 0 0 1 0 10h-3.5M5 41.5h33', steam: [21.5, 13] },
  tall: { inside: 'M11 6.5h26l-2.9 32.7a2.5 2.5 0 0 1-2.5 2.3H16.4a2.5 2.5 0 0 1-2.5-2.3Z', top: 11, bottom: 41.5, more: '', steam: [24, 3.5] },
};
const FOAM = { none: 0, thin: 2.5, thick: 6.5 }; // how high it stands in the picture
const BELOW = 6; // the lowest one goes on under the glass, so no gap shows when it sloshes
const CUBES = [[15.5, 13, 9, -10], [25, 11.5, 8.5, 14], [19.5, 22, 8, 24]]; // x, y, size, how it lies

export function DrinkPicture({ look: { glass, layers, foam, ice } }: { look: DrinkLook }) {
  const { inside, top, bottom, more, steam: [x, y] } = GLASSES[glass];
  const surface = top + FOAM[foam];
  const height = bottom - surface;
  const full = layers.reduce((sum, l) => sum + l.part, 0); // less than 1 in a cup that isn't filled up
  const clip = `glass-${glass}`;
  return (
    <svg className="drink-picture" data-glass={glass} viewBox="0 0 48 48" aria-hidden="true">
      <clipPath id={clip}><path d={inside} /></clipPath>
      <g clipPath={`url(#${clip})`}><g className="slosh">
        {layers.map(({ what, from, part }) => (
          <rect key={what} className={`poured ${what}`} width="48" y={bottom - (from + part) * height} height={part * height + (from === 0 ? BELOW : 0.3)} style={{ '--from': from, '--part': part } as CSSProperties} />
        ))}
        {foam !== 'none' && <rect className="foam" width="48" y={top} height={FOAM[foam] + 0.3} />}
        {foam === 'none' && !ice && full > 0 && <rect className="crema" width="48" y={bottom - full * height - 0.6} height="1.8" />}
        {ice && CUBES.map(([x, y, size, turn]) => <rect key={x} className="cube" x={x} y={y} width={size} height={size} rx="1.8" transform={`rotate(${turn} ${x + size / 2} ${y + size / 2})`} />)}
      </g></g>
      <path className="glass-line" d={`${inside}${more}`} />
      {ice && <path className="glass-line straw" d="M33.5 2.5 28.5 27" />}
      {!ice && full > 0 && [-4, 4].map((side) => <path key={side} className="steam" d={`M${x + side} ${y}c-3.5-4 3.5-6 0-10`} />)}
    </svg>
  );
}

// On Dial in. The first one is poured. When K picks another, that one is served: it
// comes sliding along the counter, and what is in it sloshes when it stops.
export function DrinkServed({ look, again }: { look: DrinkLook; again: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useGhost(ref, 'glass-away');
  return <span ref={ref} className={again ? 'served' : undefined}><DrinkPicture look={look} /></span>;
}
