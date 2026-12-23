import type { CSSProperties } from 'react';

// What to change for the next one, beside its new number: the basket, the cup, the
// water, the heat or the time, going from the old level to the new one. It shows
// which way, not how far. The numbers beside it say that.
export type Changes = 'dose' | 'yield' | 'water' | 'temperature' | 'steep';
const [LOW, HIGH] = [0.34, 0.72]; // how full

const VESSELS: Record<Exclude<Changes, 'steep'>, { inside: string; top: number; bottom: number; lines: string }> = {
  dose: { inside: 'M9 14h38l-3.5 25a4 4 0 0 1-4 3.5h-23a4 4 0 0 1-4-3.5Z', top: 14, bottom: 42.5, lines: 'M5.5 12.5h45M19 47.5h18' },
  yield: { inside: 'M9 16h32v11a14 14 0 0 1-14 14h-4a14 14 0 0 1-14-14Z', top: 16, bottom: 41, lines: 'M41 20h2.5a6 6 0 0 1 0 12h-4M7 47h36' },
  water: { inside: 'M17 12h22v7l7 22a4 4 0 0 1-4 5H14a4 4 0 0 1-4-5l7-22Z', top: 14, bottom: 46, lines: 'M14 12h28' },
  temperature: { inside: 'M23 32V11a5 5 0 0 1 10 0v21a9.5 9.5 0 1 1-10 0Z', top: 8, bottom: 34, lines: 'M38 14h5M38 21h5M38 28h5' },
};

export function ChangePicture({ what, more }: { what: Changes; more: boolean }) {
  const [was, now] = more ? [LOW, HIGH] : [HIGH, LOW];
  if (what === 'steep') {
    return (
      <svg className="change-picture" viewBox="0 0 56 56" aria-hidden="true">
        <circle className="vessel" cx="28" cy="30" r="19" /><path className="vessel" d="M22 5h12M28 5v6" />
        <path className="change-hand" d="M28 30V17" style={{ '--was': more ? '-70deg' : '70deg' } as CSSProperties} /><circle className="change-dot" cx="28" cy="30" r="2.5" />
        <Way more={more} />
      </svg>
    );
  }
  const { inside, top, bottom, lines } = VESSELS[what];
  const height = bottom - top;
  return (
    <svg className={`change-picture ${what}`} viewBox="0 0 56 56" aria-hidden="true">
      <clipPath id={`change-${what}`}><path d={inside} /></clipPath>
      <g clipPath={`url(#change-${what})`}>
        <rect className="level" width="56" height="56" y={bottom - now * height} style={{ '--y': `${(now - was) * height}px` } as CSSProperties} />
        {what === 'temperature' && <circle className="level still" cx="28" cy="40" r="10" />}
      </g>
      <path className="vessel" d={`${inside}${lines}`} />
      <Way more={more} />
    </svg>
  );
}

// A small arrow on the corner
const Way = ({ more }: { more: boolean }) => <g className={more ? 'way more' : 'way'}><circle cx="46" cy="46" r="9" /><path d={more ? 'M46 50.5v-9M42 45l4-4 4 4' : 'M46 41.5v9M42 47l4 4 4-4'} /></g>;
