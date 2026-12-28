import type { CSSProperties } from 'react';
import { track, type Freshness } from '../app/freshness';

// A line of all the days of a coffee, with its best ones filled, and a bean on the
// day it is now. The words under it say the same.
export function FreshTrack({ of }: { of: Freshness }) {
  const { first, last, now } = track(of);
  return (
    <span className="fresh" style={{ '--first': first, '--last': last, '--now': now } as CSSProperties}>
      <span className="fresh-track" aria-hidden="true">
        <i className="fresh-best" />
        <svg className="fresh-now" viewBox="0 0 24 24"><g transform="rotate(38 12 12)"><ellipse cx="12" cy="12" rx="7" ry="9.6" /><path d="M12 2.4c-3.4 4 3.4 6.6 0 9.6s-3.4 5.6 0 9.6" /></g></svg>
      </span>
      <strong>{of.words}</strong>
    </span>
  );
}
