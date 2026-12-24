import { useId, type CSSProperties } from 'react';
import type { Made } from '../app/recipeCards';
import { DrinkPicture } from './DrinkPicture';

// What a recipe is made in, small: the espresso cup, as full as the ratio makes it,
// or the brewer with its server. The coffee runs through a cone, and stays behind a
// closed valve. Only sizes of a picture.
const CONE = 'M8.5 6h31L28 26h-8Z';
const PRESS = 'M15 8v26a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V8';
const SERVER = 'M15.5 35.5h17l1.6 6.2a1.6 1.6 0 0 1-1.6 2h-17a1.6 1.6 0 0 1-1.6-2Z';
const BASE = {
  cone: 'M14 28.5h20',
  switch: 'M19.5 26.5h9l1.5 3h4.5v3h-21v-3H18Z',
  press: 'M12 40.5h24',
};

// [top, bottom] of what is in the brewer
const inIt = (what: 'cone' | 'switch' | 'press', open: boolean) => (what === 'press' ? [16, 37] : [open ? 13 : 8.5, 26]);
const poured = (what: string, [top, bottom]: number[], from: number, part: number) => (
  <rect className={`poured ${what}`} width="48" y={top} height={bottom - top} style={{ '--from': from, '--part': part } as CSSProperties} />
);

export function RecipePicture({ made }: { made: Made }) {
  const clip = useId();
  if (made.what === 'espresso') return <DrinkPicture look={{ glass: 'small', layers: made.full === null ? [] : [{ what: 'coffee', from: 0, part: made.full }], foam: 'none', ice: false }} />;
  const { what, open } = made;
  const inside = what === 'press' ? `${PRESS}Z` : CONE;
  return (
    <svg className="drink-picture" viewBox="0 0 48 48" aria-hidden="true">
      <clipPath id={clip}><path d={inside} /></clipPath>
      <clipPath id={`${clip}-server`}><path d={SERVER} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        {poured('brewing', inIt(what, open), 0.2, 0.8)}
        <path className="grounds" d={what === 'press' ? 'M0 31h48v9H0Z' : 'M0 18.5 24 22l24-3.5V30H0Z'} />
      </g>
      {what !== 'press' && open && <path className="runs" d="M24 33v8" />}
      {what !== 'press' && open && <g clipPath={`url(#${clip}-server)`}>{poured('brewing', [39.5, 44], 0.7, 0.6)}</g>}
      <path className="glass-line" d={`${what === 'press' ? `${PRESS}M24 3v11M16.5 14.5h15` : `${CONE}${SERVER}`}${BASE[what]}`} />
      {what === 'switch' && <path className="glass-line lever-line" d={open ? 'M34.5 31 40 34.5' : 'M34.5 31 40.5 29'} />}
    </svg>
  );
}
