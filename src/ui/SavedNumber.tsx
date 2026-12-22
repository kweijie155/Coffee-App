import { useState } from 'react';
import { readNumber } from '../app/numbers';
import { NumberField } from './bits';

// Saves when K leaves the field, and only if the number makes sense. Give it a
// key that holds the saved number, so the field starts again when an import or
// another button changes it.
export function SavedNumber({ label, unit, saved, valid, problem, onSave, hint }: { label: string; unit?: string; saved: number | null; valid: (n: number) => boolean; problem: string; onSave: (n: number | null) => void; hint?: string }) {
  const [text, setText] = useState(saved === null ? '' : String(saved));
  const n = readNumber(text);
  const ok = n === null || valid(n);
  const [left, setLeft] = useState(false);
  return (
    <div onBlur={() => { setLeft(true); if (ok) onSave(n); }} onFocus={() => setLeft(false)}>
      <NumberField label={label} unit={unit} value={text} onChange={setText} hint={hint} error={left && !ok ? `${problem} Not saved.` : undefined} />
    </div>
  );
}
