import { useEffect, useState, type CSSProperties } from 'react';

const HALF = 0.6; // how much of the dial shows on each side
const FURTHEST = 2 * HALF; // a longer turn starts from here, so it stays readable

// The setting the dial last pointed at, on any screen. The next dial starts from
// there, so it turns the way K has to turn the grinder, and only once.
let pointedAt: number | null = null;

// The stretch of the grinder's dial around a setting, with the last shot's
// setting marked when it changes. Only a picture of numbers shown as text.
export function DialStrip({ value, previous }: { value: number; previous?: number }) {
  const [turn, setTurn] = useState({ value, from: pointedAt ?? previous ?? value });
  if (turn.value !== value) setTurn({ value, from: turn.value });
  useEffect(() => { pointedAt = value; }, [value]);

  const across = (v: number) => (v / HALF) * 140;
  const x = (v: number) => 150 + across(v - value);
  const from = Math.max(value - FURTHEST, Math.min(value + FURTHEST, turn.from));
  // Enough marks for the whole turn, and a few past the edges.
  const first = Math.ceil((Math.min(value, from) - 2 * HALF) * 10);
  const last = Math.floor((Math.max(value, from) + 2 * HALF) * 10);
  const marks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) / 10).filter((v) => v >= 0);
  const moved = previous !== undefined && previous !== value && Math.abs(previous - value) <= HALF;
  return (
    <svg className={from === value ? 'dial' : 'dial dial-turn'} viewBox="0 0 300 52" aria-hidden="true">
      <g key={value} className="dial-marks" style={{ '--from': `${across(value - from)}px` } as CSSProperties}>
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
      </g>
      {moved && <line key={`${value} move`} className="dial-move" x1={x(previous)} x2="150" y1="5" y2="5" />}
      <path className="dial-now" d="M150 27 143 0h14z" />
    </svg>
  );
}
