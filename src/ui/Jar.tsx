import { useId, type CSSProperties, type PointerEvent } from 'react';
import { calm } from '../app/device';
import type { RoastClass } from '../engine';
import { onSight } from './seen';

// The beans that are left, in a glass jar. They are one stack that sinks as the bag
// empties, so there are three shapes to draw and not a hundred.
const [ROWS, IN_ROW, HIGH] = [13, 6, 99]; // HIGH: how far they sink, down to an empty jar
const round = (n: number) => Math.round(n * 10) / 10;
const BEANS = Array.from({ length: ROWS * IN_ROW }, (_, i) => {
  const [row, col] = [Math.floor(i / IN_ROW), i % IN_ROW];
  const turn = ((i * 67) % 150) - 75; // each lies another way, and always the same one
  return { x: 15 + col * 13.4 + (row % 2) * 6 + ((i * 29) % 5) - 2, y: 27 + row * 7.4 + ((i * 17) % 4) - 1.5, turn, lit: (i * 7) % 5 < 2 };
});
const [LONG, SHORT] = [7, 4.9];
const along = (turn: number) => [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
const shape = ({ x, y, turn }: (typeof BEANS)[number]) => {
  const [c, s] = along(turn).map((v) => v * LONG);
  return `M${round(x - c)} ${round(y - s)}a${LONG} ${SHORT} ${turn} 1 0 ${round(2 * c)} ${round(2 * s)}a${LONG} ${SHORT} ${turn} 1 0 ${round(-2 * c)} ${round(-2 * s)}`;
};
const seam = ({ x, y, turn }: (typeof BEANS)[number]) => {
  const [c, s] = along(turn);
  const [from, bend] = [LONG * 0.78, 2];
  const to = (l: number, side: number) => `${round(c * l - s * side)} ${round(s * l + c * side)}`;
  return `M${round(x - c * from)} ${round(y - s * from)}c${to(from * 0.7, bend)} ${to(from * 1.3, -bend)} ${to(from * 2, 0)}`;
};
const FALLING = [27, 44, 60, 35, 71, 52, 40, 64].map((x, i) => ({ x, y: 4, turn: (i * 67) % 150, lit: i % 3 === 0 }));
const [DIM, LIT, SEAMS] = [BEANS.filter((b) => !b.lit).map(shape).join(''), BEANS.filter((b) => b.lit).map(shape).join(''), BEANS.map(seam).join('')];

export function Jar({ roast, share }: { roast: RoastClass; share: number }) {
  const id = useId();
  return (
    <svg ref={onSight} className="jar" viewBox="0 0 100 124" aria-hidden="true" data-roast={roast} onPointerDown={shake} style={{ '--sunk': `${round((1 - share) * HIGH)}px` } as CSSProperties}>
      <clipPath id={id}><rect x="13" y="19" width="74" height="98" rx="9" /></clipPath>
      <rect className="jar-back" x="10" y="16" width="80" height="104" rx="12" />
      <g clipPath={`url(#${id})`}>
        <g className="jar-falls">{FALLING.map((b, i) => <g key={b.x} style={{ '--nth': i } as CSSProperties}><path className={b.lit ? 'jar-lit' : 'jar-dim'} d={shape(b)} /><path className="jar-seams" d={seam(b)} /></g>)}</g>
        <g className="jar-beans"><path className="jar-dim" d={DIM} /><path className="jar-lit" d={LIT} /><path className="jar-seams" d={SEAMS} /></g>
      </g>
      <path className="jar-shine" d="M21 36v58" />
      <rect className="jar-glass" x="10" y="16" width="80" height="104" rx="12" />
      <g className="jar-cap"><rect className="jar-lid" x="6" y="5" width="88" height="14" rx="5" /><path className="jar-grain" d="M14 10h34M56 14h28" /></g>
    </svg>
  );
}

// It rattles when K taps it. Nothing else comes of it.
function shake({ currentTarget: jar }: PointerEvent<SVGSVGElement>) {
  if (calm()) return;
  jar.animate({ rotate: ['0deg', '-7deg', '6deg', '-4deg', '2deg', '0deg'] }, { duration: 440, easing: 'ease-out' });
  jar.querySelector('.jar-beans')!.animate({ translate: ['0 0', '3px -8px', '-3px 0', '1px -4px', '0 0'] }, { duration: 460, easing: 'ease-in-out' });
  jar.querySelector('.jar-cap')!.animate({ translate: ['0 0', '0 -7px', '0 0', '0 -3px', '0 0'] }, { duration: 420, delay: 40, easing: 'ease-in-out' });
}
