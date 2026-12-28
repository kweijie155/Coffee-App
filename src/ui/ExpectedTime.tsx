import type { CSSProperties } from 'react';
import type { Expected } from '../app/whatIf';

const AGAINST = { fast: 'Faster than the recipe\'s time.', right: 'Within the recipe\'s time.', slow: 'Slower than the recipe\'s time.' };

// How long a shot would take where the ring stands now. The mark moves with the ring,
// over the time the recipe asks for.
export function ExpectedTime({ run }: { run: Expected }) {
  const [from, to] = run.band;
  return (
    <p className={`expect ${run.fits}`}>
      <span className="expect-scale" aria-hidden="true" style={{ '--from': from, '--to': to, '--at': run.place } as CSSProperties}><i /><b /></span>
      Runs {run.words}<span className="visually-hidden">. {AGAINST[run.fits]}</span>
    </p>
  );
}
