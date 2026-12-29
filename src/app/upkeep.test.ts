// Upkeep (chapter 12): the numbers are in maintenance.json, the counting is here.
import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { brew, logData, shot } from '../storage/testData';
import type { AppEvent, Settings } from '../storage/types';
import type { LogData } from './log';
import { doneEvent, dueNow, howFar, nextUp, totals, upkeep, type JobState } from './upkeep';

const NOW = new Date('2026-12-28T04:00:00Z'); // noon in Singapore
const jobs = defaultRules.upkeep.jobs;
const at = (daysAgo: number, hour = 4) => new Date(Date.UTC(2026, 11, 28 - daysAgo, hour)).toISOString();
const pulled = (...daysAgo: number[]) => daysAgo.map((d, i) => shot({ id: `s${i}`, timestamp: at(d) }));
const brewed = (...daysAgo: number[]) => daysAgo.map((d, i) => brew({ id: `w${i}`, timestamp: at(d) }));
const event = (type: AppEvent['type'], daysAgo: number, detail?: AppEvent['detail'], hour?: number): AppEvent => ({ id: `${type}${daysAgo}${JSON.stringify(detail)}`, type, at: at(daysAgo, hour), detail });
const log = (c: Partial<Omit<LogData, 'settings' | 'beans'>> = {}, own: Partial<Settings['upkeep']> = {}): LogData => {
  const d = logData(c);
  return { ...d, settings: { ...d.settings, upkeep: { since: null, every: {}, ...own } } };
};
const state = (d: LogData, id: string, now = NOW) => upkeep(d, now).find((s) => s.job.id === id)!;
const days = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('the rules of upkeep', () => {
  it('only name what the learning knows', () => {
    const { guardrails, learning } = defaultRules.esp;
    for (const { after } of jobs) expect([null, 'maintenance', ...guardrails.no_learning_after_change_of, ...learning.re_anchor_on]).toContain(after);
  });
  it('have steps, a reason and a source for every job', () => {
    for (const job of jobs) {
      expect(job.steps.length, job.id).toBeGreaterThan(2);
      expect([job.why, job.source, job.tag].every(Boolean), job.id).toBe(true);
      expect(job.every !== null || job.suggested !== undefined, job.id).toBe(true);
      for (const other of job.includes) expect(jobs.map((j) => j.id)).toContain(other);
    }
  });
});

describe('days of use', () => {
  it('count a day once, and not the days without coffee', () => {
    expect(state(log({ shots: pulled(20, 9, 9, 1) }), 'backflush_detergent')).toMatchObject({ used: 3, lastDone: null, due: false });
  });
  it('are days with a shot for the machine, and days with anything for the grinder', () => {
    const d = log({ shots: pulled(5), brews: brewed(5, 4, 3) });
    expect(state(d, 'shower_screen').used).toBe(1);
    expect(state(d, 'brush_grinder').used).toBe(3);
  });
  it('start when this version came to the phone, if the job was never done', () => {
    expect(state(log({ shots: pulled(20, 9, 2, 1) }, { since: at(5) }), 'backflush_detergent').used).toBe(2);
  });
  it('start again when the job is done, with what comes after it on that day', () => {
    const d = log({ shots: pulled(4, 3, 2), events: [event('maintenance', 3, { job: 'backflush_detergent' }, 3)] });
    expect(state(d, 'backflush_detergent')).toMatchObject({ used: 2, lastDone: '2026-12-25' });
    expect(state(d, 'shower_screen')).toMatchObject({ used: 3, lastDone: null });
  });
  it('go by the last time it was done', () => {
    const d = log({ shots: pulled(9, 6, 1), events: [event('upkeep', 2, { job: 'brush_grinder' }), event('upkeep', 8, { job: 'brush_grinder' })] });
    expect(state(d, 'brush_grinder')).toMatchObject({ used: 1, lastDone: '2026-12-26' });
  });
});

describe('what K recorded before there was upkeep', () => {
  it('counts a clean machine for both jobs it stood for', () => {
    const d = log({ shots: pulled(4, 2, 1), events: [event('maintenance', 3)] });
    expect(['backflush_detergent', 'shower_screen'].map((id) => state(d, id).used)).toEqual([2, 2]);
    expect(state(d, 'brush_grinder').used).toBe(3);
  });
  it('counts work on the burrs as clean burrs, and a brush comes with it', () => {
    const d = log({ shots: pulled(4, 2), events: [event('gear_changed', 3, { field: 'burrs' }), event('gear_changed', 1, { field: 'basket_id' })] });
    expect(['clean_burrs', 'brush_grinder', 'shower_screen'].map((id) => state(d, id).used)).toEqual([1, 1, 2]);
  });
});

it('different water is no new filter, but what K recorded before could be either', () => {
  const water = (detail: AppEvent['detail']) => state(log({ events: [event('gear_changed', 3, { field: 'water_profile', ...detail })] }), 'water_filter').lastDone;
  expect(water({})).toBe('2026-12-25');
  expect(water({ job: null })).toBeNull();
  expect(water({ job: 'water_filter' })).toBe('2026-12-25');
});

describe('when a job is due', () => {
  it('is on the day its number is reached', () => {
    const { every } = jobs.find((j) => j.id === 'brush_grinder')!;
    expect(state(log({ shots: pulled(...days(every! - 1)) }), 'brush_grinder')).toMatchObject({ due: false });
    expect(state(log({ shots: pulled(...days(every!)) }), 'brush_grinder')).toMatchObject({ due: true, share: 1 });
  });
  it('goes by K\'s own number, and never when K switched it off', () => {
    const d = log({ shots: pulled(...days(40)) }, { every: { brush_grinder: 50, backflush_detergent: null } });
    expect(state(d, 'brush_grinder')).toMatchObject({ every: 50, due: false, share: 0.8 });
    expect(state(d, 'backflush_detergent')).toMatchObject({ every: null, due: false, share: 0, used: 40 });
    expect(state(d, 'shower_screen')).toMatchObject({ every: 30, due: true });
  });
  it('counts months for the water filter, once K has set them', () => {
    const changed = { events: [event('gear_changed', 0, { field: 'water_profile' })] };
    expect(state(log(changed), 'water_filter')).toMatchObject({ every: null, due: false });
    const mine = log(changed, { every: { water_filter: 6 } });
    expect(state(mine, 'water_filter', new Date('2027-06-27T04:00:00Z'))).toMatchObject({ used: 5, due: false });
    expect(state(mine, 'water_filter', new Date('2027-06-28T04:00:00Z'))).toMatchObject({ used: 6, due: true });
  });
  it('counts a filter K has never recorded from when this version came to the phone', () => {
    expect(state(log({}, { since: at(0), every: { water_filter: 1 } }), 'water_filter', new Date('2027-02-01T04:00:00Z'))).toMatchObject({ used: 1, due: true });
    expect(state(log({}, { every: { water_filter: 1 } }), 'water_filter')).toMatchObject({ used: 0, due: false }); // an empty log
  });
});

describe('how far a job is, in words', () => {
  const words = (id: string, used: number, every: number | null) => howFar({ job: jobs.find((j) => j.id === id)!, used, every } as JobState);
  it.each<[string, number, number | null, string]>([
    ['brush_grinder', 0, 7, '0 of 7 days of use'],
    ['brush_grinder', 6, 7, '6 of 7 days of use'],
    ['brush_grinder', 7, 7, 'After 7 days of use'],
    ['brush_grinder', 1, 1, 'After 1 day of use'],
    ['water_filter', 1, 6, '1 of 6 months'],
    ['water_filter', 6, 6, 'After 6 months'],
    ['water_filter', 6, null, 'No reminder'],
  ])('%s: %d of %s', (id, used, every, text) => expect(words(id, used, every)).toBe(text));
});

describe('what Dial in offers', () => {
  const s = (id: string, share: number, due = share >= 1) => ({ job: jobs.find((j) => j.id === id)!, share, due }) as JobState;
  it('is nothing, or the one job that is overdue the most', () => {
    expect(dueNow([s('brush_grinder', 0.9), s('clean_burrs', 0.2)], null, '2026-12-28')).toBeNull();
    expect(dueNow([s('brush_grinder', 1), s('backflush_detergent', 1.4), s('clean_burrs', 0.2)], null, '2026-12-28')?.job.id).toBe('backflush_detergent');
  });
  it('is the closest one in Settings, also when nothing is due', () => {
    expect(nextUp([s('brush_grinder', 0.4), s('clean_burrs', 0.6), s('water_filter', 0)])?.job.id).toBe('clean_burrs');
    expect(nextUp([{ ...s('water_filter', 0), every: null }])).toBeNull();
    expect(nextUp([{ ...s('water_filter', 0), every: null }, { ...s('brush_grinder', 0), every: 7 }])?.job.id).toBe('brush_grinder');
  });
  it('waits until tomorrow after "Later"', () => {
    const due = [s('brush_grinder', 1)];
    expect(dueNow(due, '2026-12-28', '2026-12-28')).toBeNull();
    expect(dueNow(due, '2026-12-28', '2026-12-29')?.job.id).toBe('brush_grinder');
  });
});

describe('"Done"', () => {
  it.each(jobs.map((j) => [j.id, j] as const))('%s: starts its own count again, and tells the learning', (id, job) => {
    const { type, detail } = doneEvent(job);
    expect(detail.job).toBe(id);
    const d = log({ shots: pulled(3, 2, 1), events: [{ id: 'e', type, detail, at: at(0) }] });
    expect(state(d, id)).toMatchObject({ used: 0, lastDone: '2026-12-28' });
    const others = jobs.filter((j) => j.id !== id && !job.includes.includes(j.id));
    for (const other of others) expect(state(d, other.id).lastDone, other.id).toBeNull();
    expect(type).toBe(job.after === null ? 'upkeep' : job.after === 'maintenance' ? 'maintenance' : 'gear_changed');
  });
});

it('adds up what the gear has done', () => {
  expect(totals(log({ shots: pulled(12, 1), brews: brewed(3) }))).toEqual({ shots: 2, brews: 1, ground_g: 51, since: '2026-12-16' });
  expect(totals(log())).toEqual({ shots: 0, brews: 0, ground_g: 0, since: null });
});
