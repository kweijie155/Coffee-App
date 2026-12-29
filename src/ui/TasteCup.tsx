import { useState, type CSSProperties, type Ref } from 'react';
import { tasteLook, type TasteLook } from '../app/tasteLook';
import chocolate from './flavours/chocolate.svg';
import lemon from './flavours/lemon.svg';

const HEART = 'M32 41.5C26 36.8 22.6 33.4 22.6 29.4a4.9 4.9 0 0 1 9.4-1.9 4.9 4.9 0 0 1 9.4 1.9c0 4-3.4 7.4-9.4 12.1Z';
const DROPS = [[-15, -13], [-6, -19], [5, -17], [14, -14], [18, -4], [-19, -3]]; // where they fly to

// The cup beside the taste questions, from above. What K picks jumps into it (jump.ts):
// lemon for sour, chocolate for bitter, and a heart when it was right. How strong it was
// is how dark it gets. A picture of the answers only, so VoiceOver doesn't hear of it.
export function TasteCup({ ref, drink, extraction, strength, more }: { ref: Ref<HTMLSpanElement>; drink: 'espresso' | 'coffee'; extraction: number | null; strength: number | null; more: number }) {
  const look = tasteLook(extraction, strength);
  const answers = `${extraction} ${strength} ${more}`;
  const [last, setLast] = useState<{ answers: string; look: TasteLook; was: TasteLook | null }>({ answers, look, was: null });
  if (last.answers !== answers) setLast({ answers, look, was: last.look });
  const { was } = last; // null until K changes an answer, so a cup that opens with its answers stands still
  const other = was && (was.on !== look.on || was.much !== look.much);
  return (
    <span ref={ref} className="taste-cup" data-drink={drink} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <ellipse className="cup-shade" cx="33" cy="35" rx="29" ry="28" />
        <circle className="cup-saucer" cx="32" cy="32" r="29" />
        <circle className="cup-saucer-ring" cx="32" cy="32" r="22.5" />
        <rect className="cup-rim" x="46" y="28.5" width="14" height="7" rx="3.5" transform="rotate(-38 32 32)" />
        <circle className="cup-rim" cx="32" cy="32" r="19.5" />
        <clipPath id="taste-cup"><circle cx="32" cy="32" r="16.5" /></clipPath>
        <g clipPath="url(#taste-cup)">
          <circle className="cup-coffee" cx="32" cy="32" r="17" style={{ '--dark': (was ?? look).dark } as CSSProperties} />
          {was && was.dark !== look.dark && <circle key={answers} className="cup-coffee spreading" cx="32" cy="32" r="17" style={{ '--dark': look.dark } as CSSProperties} />}
          <circle className="cup-crema" cx="32" cy="32" r="15.6" />
          <path className="cup-light" d="M20.5 27.5a12.4 12.4 0 0 1 6.5-6.6" />
          {was && <g key={`${answers} waves`} className="cup-waves"><circle cx="32" cy="32" r="15" /><circle cx="32" cy="32" r="15" /></g>}
          {other && <Floating key={`${answers} was`} look={was} sinks />}
          <Floating key={`${look.on} ${look.much}`} look={look} lands={Boolean(other)} />
        </g>
        {was && <g key={`${answers} drops`} className="cup-drops">{DROPS.map(([x, y]) => <circle key={x} cx="32" cy="30" r="1.7" style={{ '--x': `${x}px`, '--y': `${y}px`, '--dark': look.dark } as CSSProperties} />)}</g>}
      </svg>
    </span>
  );
}

function Floating({ look: { on, much }, lands, sinks }: { look: TasteLook; lands?: boolean; sinks?: boolean }) {
  const how = `floating${lands ? ' lands-in' : ''}${sinks ? ' sinks' : ''}`;
  if (!on) return null;
  if (on === 'heart') return <path className={`${how} cup-heart`} d={HEART} />;
  const size = much ? 21 : 14;
  return <image className={how} href={on === 'lemon' ? lemon : chocolate} x={32 - size / 2} y={32 - size / 2} width={size} height={size} />;
}
