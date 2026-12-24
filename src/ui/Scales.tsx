import { useId, useRef, type CSSProperties } from 'react';
import type { DialView } from '../app/recipeCards';
import { onRing, onTheirs, scalesLook, WIDE } from '../app/scalesLook';
import { dial } from '../app/words';
import { defaultRules } from '../engine';
import { useSeen } from './seen';

// How their grinder setting becomes one on this ring: their V60 range with their
// setting in it, and under it the part of the ring that belongs there, larger. A
// marker falls from theirs to the same place on the ring, and the pointer stops
// halfway to where the app itself would start. "Why yours differs" says it in words.
const THEIRS = 34; // where their scale is in the picture
const RING = [66, 122];
const ENDS = 150; // where the thin lines meet the words under the picture
const { min, max } = defaultRules.gear.grinder.dial;

const every = (gap: number, [from, to]: [number, number]) => {
  const first = Math.ceil(Math.max(from, min) / gap - 1e-6);
  return Array.from({ length: Math.max(0, Math.floor(Math.min(to, max) / gap + 1e-6) - first + 1) }, (_, i) => (first + i) * gap);
};
const r = (n: number) => Math.round(n * 10) / 10;

export function Scales({ view }: { view: DialView }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const look = scalesLook(view);
  const [low, high] = look.lens.map((p) => r(onTheirs(look, p)));
  const at = r(onTheirs(look, view.place));
  const [theirs, own] = [view.theirs_here, view.own].map((v) => r(onRing(look, v)));
  const middle = WIDE / 2;
  const agree = view.theirs_here === view.own;
  const lines = (gap: number, to: number) => every(gap, look.window).map((v) => `M${r(onRing(look, v))} ${RING[0]}v${to}`).join('');
  // Three words side by side, the lowest setting first
  const words = agree
    ? [{ what: 'start', name: 'Both say', setting: view.start }]
    : [{ what: 'is-theirs', name: 'Theirs', setting: view.theirs_here }, { what: 'start', name: 'You start at', setting: view.start }, { what: 'is-own', name: 'The app\'s own', setting: view.own }].sort((a, b) => a.setting - b.setting);
  const column = (i: number) => (WIDE / words.length) * (i + 0.5);
  const x = { start: middle, 'is-theirs': theirs, 'is-own': own } as Record<string, number>;

  return (
    <div ref={box} className={seen ? 'scales seen' : 'scales'} aria-hidden="true">
      <p className="scales-head">{view.grinder === 'microns' ? 'Grind sizes for a V60' : `${view.grinder}, its V60 range`}</p>
      <svg viewBox={`0 0 ${WIDE} ${ENDS}`}>
        <linearGradient id={id}>{[[0, 1], [0.12, 0], [0.88, 0], [1, 1]].map(([offset, opacity]) => <stop key={offset} offset={offset} stopOpacity={opacity} />)}</linearGradient>
        <path className="lens" d={`M${low} ${THEIRS + 5}H${high}L${WIDE} ${RING[0]}H0Z`} />
        <path className="their-scale" d={`M${r(onTheirs(look, look.shown[0]))} ${THEIRS}H${r(onTheirs(look, look.shown[1]))}`} />
        <path className="their-range" d={`M${r(onTheirs(look, 0))} ${THEIRS}H${r(onTheirs(look, 1))}`} />
        {view.ends.map((end, i) => <text key={i} className="their-end" x={r(onTheirs(look, i))} y={THEIRS - 13}>{end}</text>)}
        <rect className="their-ring" y={RING[0]} width={WIDE} height={RING[1] - RING[0]} />
        <path className="their-lines" d={lines(look.line_every, 9)} />
        <path className="their-lines long" d={lines(look.number_every, 15)} />
        {every(look.number_every, look.window).map((v) => <text key={v} className="their-number" x={r(onRing(look, v))} y={RING[1] - 13}>{v.toFixed(1)}</text>)}
        <rect className="ring-ends" y={RING[0]} width={WIDE} height={RING[1] - RING[0]} fill={`url(#${id})`} />
        {words.map(({ what }, i) => <path key={what} className={`leads ${what}`} d={`M${x[what]} ${RING[1]}V${RING[1] + 7}L${r(column(i))} ${ENDS - 8}V${ENDS}`} />)}
        {!agree && <path className="from-to" d={`M${theirs} ${RING[0] + 3}H${own}`} />}
        {!agree && <circle className="own-mark" cx={own} cy={RING[0] + 3} r="5.5" />}
        <circle className="falls-to" cx={theirs} cy={RING[0] + 3} r="5.5" style={{ '--x': `${r(at - theirs)}px`, '--y': `${THEIRS - RING[0] - 3}px` } as CSSProperties} />
        <path className="start-mark" d={`M${middle - 11} ${RING[0]}h22l-11 19Z`} style={{ '--x': `${r(theirs - middle)}px` } as CSSProperties} />
        <circle className="their-mark" cx={at} cy={THEIRS} r="8" />
      </svg>
      <p className="scales-words" style={{ '--of': words.length } as CSSProperties}>
        {words.map(({ what, name, setting }) => <span key={what} className={what}>{name}<strong>{dial(setting)}</strong></span>)}
      </p>
    </div>
  );
}
