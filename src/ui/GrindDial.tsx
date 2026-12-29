import { useState, type ReactNode } from 'react';
import { turnAdvice } from '../app/compare';
import { grindChange } from '../app/grind';
import type { LogEntry } from '../app/log';
import { shotMap } from '../app/shotMap';
import type { Expected } from '../app/whatIf';
import { defaultRules } from '../engine';
import { DialRing } from './DialRing';
import { ExpectedTime } from './ExpectedTime';
import { Rolling } from './Rolling';
import { MapWords } from './ShotMap';

// The grind: the number, which way to turn the grinder for it, and its ring.
// The words are beside the number, not under the ring, where K's hand would
// cover them. Both sets of words lie in the same place, one of them unseen, so the
// ring stays where it is when they change under K's thumb.
// stands: the last thing K ground, espresso or filter, which is where the grinder
// stands now. before: the shot or brew that the card's headline compares with.
// tried: what K made with this bag before, oldest first, for the map over the ring.
// run: how long a shot would take where the ring stands now, if the app can say.
// children: a note about how sure the recipe's number is.
export function GrindDial({ value, recipe, stands, before, tried, limits, run, onChange, children }: { value: number; recipe: number; stands: LogEntry | null; before: LogEntry | undefined; tried: LogEntry[]; limits: [number, number]; run?: Expected | null; onChange: (v: number) => void; children?: ReactNode }) {
  const change = grindChange(recipe, value);
  const finest = value === limits[0] && value > defaultRules.gear.grinder.dial.min;
  const advice = turnAdvice(stands, before, recipe);
  const [byHand, setByHand] = useState<number | null>(null); // where K's thumb put it. The number doesn't roll under it
  return (
    <div className="grind">
      <span className="grind-value figure"><Rolling of="grind" from={stands?.grind_setting.toFixed(2)} value={value.toFixed(2)} still={value === byHand} /></span>
      <div className="grind-words">
        <div className={change ? 'away' : undefined}>
          <p className="grind-head"><span className="grind-label">Grinder</span>{children}</p>
          <p className="grind-hint">{advice ? <strong>{advice}</strong> : 'Slide to change it'}</p>
        </div>
        <div className={change ? undefined : 'away'}>
          <p className="grind-head"><strong>{finest ? 'As fine as is safe' : change}</strong></p>
          <p className="grind-hint"><button type="button" onClick={() => onChange(recipe)}>Back to {recipe.toFixed(2)}</button></p>
        </div>
        {run && <ExpectedTime run={run} />}
      </div>
      <DialRing value={value} earlier={stands ? [stands.grind_setting] : []} recipe={recipe} beads={shotMap(tried)} limits={limits} onChange={(v) => { setByHand(v); onChange(v); }} />
      {tried.length > 0 && <MapWords entries={tried} />}
    </div>
  );
}
