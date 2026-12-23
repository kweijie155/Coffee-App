// Which way to turn the grinder, and why. K has one grinder for espresso and
// filter, so the dial stands where the last shot or brew of any bag left it.
import { describe, expect, it } from 'vitest';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { AppEvent, Bean, Brew, Shot } from '../storage/types';
import { comparedWithLast, lastGround, turnAdvice } from './compare';
import { anchorFrom, buildLog, recipeFor } from './learning';
import type { LogData } from './log';

const NOW = new Date('2026-12-22T09:30:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
// A medium washed coffee grown at medium altitude has no offsets of its own.
const medium = (c: Partial<Bean> = {}) => bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false }, ...c });
const old = { bag_id: 'g1', bean_id: 'b1' };
const last = (c: Partial<Shot> = {}) => shot({ ...old, timestamp: hoursAgo(20), grind_setting: 1.8, storage_temp_c: 21, ...c });
const lastBrew = (c: Partial<Brew> = {}) => brew({ ...old, timestamp: hoursAgo(10), grind_setting: 9.5, storage_temp_c: 21, ...c });

describe('what the grinder is set to now', () => {
  const burrs: AppEvent = { id: 'e1', type: 'gear_changed', at: hoursAgo(5), detail: { field: 'burrs' } };
  it('is the newest shot or brew of any bag', () => {
    expect(lastGround(buildLog(logData({ shots: [last()], brews: [lastBrew()] })))?.grind_setting).toBe(9.5);
    expect(lastGround(buildLog(logData({ shots: [last({ timestamp: hoursAgo(1) })], brews: [lastBrew()] })))?.grind_setting).toBe(1.8);
  });
  it('is not known before the first one, or after the burrs were out', () => {
    expect(lastGround(buildLog(logData()))).toBeNull();
    expect(lastGround(buildLog(logData({ shots: [last()], events: [burrs] })))).toBeNull();
  });
});

describe('which way to turn it', () => {
  it.each<[number | null, number, string | null]>([
    [9.5, 1.8, 'turn it finer, from 9.50'],
    [1.8, 9.5, 'turn it coarser, from 1.80'],
    [1.8, 1.8, 'keep it as it is'],
    [null, 1.8, null],
  ])('from %s to %s: %s', (from, to, advice) => {
    expect(turnAdvice(from, to)).toBe(advice);
  });
});

describe('a new bag, against the last coffee made the same way', () => {
  const compare = (kind: 'espresso' | 'filter', { now = {}, then = {}, bagNow = {}, data = {}, anchored = true }: { now?: Partial<Bean>; then?: Partial<Bean>; bagNow?: Parameters<typeof bag>[0]; data?: Partial<Pick<LogData, 'shots' | 'brews' | 'events'>>; anchored?: boolean }) => {
    const fresh = medium({ id: 'b2', ...now });
    const newBag = bag({ id: 'g2', bean_id: 'b2', roast_date: '2026-12-12', ...bagNow });
    const base = logData({ beans: [medium(then), fresh], bags: [bag({ roast_date: '2026-12-11' }), newBag], shots: [last()], brews: [lastBrew()], ...data });
    const d: LogData = { ...base, settings: { ...base.settings, storage_temp_c: 21 } };
    if (anchored) d.anchors = [anchorFrom(d.shots[0], d, 'a1', NOW)];
    const log = buildLog(d);
    const { rec, learning } = recipeFor(log, newBag, fresh, NOW);
    return comparedWithLast(log, kind, rec, learning.learned, newBag, fresh, NOW);
  };

  it.each<[string, Parameters<typeof compare>[1], string, string]>([
    ['a lighter roast', { now: { roast_class_resolved: 'light' } }, 'Start 2 steps finer', 'this coffee is roasted lighter'],
    ['a darker roast', { now: { roast_class_resolved: 'dark' } }, 'Start 2 steps coarser', 'this coffee is roasted darker'],
    ['a natural', { now: { process_normalised: 'natural' } }, 'Start 1 step coarser', 'this coffee is natural, not washed'],
    ['a washed one after a natural', { then: { process_normalised: 'natural' } }, 'Start 1 step finer', 'this coffee is washed, not natural'],
    ['one with robusta', { now: { species: ['arabica', 'robusta'] } }, 'Start 1 step coarser', 'this coffee has robusta in it'],
    ['beans from the freezer', { bagNow: { freezer: [{ in: '2026-12-13', out: null }], status: 'frozen' } }, 'Start 2 steps coarser', 'these beans are frozen'],
    ['old beans', { bagNow: { roast_date: '2026-11-01' } }, 'Start 2 steps finer', 'these beans are older'],
  ])('explains %s', (_name, change, title, why) => {
    expect(compare('espresso', change)).toEqual({ title, why: `Than your last shot, because ${why}.` });
  });
  it('explains the altitude', () => {
    expect(compare('espresso', { now: { altitude_masl: { min: 2000, max: 2200, defaulted_from_origin: false }, roast_class_confidence: 0.3 } })).toMatchObject({ why: 'Than your last shot, because this coffee grew higher up.' });
  });
  it('names the largest reason when there are more', () => {
    const { title, why } = compare('espresso', { now: { roast_class_resolved: 'dark', process_normalised: 'natural' } })!;
    expect([title, why]).toEqual(['Start 3 steps coarser', 'Than your last shot, because this coffee is roasted darker.']);
  });
  it('says so when nothing changes', () => {
    expect(compare('espresso', {})).toEqual({ title: 'Start at the same grind', why: 'As your last shot.' });
  });
  it('says when the difference is only the default setting', () => {
    const far = { shots: [last({ grind_setting: 2.4, taste: { extraction: 1, strength: 0, flags: [], tasted_in: 'straight' } })] };
    expect(compare('espresso', { data: far, anchored: false })).toEqual({ title: 'Start 6 steps finer', why: 'Than your last shot, because your grinder isn\'t calibrated yet.' });
  });
  it('says when it starts from a coffee like it', () => {
    const light = medium({ id: 'b3', roast_class_resolved: 'light' });
    const d = logData({ beans: [medium(), light, medium({ id: 'b2', roast_class_resolved: 'light' })], bags: [bag({ roast_date: '2026-12-11' }), bag({ id: 'g3', bean_id: 'b3', roast_date: '2026-12-11' }), bag({ id: 'g2', bean_id: 'b2', roast_date: '2026-12-12' })],
      shots: [last({ id: 's0', timestamp: hoursAgo(40), bag_id: 'g3', bean_id: 'b3', grind_setting: 2.2 }), last()] });
    d.settings.storage_temp_c = 21;
    d.anchors = [anchorFrom(d.shots[1], d, 'a1', NOW)];
    const log = buildLog(d);
    const { rec, learning } = recipeFor(log, d.bags[2], d.beans.get('b2')!, NOW);
    expect(comparedWithLast(log, 'espresso', rec, learning.learned, d.bags[2], d.beans.get('b2')!, NOW)).toEqual({ title: 'Start 4 steps coarser', why: 'Than your last shot, because it starts from a coffee like this that you dialed in.' });
  });
  it('says when the last coffee had moved away from its recipe', () => {
    const sour = last({ id: 's2', timestamp: hoursAgo(2), grind_setting: 1.4, taste: { extraction: 1, strength: 0, flags: [], tasted_in: 'straight' } });
    expect(compare('espresso', { data: { shots: [last(), sour] } })).toEqual({ title: 'Start 4 steps coarser', why: 'Than your last shot, because that one was finer than its recipe.' });
  });
  it('works the same for filter', () => {
    expect(compare('filter', { now: { roast_class_resolved: 'dark' }, anchored: false })).toEqual({ title: 'Start 5 steps coarser', why: 'Than your last brew, because this coffee is roasted darker.' });
  });
  it('has nothing to compare with before the first coffee, or after the learning started again', () => {
    expect(compare('espresso', { data: { shots: [] }, anchored: false })).toBeNull();
    expect(compare('filter', { data: { brews: [] } })).toBeNull();
    const again: AppEvent = { id: 'e1', type: 're_anchor', at: hoursAgo(1) };
    expect(compare('espresso', { data: { events: [again] } })).toBeNull();
    expect(compare('filter', { data: { events: [again] } })).toBeNull();
  });
});
