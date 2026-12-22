import { useState } from 'react';
import { varietiesFor, varietyGroups, varietyLabel } from '../parser/variety';
import { Chips, Field } from './bits';

const OTHER = 'other';

// Heirloom, Gesha and so on. The usual ones for the origin are one tap away, and
// the phone's own menu holds the rest.
export function Varieties({ origin, picked, typed, onPick, onType }: { origin: string; picked: string[]; typed: string; onPick: (v: string[]) => void; onType: (v: string) => void }) {
  const [typing, setTyping] = useState(false);
  const shown = [...new Set([...varietiesFor(origin), ...picked])];
  return (
    <div className="varieties">
      <Chips label="Variety" options={shown.map((v) => ({ value: v, label: v }))} value={picked} onChange={onPick} />
      <div className="field">
        <select aria-label="More varieties" value="" onChange={(e) => (e.target.value === OTHER ? setTyping(true) : onPick([...picked, e.target.value]))}>
          <option value="">More varieties</option>
          <option value={OTHER}>Not in this list, type it</option>
          {varietyGroups().map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.names.filter((v) => !picked.includes(v)).map((v) => <option key={v} value={v}>{varietyLabel(v)}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      {(typing || typed !== '') && (
        <Field label="Other variety">{(p) => <input {...p} type="text" autoComplete="off" autoFocus={typing} value={typed} onChange={(e) => onType(e.target.value)} />}</Field>
      )}
      <p className="hint">Kept with the coffee. It doesn't change the recipe.</p>
    </div>
  );
}
