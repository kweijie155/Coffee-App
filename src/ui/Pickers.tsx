import { useId, type CSSProperties, type ReactNode } from 'react';
import type { BeanLook } from '../app/beanLook';
import { PROCESS, ROAST } from '../app/words';
import type { Process, RoastClass } from '../engine';
import { ROAST_CLASSES } from '../parser/glossary';
import { CoffeePicture, LoneBean } from './CoffeePicture';

interface Question<T> { value: T | ''; onChange: (v: T) => void; hint?: ReactNode; error?: string; mark?: ReactNode }

// One answer out of a few, each with a picture. Labelled and marked like a Field,
// with real radio inputs underneath, so the keyboard and VoiceOver treat it as one
// question. The one that is picked has an edge, so it is not told by colour alone.
function PicturePicker<T extends string>({ kind, label, options, value, onChange, hint, error, mark }: Question<T> & { kind: string; label: string; options: { value: T; name: string; note?: string; picture: ReactNode }[] }) {
  const id = useId();
  const notes = hint || error ? `${id}-notes` : undefined;
  const at = options.findIndex((o) => o.value === value);
  return (
    <div className="field" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={notes} aria-invalid={error ? true : undefined}>
      <div className="field-head"><span id={`${id}-label`} className="field-label">{label}</span>{mark}</div>
      <div className={`picker ${kind}`} style={{ '--of': options.length, '--at': at } as CSSProperties}>
        {at >= 0 && <i className="thumb" aria-hidden="true" />}
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={id} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="pick">{o.picture}<span>{o.name}{o.note && <small>{o.note}</small>}</span></span>
          </label>
        ))}
      </div>
      {notes && (
        <div id={notes}>
          {hint && <p className="hint">{hint}</p>}
          {error && <p className="error-text">{error}</p>}
        </div>
      )}
    </div>
  );
}

// Six beans, from light to dark. look: the coffee so far.
export const RoastPicker = ({ look, ...rest }: Question<RoastClass> & { look: BeanLook }) => (
  <PicturePicker {...rest} kind="roast" label="Roast level" options={ROAST_CLASSES.map((r) => ({ value: r, name: ROAST[r], picture: <LoneBean roast={r} round={look.round} /> }))} />
);

// Five bags, with the bean in the roast level K picked.
const PROCESSES: Process[] = ['washed', 'natural', 'honey', 'wet_hulled', 'experimental'];
export const ProcessPicker = ({ look, ...rest }: Question<Process> & { look: BeanLook }) => (
  <PicturePicker
    {...rest} kind="process" label="Process"
    options={PROCESSES.map((p) => ({ value: p, name: PROCESS[p], note: p === 'experimental' ? 'Anaerobic, co-ferment and the like' : undefined, picture: <CoffeePicture look={{ ...look, process: p, roast: look.roast ?? 'medium_light', decaf: false }} /> }))}
  />
);
