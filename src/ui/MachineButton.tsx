import type { CSSProperties } from 'react';
import { warmth } from '../app/session';
import { defaultRules } from '../engine';

// K taps it when switching the machine on or off. The small line is the warm-up.
// The colour rises with it, and there is steam until the machine is warm.
export function MachineButton({ minutes, onTap }: { minutes: number | null; onTap: () => void }) {
  const left = minutes === null ? 0 : defaultRules.esp.tca_mapping.warmup_warning_below_min - minutes;
  const state = minutes === null ? 'off' : left > 0 ? 'cold' : 'warm';
  return (
    <button type="button" className={`button machine ${state}`} style={{ '--warmth': warmth(minutes) } as CSSProperties} onClick={onTap}>
      <i className="machine-heat" aria-hidden="true" />
      <svg className="machine-picture" viewBox="0 0 32 32" aria-hidden="true">
        {[10.5, 16, 21.5].map((x) => <path key={x} className="machine-steam" d={`M${x} 7.5c-1.6-1.4 1.6-2.6 0-4.4`} />)}
        <path className="machine-body" d="M4.5 10h23v7.5h-23Z" />
        <path d="M4.5 10h23v7.5h-23ZM7 17.5V28M25 17.5V28M4 28.5h24M13 17.5V20h6v-2.5M19.5 20.5l4 1M13.5 24.5h5V26a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5Z" />
        <circle className="machine-lamp" cx="23" cy="13.7" r="1.5" />
      </svg>
      <span>
        {minutes === null ? 'Machine on' : 'Machine off'}
        <small>{minutes === null ? 'times the warm-up' : left > 0 ? `warm in ${left} min` : `on for ${minutes} min`}</small>
      </span>
    </button>
  );
}
