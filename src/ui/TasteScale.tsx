import { useId } from 'react';
import type { ScaleEnd } from '../app/words';
import type { TasteWord } from '../engine';
import { LoneBean } from './CoffeePicture';
import chocolate from './flavours/chocolate.svg';
import lemon from './flavours/lemon.svg';

// One of the two taste questions: five answers with the goal in the middle, and
// what each end feels like. The two look different on purpose, because sour or
// bitter and weak or strong are easy to mix up. Real radio inputs underneath.
export function TasteScale({ kind, label, options, ends, value, onChange, error }: { kind: 'extraction' | 'strength'; label: string; options: TasteWord[]; ends: [ScaleEnd, ScaleEnd]; value: number | null; onChange: (v: number) => void; error?: string }) {
  const name = useId();
  return (
    <fieldset className={`scale ${kind}`} aria-invalid={error ? true : undefined} aria-describedby={`${name}-ends`}>
      <legend>{label}</legend>
      <div className="scale-row">
        {options.map((o, i) => (
          <label key={o.value} className={o.value === 0 ? 'goal' : undefined}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{kind === 'strength' ? <Bars filled={i + 1} of={options.length} /> : <Tastes like={o.value} />}{o.label}</span>
          </label>
        ))}
      </div>
      <p className="scale-ends" id={`${name}-ends`}>
        {ends.map((e) => <span key={e.label}><strong>{e.label}:</strong> {e.cue}</span>)}
      </p>
      {error && <p className="error-text">{error}</p>}
    </fieldset>
  );
}

// Lemon for sour and chocolate for bitter, larger when there is a lot of it.
function Tastes({ like }: { like: number }) {
  return (
    <i className={Math.abs(like) === 1 ? 'taste-mark small' : 'taste-mark'} aria-hidden="true">
      {like === 0 ? <LoneBean roast="medium_light" round={false} /> : <img src={like < 0 ? lemon : chocolate} alt="" draggable={false} />}
    </i>
  );
}

// More bars, more strength.
function Bars({ filled, of }: { filled: number; of: number }) {
  return (
    <svg className="bars" viewBox={`0 0 ${of * 6 - 2} 14`} aria-hidden="true">
      {Array.from({ length: of }, (_, i) => <rect key={i} x={i * 6} y={10 - i * 2.5} width="4" height={4 + i * 2.5} rx="1" opacity={i < filled ? 1 : 0.25} />)}
    </svg>
  );
}
