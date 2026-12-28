import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { LAST_DAYS } from '../config';
import { isShot } from '../app/collection';
import type { DayBead, lastDays } from '../app/lastDays';
import { shortDate } from '../lib/dates';
import { TasteGround } from './ShotMap';

// The last two weeks: one place across for each day, and up or down for how the cup
// tasted, like the map on Dial in. Each bead leads to its shot or brew. The list under
// it says the same in words, so VoiceOver gets only the sum.
const APART = 0.42; // how far a day's cups spread, to each side of its middle, in days

const across = ({ day, nth, of }: DayBead) => ((day + 0.5 + (of > 1 ? (nth / (of - 1) - 0.5) * 2 * APART * Math.min(1, (of - 1) / 2) : 0)) / LAST_DAYS) * 100;

export function LastDays({ days: { first, beads, words } }: { days: NonNullable<ReturnType<typeof lastDays>> }) {
  return (
    <section className="last-days">
      <div className="list-head"><h2>Last two weeks</h2><p>{words}</p></div>
      <div className="days" style={{ '--days': LAST_DAYS } as CSSProperties} aria-hidden="true">
        <TasteGround />
        <div className="days-plot">
          {beads.map((b) => (
            <Link key={b.entry.id} className={b.taste === null ? 'day-choked' : `bead ${b.feel}`} to={`/${isShot(b.entry) ? 'shots' : 'brews'}/${b.entry.id}`} tabIndex={-1} style={{ left: `${across(b)}%`, '--at': across(b) / 100, '--taste': b.taste ?? undefined } as CSSProperties} />
          ))}
        </div>
        <p className="days-ends"><span>{shortDate(first)}</span><span>today</span></p>
      </div>
    </section>
  );
}
