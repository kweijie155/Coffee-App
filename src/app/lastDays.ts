// The picture on top of History: what K made in the last two weeks and how it tasted,
// day by day. src/ui/LastDays.tsx draws it.
import { LAST_DAYS } from '../config';
import { addDays, daysBetween, localDate } from '../lib/dates';
import { isShot } from './collection';
import { byTime, type LogEntry } from './log';
import { feel } from './words';

export interface DayBead {
  entry: LogEntry;
  day: number; // 0 is the first, and the last is today
  nth: number; // which of that day's cups it is, from 0, and how many there were
  of: number;
  taste: number | null; // from -2, very sour, to 2, very bitter. null: choked, so not tasted
  feel: ReturnType<typeof feel>;
}

// Which cup a tap is for: the nearest one, as they can lie closer together than a finger
// is wide. -1: none is near.
const REACH = 28; // px
export function nearest(beads: { x: number; y: number }[], x: number, y: number): number {
  const far = beads.map((b) => Math.hypot(b.x - x, b.y - y));
  return far.indexOf(Math.min(REACH, ...far));
}

const count = (n: number, what: string) => (n ? [`${n} ${what}${n === 1 ? '' : 's'}`] : []);

// null when there is nothing to show.
export function lastDays(entries: LogEntry[], now: Date): { first: string; beads: DayBead[]; words: string } | null {
  const today = localDate(now);
  const first = addDays(today, 1 - LAST_DAYS);
  const days = entries
    .map((entry) => ({ entry, day: daysBetween(first, localDate(new Date(entry.timestamp))) }))
    .filter(({ day }) => day >= 0 && day < LAST_DAYS)
    .sort((a, b) => byTime(a.entry, b.entry));
  if (!days.length) return null;
  const beads = days.map(({ entry, day }): DayBead => {
    const that = days.filter((d) => d.day === day);
    return { entry, day, nth: that.findIndex((d) => d.entry === entry), of: that.length, taste: entry.taste?.extraction ?? null, feel: feel(entry.taste) };
  });
  const shots = beads.filter((b) => isShot(b.entry)).length;
  const good = beads.filter((b) => b.feel === 'balanced').length;
  const balanced = good === 0 ? 'none balanced' : good < beads.length ? `${good} balanced` : beads.length === 1 ? 'balanced' : 'all balanced';
  return { first, beads, words: `${[...count(shots, 'shot'), ...count(beads.length - shots, 'brew')].join(' and ')}, ${balanced}` };
}
