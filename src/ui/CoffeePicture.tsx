import type { ReactNode } from 'react';
import type { BeanLook } from '../app/beanLook';
import { paintStyle } from '../app/tone';
import type { Process, RoastClass } from '../engine';

// The picture of one coffee: its bag. On the label is the bean, in the colour of the
// roast, among what tells how it was processed. src/pictures.css has the colours,
// src/motion.css what moves. It says nothing that the words beside it don't say, so
// VoiceOver skips it.

// The label is 64 by 64. Waves stick out half that width on both sides, so they can
// move along without an edge coming into view.
const wave = (y: number, height: number) => `M-32 ${y}q8 ${-height} 16 0${'t16 0'.repeat(7)}V80H-32Z`;
const bubbles = (list: [number, number, number][]) => list.map(([cx, cy, r]) => <circle key={`${cx} ${cy}`} className="bubble" cx={cx} cy={cy} r={r} />);

// What lies behind the bean and in front of it.
const SCENES: Record<Process, { back: ReactNode; front?: ReactNode }> = {
  washed: {
    back: (
      <>
        <path className="drop" d="M52 6c3 4.4 4.6 6.6 4.6 9a4.6 4.6 0 0 1-9.2 0c0-2.4 1.6-4.6 4.6-9Z" />
        <path className="drop" d="M10.5 17c1.9 2.8 2.9 4.2 2.9 5.7a2.9 2.9 0 0 1-5.8 0c0-1.5 1-2.9 2.9-5.7Z" />
        <path className="wave far" d={wave(43, 4)} />
      </>
    ),
    front: <path className="wave near" d={wave(49.5, 3.5)} />,
  },
  natural: {
    back: (
      <>
        <g className="leaf">
          <path className="stalk" d="M33 13c1-5 4-8 9-9.5" />
          <path className="green" d="M38 8c5-5.5 12.5-6 18-2.5-4.5 5.5-11.5 7.5-18 2.5Z" />
        </g>
        <circle className="skin" cx="32" cy="36.5" r="25" />
        <path className="gleam" d="M11.2 28a22.5 22.5 0 0 1 12.8-13.4" />
        <circle className="flesh" cx="32" cy="36.5" r="20" />
      </>
    ),
  },
  honey: {
    back: <path className="comb" d="M7 44l6-3.5 6 3.5v7l-6 3.5L7 51zM47 48l6-3.5 6 3.5v7l-6 3.5-6-3.5zM-5 37l6-3.5L7 37v7l-6 3.5L-5 44z" />,
    front: (
      <g className="syrup">
        <path d="M-4-24H68V9h-4c-2 0-3.5 1.5-3.5 4v7a4 4 0 0 1-8 0v-5c0-2.7-1.4-4-3.5-4s-3.5 1.3-3.5 4v2.5a3 3 0 0 1-6 0V15c0-2.7-1.7-4-4-4s-4 1.3-4 4v11a4.5 4.5 0 0 1-9 0V14c0-2.7-1.5-4-3.5-4S16 11.3 16 14v5a3.5 3.5 0 0 1-7 0v-6c0-2.5-1.5-4-4-4h-9Z" />
        <path className="gleam" d="M27 17v8M56.5 14v5M12.5 14v4" />
      </g>
    ),
  },
  experimental: {
    back: <><path className="wave far" d={wave(46, 3)} />{bubbles([[11, 18, 5], [54, 11, 3.5], [55, 30, 5.5], [22, 7.5, 2.3], [7, 35, 2.7]])}</>,
    front: <><path className="wave near" d={wave(52.5, 3)} />{bubbles([[14, 48, 3.8], [49, 50, 4.8], [37, 58, 2.3]])}</>,
  },
  wet_hulled: {
    back: (
      <>
        <g className="leaf"><path className="green" d="M5 60C1 38 9 15 34 4c4 22-4 45-29 56Z" /><path className="vein" d="M7 57C13 40 21 23 32 8" /></g>
        <g className="leaf right"><path className="green light" d="M61 60c4-18-3-37-25-47-5 18 2 38 25 47Z" /><path className="vein" d="M59 57C53 42 46 29 38 17" /></g>
      </>
    ),
    front: <path className="earth" d="M0 56q16-6 32-2t32-1V64H0Z" />,
  },
};

// The bean is drawn upright on the app icon's own grid of 512, around its middle.
const HOW_IT_LIES = 38; // degrees, as on the app icon
const SHAPES = {
  long: { rx: 128, ry: 178, seam: 'M256 78c-60 72 60 122 0 178s-60 106 0 178' },
  round: { rx: 150, ry: 168, seam: 'M256 88c-16 57 16 111 0 168s-16 111 0 168' },
};

export function Bean({ look, y, scale, shadow }: { look: Pick<BeanLook, 'round' | 'tilt' | 'flip'>; y: number; scale: number; shadow: boolean }) {
  const { rx, ry, seam } = SHAPES[look.round ? 'round' : 'long'];
  const turn = HOW_IT_LIES + look.tilt;
  const half = (sweep: 0 | 1) => `${seam}A${rx} ${ry} 0 0 ${sweep} 256 ${256 - ry}Z`;
  return (
    <g className="bean" style={{ transformOrigin: `32px ${y}px` }}>
      {shadow && <ellipse className="bean-shadow" cx={33.5} cy={y + 2.6} rx={rx * scale} ry={ry * scale * 0.95} transform={`rotate(${turn} 33.5 ${y + 2.6})`} />}
      <g transform={`translate(32 ${y}) rotate(${turn}) scale(${look.flip ? -scale : scale} ${scale}) translate(-256 -256)`}>
        <path className="bean-lit" d={half(1)} />
        <path className="bean-dim" d={half(0)} />
        <ellipse className="bean-edge" cx="256" cy="256" rx={rx - 4} ry={ry - 4} />
        <path className="bean-line" d={seam} transform="translate(256 256) scale(.93) translate(-256 -256)" />
        <path className="bean-shine" d={`M${256 - rx * 0.62} ${256 - ry * 0.52}q${-rx * 0.24} ${ry * 0.42} ${-rx * 0.06} ${ry * 0.86}`} />
      </g>
    </g>
  );
}

// One bean without its bag, to pick a roast level by.
export const LoneBean = ({ roast, round }: { roast: RoastClass; round: boolean }) => (
  <svg className="lone-bean" viewBox="0 0 64 64" data-roast={roast} aria-hidden="true"><Bean look={{ round, tilt: 0, flip: false }} y={31} scale={0.155} shadow /></svg>
);

export const Frost = () => (
  <g className="frost">
    <path className="ice thin" d="M0 0h64v64H0Zm32 12C18 13 11 23 11 35s9 20 21 20 22-8 22-20-8-22-22-23Z" />
    <path className="ice" d="M0 0h64v64H0Zm33 6C14 7 6 20 6 34s10 26 26 26 27-11 27-26S52 7 33 6Z" />
  </g>
);

// The bean, among what tells how it was processed. cover: for a place that isn't square.
export function Label({ look, cover, children }: { look: BeanLook; cover?: boolean; children?: ReactNode }) {
  const scene = look.process && SCENES[look.process];
  const inside = look.process === 'natural'; // the bean is still in its cherry
  return (
    <span className="label">
      <svg viewBox="0 0 64 64" preserveAspectRatio={cover ? 'xMidYMid slice' : undefined}>
        {scene && <g key={`${look.process} behind`} className="behind">{scene.back}</g>}
        <Bean key={look.roast} look={look} y={inside ? 36.5 : look.process === 'honey' ? 39 : 33} scale={inside ? 0.093 : 0.126} shadow={!inside} />
        {scene?.front && <g key={`${look.process} before`} className="before">{scene.front}</g>}
        {children}
      </svg>
    </span>
  );
}

// size: s in a list, m beside a heading, l at the top of a page. fly: what this is
// a picture of, one or more names. When the next screen has one of them too, it
// flies there (src/ui/ScreenChange.tsx). mark: a small sign on the corner.
export function CoffeePicture({ look, size = 's', fly, mark }: { look: BeanLook; size?: 's' | 'm' | 'l'; fly?: string; mark?: ReactNode }) {
  return (
    <span className={look.own ? `coffee own ${size}` : `coffee ${size}`} style={look.own ? paintStyle(look.own) : undefined} data-process={look.process ?? 'none'} data-roast={look.roast ?? 'none'} data-state={look.state ?? undefined} data-fly={fly} aria-hidden="true">
      <svg className="paper" viewBox="0 0 50 60">
        <path className="paper-front" d={`M6.6 4${'l2.3-2.2 2.3 2.2'.repeat(8)}L46.4 56.5a2.5 2.5 0 0 1-2.5 2.7H6.1a2.5 2.5 0 0 1-2.5-2.7Z`} />
        <path className="paper-side" d="M43.4 4l3 52.5a2.5 2.5 0 0 1-2.5 2.7h-2.9L39.2 12Z" />
        <path className="crimp" d="M6.5 7.3H43.5M6.3 10.3H43.7" />
        <circle className="air-hole" cx="25" cy="14.2" r="1.5" />
      </svg>
      <Label look={look}>{look.state === 'frozen' && <Frost />}</Label>
      {look.state === 'frozen' && <Badge name="cold" d="M9 4v10M4.7 6.5l8.6 5M4.7 11.5l8.6-5" />}
      {look.decaf && <Badge name="night" d="M11.6 12.9A5 5 0 0 1 8.5 4.3a5 5 0 1 0 5.6 6.8 5 5 0 0 1-2.5 1.8Z" />}
      {mark && <span className="coffee-mark">{mark}</span>}
    </span>
  );
}

const Badge = ({ name, d }: { name: 'cold' | 'night'; d: string }) => <svg className={`badge ${name}`} viewBox="0 0 18 18"><circle cx="9" cy="9" r="9" /><path d={d} /></svg>;
