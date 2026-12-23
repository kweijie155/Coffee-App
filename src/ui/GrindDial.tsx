import type { ReactNode } from 'react';
import { turnAdvice } from '../app/compare';
import { grindChange } from '../app/grind';
import { defaultRules } from '../engine';
import { DialRing } from './DialRing';

// The grind: the number, which way to turn the grinder for it, and its ring.
// The words are beside the number, not under the ring, where K's hand would
// cover them. Both sets of words lie in the same place, one of them unseen, so the
// ring stays where it is when they change under K's thumb.
// from: the last setting K ground at, espresso or filter, which is where the
// grinder stands now. children: the notes about how sure the recipe's number is.
export function GrindDial({ value, recipe, from, limits, onChange, children }: { value: number; recipe: number; from: number | null; limits: [number, number]; onChange: (v: number) => void; children?: ReactNode }) {
  const change = grindChange(recipe, value);
  const finest = value === limits[0] && value > defaultRules.gear.grinder.dial.min;
  const advice = turnAdvice(from, recipe);
  return (
    <div className="grind">
      <span className="grind-value figure">{value.toFixed(2)}</span>
      <div className="grind-words">
        <div className={change ? 'away' : undefined}>
          <p className="grind-head"><span className="grind-label">Grinder</span>{children}</p>
          <p className="grind-hint">{advice ? <strong>{advice}</strong> : 'Slide to change it'}</p>
        </div>
        <div className={change ? undefined : 'away'}>
          <p className="grind-head"><strong>{finest ? 'As fine as is safe' : change}</strong></p>
          <p className="grind-hint"><button type="button" onClick={() => onChange(recipe)}>Back to {recipe.toFixed(2)}</button></p>
        </div>
      </div>
      <DialRing value={value} earlier={from === null ? [] : [from]} recipe={recipe} limits={limits} onChange={onChange} />
    </div>
  );
}
