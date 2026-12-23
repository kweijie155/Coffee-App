import { useId } from 'react';
import type { ScaleEnd } from '../app/words';
import type { TasteWord } from '../engine';
import chocolate from './flavours/chocolate.svg';
import citrus from './flavours/citrus.svg';

const END_MARKS = [citrus, chocolate];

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
            <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{kind === 'strength' && <Bars filled={i + 1} of={options.length} />}{o.label}</span>
          </label>
        ))}
      </div>
      <p className="scale-ends" id={`${name}-ends`}>
        {ends.map((e, i) => {
          const picked = value && (i === 0 ? value < 0 : value > 0) ? value : null;
          return <span key={e.label}>{kind === 'extraction' && <img key={picked} className={picked ? 'end-mark picked' : 'end-mark'} src={END_MARKS[i]} alt="" />}<strong>{e.label}:</strong> {e.cue}</span>;
        })}
      </p>
      {error && <p className="error-text">{error}</p>}
    </fieldset>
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
