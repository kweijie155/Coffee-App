// What the machine, the grinder and the water need, counted from the log (chapter 12).
import { defaultRules, type UpkeepJob } from '../engine';
import { localDate } from '../lib/dates';
import type { AppEvent } from '../storage/types';
import { ms, type LogData } from './log';

export interface JobState {
  job: UpkeepJob;
  every: number | null; // K's own number, or the rule's. null: no reminder
  used: number; // days of use, or months, since it was last done
  lastDone: string | null; // a day
  share: number; // of the way there: 1 is due, more is overdue
  due: boolean;
}

// The event that says a job is done. The names are those the learning knows
// (shotWeights and isReAnchor in learning.ts).
export function doneEvent({ id: job, after }: UpkeepJob): { type: AppEvent['type']; detail: Record<string, unknown> } {
  if (after === null) return { type: 'upkeep', detail: { job } };
  if (after === 'maintenance') return { type: 'maintenance', detail: { job } };
  return { type: 'gear_changed', detail: { field: after, job } };
}

// An event without a job is from before upkeep, when one record stood for all jobs with
// the same effect: a backflush or a shower screen, new water or a new filter. Now a
// change that is no job has null.
function isDone(job: UpkeepJob, { type, detail }: AppEvent): boolean {
  const { type: mine, detail: { field } } = doneEvent(job);
  return type === mine && detail?.field === field && (detail?.job === job.id || (detail?.job === undefined && type !== 'upkeep'));
}

const day = (iso: string) => localDate(new Date(iso));

// Whole months from one moment to another.
function monthsBetween(from: Date, to: Date): number {
  const months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  return Math.max(0, to.getDate() < from.getDate() ? months - 1 : months);
}

export function upkeep(data: LogData, now: Date, { jobs } = defaultRules.upkeep): JobState[] {
  const { since, every: own } = data.settings.upkeep;
  return jobs.map((job) => {
    const counts = [job, ...jobs.filter((other) => other.includes.includes(job.id))]; // clean burrs are brushed too
    const done = data.events.filter((e) => counts.some((j) => isDone(j, e))).map((e) => e.at).sort((a, b) => ms(a) - ms(b)).at(-1);
    const from = done ?? since;
    const used = job.unit === 'months'
      ? monthsBetween(new Date(from ?? now), now)
      : new Set([...data.shots, ...(job.on === 'grinder' ? data.brews : [])].filter((x) => from === null || ms(x.timestamp) > ms(from)).map((x) => day(x.timestamp))).size;
    const every = job.id in own ? own[job.id] : job.every;
    const share = every === null ? 0 : used / every;
    return { job, every, used, lastDone: done === undefined ? null : day(done), share, due: share >= 1 };
  });
}

const UNIT = { days_of_use: 'day of use', months: 'month' };

// "7 days of use", "1 month"
export const amount = ({ unit }: UpkeepJob, n: number) => `${n} ${n === 1 ? UNIT[unit] : UNIT[unit].replace(/^\w+/, '$&s')}`;

// "3 of 7 days of use", and "After 8 days of use" once it is due.
export function howFar({ job, every, used }: Pick<JobState, 'job' | 'every' | 'used'>): string {
  if (every === null) return 'No reminder';
  return used < every ? `${used} of ${amount(job, every)}` : `After ${amount(job, used)}`;
}

// The job that comes first, or null when K wants no reminders.
export const nextUp = (states: JobState[]): JobState | null => states.filter((s) => s.every !== null).sort((a, b) => b.share - a.share)[0] ?? null;

// The one that is overdue the most. later: the day K tapped "Later".
export function dueNow(states: JobState[], later: string | null, today: string): JobState | null {
  const first = later === today ? null : nextUp(states);
  return first?.due ? first : null;
}

// Everything the gear has done so far.
export function totals({ shots, brews }: Pick<LogData, 'shots' | 'brews'>) {
  const all = [...shots, ...brews];
  const first = Math.min(...all.map((x) => ms(x.timestamp)));
  return { shots: shots.length, brews: brews.length, ground_g: all.reduce((sum, x) => sum + x.dose_g, 0), since: all.length ? localDate(new Date(first)) : null };
}
