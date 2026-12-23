import { useId, type CSSProperties } from 'react';

// The app's own bean. joins: its two halves come together, and small beans fly out.
// For the moment a coffee is dialed in, and the first time the app opens.
const SEAM = 'M256 60v18c-60 72 60 122 0 178s-60 106 0 178v26';
// Where each small bean flies to, how far it turns, and how large it is
const SMALL = [[-330, -60, 300, 1.1], [-250, -190, -240, 0.8], [-120, -250, 200, 1], [40, -230, -300, 0.75], [170, -150, 260, 0.9], [210, 40, -200, 1.05], [130, 190, 320, 0.8], [-20, 240, -260, 1], [-170, 210, 220, 0.85], [-300, 110, -320, 0.95], [-410, -130, 380, 0.7], [-420, 40, -280, 0.8]];

export function BeanMark({ joins = false }: { joins?: boolean }) {
  const id = useId();
  const half = (side: 'left' | 'right') => (
    <g className={`bean-${side}`}>
      <path clipPath={`url(#${id})`} d={`${SEAM}H${side === 'left' ? 100 : 412}V60z`} />
    </g>
  );
  return (
    <svg className={joins ? 'bean-mark joins' : 'bean-mark'} viewBox="56 56 400 400" aria-hidden="true">
      {joins && SMALL.map(([x, y, turn, size]) => (
        <g key={x} transform="translate(256 256)"><g className="small-bean" style={{ '--x': `${x}px`, '--y': `${y}px`, '--turn': `${turn}deg` } as CSSProperties}>
          <g className="falls"><ellipse rx={25 * size} ry={35 * size} /><path d={`M0 ${-34 * size}c${-13 * size} ${15 * size} ${13 * size} ${23 * size} 0 ${34 * size}s${-13 * size} ${20 * size} 0 ${34 * size}`} /></g>
        </g></g>
      ))}
      <clipPath id={id}><ellipse cx="256" cy="256" rx="128" ry="178" /></clipPath>
      <g transform="rotate(38 256 256)">
        {half('left')}
        {half('right')}
        <path className="bean-seam" clipPath={`url(#${id})`} d={SEAM} />
      </g>
    </svg>
  );
}
