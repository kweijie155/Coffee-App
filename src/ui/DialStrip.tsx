import { useEffect, useState, type CSSProperties } from 'react';

const HALF = 0.6; // how much of the dial shows on each side
const FURTHEST = 2 * HALF; // a longer turn starts from here, so it stays readable
const across = (v: number) => (v / HALF) * 140;

// How far the dial's numbers move for each part of the picture's width.
export const DIAL_ACROSS = 300 / across(1);

// The setting the dial last pointed at, on any screen. The next dial starts from
// there, so it turns the way K has to turn the grinder, and only once.
let pointedAt: number | null = null;

// The stretch of the grinder's dial around a setting, with the last shot's
// setting marked when it changes. Only a picture of numbers shown as text.
// held: where K's thumb has the dial right now. recipe: marked with an empty
// pointer when K has set something else. byHand: K moved it, so it turns fast.
export function DialStrip({ value, previous, recipe, held, byHand }: { value: number; previous?: number; recipe?: number; held?: number | null; byHand?: boolean }) {
  const centre = held ?? value;
  const [turn, setTurn] = useState({ centre, from: pointedAt ?? previous ?? value });
  if (turn.centre !== centre) setTurn({ centre, from: held == null ? turn.centre : centre });
  useEffect(() => { pointedAt = value; }, [value]);

  const x = (v: number) => 150 + across(v - centre);
  const from = Math.max(centre - FURTHEST, Math.min(centre + FURTHEST, turn.from));
  // Enough marks for the whole turn, and a few past the edges.
  const first = Math.ceil((Math.min(centre, from) - 2 * HALF) * 10);
  const last = Math.floor((Math.max(centre, from) + 2 * HALF) * 10);
  const marks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) / 10).filter((v) => v >= 0);
  const own = recipe !== undefined && recipe !== value;
  const moved = previous !== undefined && previous !== value && !(own && previous === recipe) && Math.abs(previous - centre) <= HALF;
  const key = held == null ? value : 'held';
  return (
    <svg className={`dial${from === centre ? '' : ' dial-turn'}${byHand ? ' by-hand' : ''}`} viewBox="0 0 300 52" aria-hidden="true">
      <g key={key} className="dial-marks" style={{ '--from': `${across(centre - from)}px` } as CSSProperties}>
        {marks.map((v) => {
          const whole = Math.abs(v * 2 - Math.round(v * 2)) < 1e-9;
          return (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1="8" y2={whole ? 24 : 18} />
              {whole && <text x={x(v)} y="48">{v.toFixed(1)}</text>}
            </g>
          );
        })}
        {moved && <circle className="dial-old" cx={x(previous)} cy="5" r="3.5" />}
        {own && <path className="dial-recipe" d={`M${x(recipe)} 25l-6-24h12z`} />}
      </g>
      {moved && <line key={`${key} move`} className="dial-move" x1={x(previous)} x2="150" y1="5" y2="5" />}
      <path className="dial-now" d="M150 27 143 0h14z" />
    </svg>
  );
}
