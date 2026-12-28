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
export function doneEvent({ id, after }: UpkeepJob): Pick<AppEvent, 'type'> & { detail: Record<string, unknown> } {
  if (after === null) return { type: 'upkeep', detail: { job: id } };
  if (after === 'maintenance') return { type: 'maintenance', detail: { job: id } };
  return { type: 'gear_changed', detail: { field: after } };
}

// Before there was upkeep, "maintenance" stood for either of the two machine jobs.
function isDone(job: UpkeepJob, e: AppEvent): boolean {
  if (e.type === 'gear_changed') return job.after !== null && e.detail?.field === job.after;
  if (e.type === 'maintenance') return job.after === 'maintenance' && (e.detail?.job ?? job.id) === job.id;
  return e.type === 'upkeep' && e.detail?.job === job.id;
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

// One job at a time: the one that is overdue the most. later: the day K tapped "Later".
export function dueNow(states: JobState[], later: string | null, today: string): JobState | null {
  if (later === today) return null;
  return states.filter((s) => s.due).sort((a, b) => b.share - a.share)[0] ?? null;
}

// Everything the gear has done so far.
export function totals({ shots, brews }: Pick<LogData, 'shots' | 'brews'>) {
  const all = [...shots, ...brews];
  const first = Math.min(...all.map((x) => ms(x.timestamp)));
  return { shots: shots.length, brews: brews.length, ground_g: all.reduce((sum, x) => sum + x.dose_g, 0), since: all.length ? localDate(new Date(first)) : null };
}
