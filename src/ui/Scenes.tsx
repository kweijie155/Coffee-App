import type { CSSProperties, ReactNode } from 'react';
import type { SetupStep } from '../storage/types';
import { ThreeCups } from './ThreeCups';

// The larger drawings: K's bar with the gear these recipes are for, and what stands
// on an empty screen until there is something to show. Only pictures, so VoiceOver
// skips them. src/pictures.css has the colours, src/motion.css what moves.

const Scene = ({ height = 150, busy, children }: { height?: number; busy?: boolean; children: ReactNode }) => <svg className="scene" data-busy={busy || undefined} viewBox={`0 0 340 ${height}`} aria-hidden="true">{children}</svg>;
const Counter = ({ y }: { y: number }) => <><rect className="wood" x="4" y={y} width="332" height="9" rx="3" /><rect className="wood dim" x="4" y={y + 5} width="332" height="4" rx="2" /></>;

// Each piece stands on y = 0 with its middle at x = 0.
const On = ({ x, y, className, children }: { x: number; y: number; className?: string; children: ReactNode }) => <g transform={`translate(${x} ${y})`}><g className={['piece', className].filter(Boolean).join(' ')}>{children}</g></g>;

const MACHINE = (
  <>
    <path className="dark" d="M-46-6h14v6h-14ZM32-6h14v6H32Z" />
    <path className="china" d="M-38-99l2-10h13l2 10ZM-14-99l2-10H1l2 10Z" />
    <path className="steel dim" d="M-46-62h92v40h-92Z" />
    <rect className="steel" x="-55" y="-24" width="110" height="18" rx="4" />
    <path className="dark" d="M-45-24h90v4h-90Z" />
    <rect className="steel lit" x="-57" y="-99" width="114" height="40" rx="6" />
    <path className="steel" d="M-57-67H57v2a6 6 0 0 1-6 6H-51a6 6 0 0 1-6-6Z" />
    <path className="wire" d="M-50-99v-11h100v11" />
    <circle className="copper" cx="-39" cy="-80" r="9" />
    <circle className="copper hole" cx="-39" cy="-80" r="4.5" />
    <circle className="china edge" cx="39" cy="-80" r="9.5" />
    <path className="wire thin needle" d="M39-80l4.5-4.5" />
    <path className="wire" d="M-42-60v22c0 5-1 7-5 9M42-60v22c0 5 1 7 5 9" />
    <path className="steel" d="M-15-86h30v25a7 7 0 0 1-7 7H-8a7 7 0 0 1-7-7Z" />
    <circle className="dark" cx="0" cy="-73" r="7" />
    <path className="wire group-lever" d="M9-76l14-9" />
    <rect className="dark" x="-18" y="-54" width="36" height="7" rx="2.5" />
    <path className="dark" d="M-7-47H7l-3 6h-8Z" />
    <path className="china" d="M-10-37h20v6a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7Z" />
  </>
);
const GRINDER = (
  <>
    <rect className="dark" x="-23" y="-8" width="46" height="8" rx="3" />
    <path className="dark" d="M-8-60H8v54H-8Z" />
    <path className="steel" d="M-12-30h24l-2 22h-20Z" />
    <path className="steel dim" d="M-8-44H8l-2 9H-6Z" />
    <path className="steel dim" d="M-16-97h32l-5 20h-22Z" />
    <rect className="dark" x="-18" y="-102" width="36" height="6" rx="3" />
    <rect className="steel lit" x="-24" y="-78" width="48" height="36" rx="9" />
    <circle className="dark" cx="0" cy="-60" r="13.5" />
    <g className="dial-turns"><path className="notches" d="M0-71.5v4M8.1-68.1l-2.8 2.8M-8.1-68.1l2.8 2.8M11.5-60h-4M-11.5-60h4M8.1-51.9l-2.8-2.8M-8.1-51.9l2.8-2.8M0-48.5v-4" /></g>
    <circle className="steel lit" cx="0" cy="-60" r="4" />
  </>
);
const SWITCH = (
  <>
    <path className="brew" d="M-19-12h38l1.5 6q1 6-6 6h-29q-7 0-6-6Z" />
    <path className="glass" d="M-16-25h32l5 19q1 6-6 6h-30q-7 0-6-6Z" />
    <path className="paper-cone" d="M-31-86h62L10-38h-20Z" />
    <path className="glass" d="M-32-81h64L12-37h-24ZM-15-80l9 40M15-80l-9 40M0-80v36" />
    <path className="dark" d="M-15-39h30l4 9h8v5h-54v-5h8Z" />
    <path className="wire dark-wire" d="M22-29l13 0" />
  </>
);

// A bag that isn't there yet
const BAG = 'M6.6 4l2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2 2.3-2.2 2.3 2.2L46.4 56.5a2.5 2.5 0 0 1-2.5 2.7H6.1a2.5 2.5 0 0 1-2.5-2.7Z';
const Gap = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <On x={x} y={y} className="gap">
    <g transform={`scale(${size}) translate(-25 -59.5)`}>
      <path className="gap-line" d={BAG} />
      <path className="gap-line" d="M6 11h38" />
      <g transform="rotate(38 25 34)"><ellipse className="gap-line" cx="25" cy="34" rx="7.5" ry="10.5" /><path className="gap-line" d="M25 23.5c-3.5 4.2 3.5 7.2 0 10.5s-3.5 6.2 0 10.5" /></g>
    </g>
  </On>
);

// The gear on the counter. gap: with an empty place, where the coffee should be.
export function Bar({ gap = false }: { gap?: boolean }) {
  return (
    <Scene>
      <Counter y={132} />
      <On x={66} y={132}>{MACHINE}</On>
      <On x={gap ? 236 : 190} y={132}>{GRINDER}</On>
      <On x={gap ? 300 : 277} y={132}>{SWITCH}</On>
      {gap && <Gap x={166} y={132} size={1.15} />}
    </Scene>
  );
}

export function Shelf() {
  return (
    <Scene height={126}>
      <path className="wire" d="M44 102v14M296 102v14" />
      <Counter y={96} />
      <Gap x={82} y={96} size={1.2} />
      <Gap x={170} y={96} size={1.36} />
      <Gap x={258} y={96} size={1.2} />
    </Scene>
  );
}

// Recipes other people wrote down, with a glass that goes over them. busy: it looks
// for as long as the search takes.
const Written = ({ lean, children }: { lean: number; children?: ReactNode }) => (
  <g transform={`rotate(${lean})`}>
    <rect className="page-paper" x="-35" y="-98" width="70" height="98" rx="5" />
    <path className="page-lines" d="M-24-44h48M-24-30h48M-24-16h30" />
    {children}
  </g>
);
export function Pages({ busy = false }: { busy?: boolean }) {
  return (
    <Scene>
      <Counter y={132} />
      <On x={82} y={132}><Written lean={-7}><path className="page-cup" d="M-14-84h20v8a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8ZM6-81h3a4 4 0 0 1 0 8H5" /></Written></On>
      <On x={258} y={132}><Written lean={6}><path className="page-cup" d="M-14-84h26l-9.5 13h-7ZM-9-64H7" /></Written></On>
      <On x={170} y={132}><g transform="scale(1.16)"><Written lean={0}><path className="page-cup" d="M-14-84h20v8a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8ZM6-81h3a4 4 0 0 1 0 8H5" /></Written></g></On>
      <g className={busy ? 'looks busy' : 'looks'}>
        <path className="looks-hand" d="M197 107l19 19" />
        <circle className="looks-glass" cx="181" cy="91" r="22" />
        <path className="glass gleam" d="M167 85a15 15 0 0 1 9-8" />
      </g>
    </Scene>
  );
}

const scribble = (x: number, y: number, waves: number) => `M${x} ${y}q4-7 8 0${'t8 0'.repeat(waves)}`;
// busy: the pencil goes on for as long as someone is writing.
export function Notebook({ busy = false }: { busy?: boolean }) {
  return (
    <Scene busy={busy}>
      <Counter y={132} />
      <g transform="rotate(-5 128 78)">
        <rect className="page-under" x="58" y="24" width="140" height="104" rx="6" />
        <rect className="page-paper" x="54" y="20" width="140" height="104" rx="6" />
        <path className="page-lines" d="M70 44h108M70 62h108M70 80h108M70 98h108" />
        <circle className="stain" cx="160" cy="92" r="17" />
        <path className="written" pathLength="1" d={scribble(72, 43, 9)} />
        <path className="written" pathLength="1" d={scribble(72, 61, 7)} />
        <path className="written" pathLength="1" d={scribble(72, 79, 5)} />
        <g className="pencil"><path className="pencil-wood" d="M121 78l4-11 7 7Z" /><path className="pencil-body" d="M125 67l33-33 7 7-33 33Z" /><path className="pencil-end" d="M158 34l5-5a3 3 0 0 1 4 0l3 3a3 3 0 0 1 0 4l-5 5Z" /><path className="dark" d="M121 78l1.5-4 2.5 2.5Z" /></g>
      </g>
      <On x={262} y={132}>
        <path className="scene-steam" d="M-10-58c-5-7 5-10 0-17" /><path className="scene-steam" d="M4-60c-5-7 5-10 0-17" />
        <path className="china edge" d="M-28-50h50v20a20 20 0 0 1-20 20h-10a20 20 0 0 1-20-20Z" />
        <path className="wire china-wire" d="M22-42h6a9 9 0 0 1 0 18h-7" />
        <rect className="china edge" x="-38" y="-8" width="70" height="7" rx="3.5" />
      </On>
    </Scene>
  );
}

// Where a question goes: from the phone to the helper, which keeps the key, and on to
// Claude. busy: one is on its way. works: an answer came back.
export function Relay({ busy = false, works = false }: { busy?: boolean; works?: boolean }) {
  return (
    <Scene height={124} busy={busy}>
      <Counter y={108} />
      <path className="relay-way" d="M88 58q18-14 38-6M214 52q14-12 32-10" />
      <On x={58} y={108}>
        <rect className="dark" x="-25" y="-94" width="50" height="94" rx="10" />
        <rect className="relay-screen" x="-20.5" y="-88.5" width="41" height="83" rx="6" />
        <path className="relay-mark" d="M-12-54h18v9a7.5 7.5 0 0 1-7.5 7.5h-3A7.5 7.5 0 0 1-12-45ZM6-51.500h2.500a4 4 0 0 1 0 8H6M-6-64v3.500M0-64v3.500M-11-26h22M-11-19h14" />
      </On>
      <On x={170} y={108}>
        <path className="dark" d="M-32-7h12v7h-12ZM20-7h12v7H20Z" />
        <rect className="steel dim" x="-42" y="-80" width="84" height="75" rx="9" />
        <rect className="steel lit" x="-34" y="-72" width="68" height="59" rx="6" />
        <g className="relay-key"><circle cx="-13" cy="-43" r="8.5" /><path d="M-4.5-43h25M12-43v7M19.5-43v9" /></g>
      </On>
      {works && <g transform="translate(212 30)"><g className="stamp"><circle className="relay-stamp" r="14" /><path className="relay-tick" d="M-6.5.500l4.5 4.5 8.5-9.5" pathLength="1" /></g></g>}
      <On x={286} y={100}>
        <path className="china edge" d="M-30-88h62a8 8 0 0 1 8 8v42a8 8 0 0 1-8 8H-4l-17 15v-15h-9a8 8 0 0 1-8-8v-42a8 8 0 0 1 8-8Z" />
        <path className="relay-words" d="M-24-71h50M-24-59h50M-24-47h30" />
      </On>
    </Scene>
  );
}

const Basket = () => (
  <Scene height={124}>
    <clipPath id="in-basket"><path d="M110 24h120l-11 78a7 7 0 0 1-7 6h-84a7 7 0 0 1-7-6Z" /></clipPath>
    <path className="steel dim" d="M110 24h120l-11 78a7 7 0 0 1-7 6h-84a7 7 0 0 1-7-6Z" />
    <g clipPath="url(#in-basket)"><g className="scene-fills"><path className="grounds" d="M100 58q14-5 28 0t28 0 28 0 28 0 28 0V112H100Z" /></g></g>
    <path className="steel lit" d="M94 16h152a4 4 0 0 1 4 4v5H90v-5a4 4 0 0 1 4-4Z" />
    <path className="holes" d="M130 108h80" />
    <g className="piece stamp"><rect className="china edge" x="144" y="64" width="52" height="30" rx="8" /><text x="170" y="86">? g</text></g>
  </Scene>
);

// Middle and turn of each bean, in the order they fall in
const IN_THE_JAR = [[128, 98, 20], [146, 100, 70], [164, 97, 130], [180, 100, 40], [137, 84, 100], [155, 85, 10], [172, 84, 60], [129, 71, 150], [147, 70, 35], [165, 70, 95], [181, 73, 15]];
// temp: how warm it is there, in °C. The thermometer shows it.
function Jar({ temp }: { temp: number }) {
  const level = Math.min(1, Math.max(0.12, (temp - 10) / 30)); // only how it looks
  return (
    <Scene height={124}>
      <Counter y={108} />
      {IN_THE_JAR.map(([x, y, turn], i) => <g key={`${x} ${y}`} className="falls-in" style={{ '--n': i, '--x': `${(155 - x) * 0.7}px` } as CSSProperties}><g transform={`rotate(${turn} ${x} ${y})`}><ellipse className="jar-bean" cx={x} cy={y} rx="9.5" ry="6.8" /><path className="jar-seam" d={`M${x - 9} ${y}q4.5-3.5 9 0t9 0`} /></g></g>)}
      <path className="glass" d="M124 34h62c8 5 11 10 11 18v46a10 10 0 0 1-10 10h-64a10 10 0 0 1-10-10V52c0-8 3-13 11-18Z" />
      <g className="piece lid"><rect className="wood" x="120" y="20" width="70" height="14" rx="4" /></g>
      <path className="glass gleam" d="M123 56v36" />
      <path className="china edge" d="M236 72V26a8 8 0 0 1 16 0v46a14 14 0 1 1-16 0Z" />
      <g className="mercury"><circle cx="244" cy="84" r="8.5" /><path className="mercury-line" d="M244 80V28" pathLength="1" style={{ '--level': level } as CSSProperties} /></g>
      <path className="glass" d="M257 34h7M257 46h7M257 58h7" />
    </Scene>
  );
}

// One for each question of the setup
export function StepScene({ step, temp }: { step: SetupStep; temp: number }) {
  return { gear: <Bar />, basket: <Basket />, storage: <Jar temp={temp} />, taste: <ThreeCups at="make" /> }[step];
}
