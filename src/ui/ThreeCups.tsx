import type { CSSProperties, ReactNode } from 'react';
import { defaultRules } from '../engine';
import citrus from './flavours/citrus.svg';
import tea from './flavours/tea.svg';

// The three cups of the taste check. make: what goes into each. taste: they have
// changed places and look the same; above a cup stands what K calls it. look: they
// are lifted, and the numbers under them come out.
const { cups } = defaultRules.tasting.reference_cups;
const small = (href: string) => <image href={href} x="-15" y="-15" width="30" height="30" />;
const TASTES_LIKE: Record<string, ReactNode> = {
  sour: small(citrus),
  bitter: <><path className="tonic" d="M-4-15h8v7c0 3 5 4 5 9v11a3 3 0 0 1-3 3H-6a3 3 0 0 1-3-3V1c0-5 5-6 5-9Z" /><path className="tonic-label" d="M-9 2H9v7H-9Z" /><circle className="fizz" cx="-2" cy="-3" r="1.3" /><circle className="fizz" cx="2.5" cy="-7" r="1" /></>,
  drying: small(tea),
};
const PLACE = 104; // from one cup to the next

export function ThreeCups({ at, calls = [], numbers = [] }: { at: 'make' | 'taste' | 'look'; calls?: (string | null)[]; numbers?: (number | null)[] }) {
  return (
    <svg className={`scene three-cups ${at}`} viewBox="0 0 340 124" aria-hidden="true">
      <rect className="wood" x="4" y="108" width="332" height="9" rx="3" /><rect className="wood dim" x="4" y="113" width="332" height="4" rx="2" />
      {cups.map((cup, i) => {
        const id = at === 'make' ? cup.id : calls[i];
        const number = at === 'make' ? i + 1 : numbers[i];
        return (
          <g key={cup.id} transform={`translate(${66 + i * PLACE} 108)`}>
            <rect className="china edge" x="-35" y="-10" width="66" height="8" rx="4" />
            {at === 'look' && <g className="under"><rect className="tag-paper" x="-17" y="-37" width="30" height="27" rx="5" /><text key={number} x="-2" y="-16">{number ?? '?'}</text></g>}
            <g className="moving-cup" style={{ '--n': i } as CSSProperties}>
              {at !== 'look' && id && <g transform="translate(-2 -86)"><g key={id} className="tastes-like">{TASTES_LIKE[id]}</g></g>}
              <path className="china edge" d="M-27-62h50v26a24 24 0 0 1-24 24h-2a24 24 0 0 1-24-24Z" />
              <path className="wire china-wire" d="M23-53h5a9.5 9.5 0 0 1 0 19h-6" />
              {at !== 'look' && <text x="-2" y="-30">{number ?? '?'}</text>}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
