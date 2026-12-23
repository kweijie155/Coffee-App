// What the brew log teaches (SPEC 6.5): the filter anchor, and which brews a bag's
// next one follows.
import { describe, expect, it } from 'vitest';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { AppEvent, Bag, Bean, Brew } from '../storage/types';
import { anchorsAfter } from './actions';
import { activeFilterAnchor, brewLogOf, currentBrewLog, filterAnchorCandidate, filterAnchorFrom, normalised } from './filterLearning';
import { buildLog, recipeFor } from './learning';
import type { LogData } from './log';
import { dialedBrew, nextBrew } from './plan';

const NOW = new Date('2026-12-22T09:30:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
// A medium washed coffee grown at medium altitude has no offsets of its own, so
// only the Switch's 5 steps coarser count: 9.5 from the default anchor 9.0.
const medium = (c: Partial<Bean> = {}) => bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false }, ...c });
const light = medium({ id: 'b2', roast_class_resolved: 'light' });
const plan = { dose_g: 15, water_g: 250, water_temp_c: 93, grind_setting: 9.5 };
const brewed = (id: string, h: number, extraction: number, c: Partial<Brew> = {}): Brew =>
  brew({ id, timestamp: hoursAgo(h), plan, ...plan, taste: { extraction, strength: 0, flags: [] }, ...c });
const event = (type: AppEvent['type'], h: number, field?: string): AppEvent => ({ id: `${type}-${h}`, type, at: hoursAgo(h), ...(field ? { detail: { field } } : {}) });
const data = (c: Parameters<typeof logData>[0] = {}): LogData => logData({ beans: [medium(), light], bags: [bag(), bag({ id: 'g2', bean_id: 'b2' })], ...c });
const today = (d: LogData, of: Bag = d.bags[0]) => {
  const { rec, filter } = recipeFor(buildLog(d), of, d.beans.get(of.bean_id)!, NOW);
  return { rec: rec.filter, next: nextBrew(rec, filter) };
};
const withAnchor = (d: LogData, from: Brew, id = 'a1', at = NOW): LogData => ({ ...d, filterAnchors: [...d.filterAnchors, filterAnchorFrom(from, d, id, at)] });

describe('the next brew of a bag', () => {
  it('starts from the recipe, and says it is uncalibrated', () => {
    const { rec, next } = today(data());
    expect(rec.uncalibrated).toBe(true);
    expect(next).toMatchObject({ plan: { dose_g: 15, water_g: 250, grind_setting: 9.5 }, after: null, headline: null });
  });
  it('then follows what the last brew asked for', () => {
    const { next } = today(data({ brews: [brewed('w1', 2, -1)] }));
    expect(next.plan).toEqual({ ...plan, grind_setting: 9 });
    expect(next.headline).toBe('Grind 5 steps finer');
  });
  it('says to repeat a balanced brew', () => {
    const { next } = today(data({ brews: [brewed('w1', 2, 0, { grind_setting: 9.2 })] }));
    expect(next.headline).toBe('Dialed in: repeat this');
    expect(next.plan.grind_setting).toBe(9.2);
  });
  it('goes by the order they were brewed, not saved', () => {
    const { next } = today(data({ brews: [brewed('new', 1, 0), brewed('old', 5, -1)] }));
    expect(next.headline).toBe('Dialed in: repeat this');
  });
  it('leaves other bags alone', () => {
    const d = data({ brews: [brewed('w1', 2, -1)] });
    expect(today(d, d.bags[1]).next.after).toBeNull();
  });
  it.each<[string, Partial<LogData>, boolean]>([
    ['another paper', { settings: { ...logData().settings, filter_paper: 'cafec_t90' } }, false],
    ['burrs taken out', { events: [event('gear_changed', 1, 'burrs')] }, false],
    ['K starting again', { events: [event('re_anchor', 1)] }, false],
    ['a new basket', { events: [event('gear_changed', 1, 'basket_id')] }, true],
    ['burrs taken out before the brew', { events: [event('gear_changed', 3, 'burrs')] }, true],
  ])('after %s, still follows the last brew: %s', (_name, change, follows) => {
    const { next } = today({ ...data({ brews: [brewed('w1', 2, -1)] }), ...change });
    expect(next.after !== null).toBe(follows);
  });
  it('keeps the suggestion each older brew had', () => {
    const d = data({ brews: [brewed('w1', 5, -1), brewed('w2', 1, 0)], events: [event('re_anchor', 3)] });
    const log = buildLog(d);
    expect(brewLogOf(log.filter, d.brews[0]).suggestions.map((s) => s.title)).toEqual(['Grind 5 steps finer']);
    expect(currentBrewLog(log.filter, 'g1').brews.map((b) => b.id)).toEqual(['w2']);
  });
});

describe('the filter anchor', () => {
  it('saves the setting and what it was dialed on', () => {
    const d = data({ brews: [brewed('w1', 2, 0, { grind_setting: 9.2 })] });
    expect(filterAnchorFrom(d.brews[0], d, 'a1', NOW)).toEqual({
      id: 'a1', kind: 'filter', created_at: NOW.toISOString(), brew_id: 'w1', brew_at: hoursAgo(2), bag_id: 'g1', brewer: 'hario_switch', filter_paper: 'hario_tabbed', setting: 9.2,
      context: { roast_class: 'medium', roast_confidence: 0.9, process: 'washed', altitude_band: 'medium', recipe_id: 'hoffmann_switch', rpm: 1100, dose_g: 15, water_g: 250, water_temp_c: 93 },
    });
  });
  it('gives each coffee its own setting from it', () => {
    const d = data({ brews: [brewed('w1', 2, 0, { grind_setting: 9.2 })] });
    const anchored = withAnchor(d, d.brews[0]);
    expect(normalised(anchored.filterAnchors[0])).toBe(8.7); // without the Switch's 5 steps
    const another = bag({ id: 'g3' });
    expect(today({ ...anchored, bags: [...d.bags, another] }, another).rec).toMatchObject({ uncalibrated: false, anchor_setting: 8.7, grind_setting: 9.2 });
    const before = today(d, d.bags[1]).rec.grind_setting;
    expect(today(anchored, d.bags[1]).rec.grind_setting).toBeCloseTo(before - 0.3); // as much finer as the anchor
  });
  it.each<[string, Partial<Brew>, boolean]>([
    ['a balanced brew', {}, true],
    ['a balanced brew K did not time', { total_time_s: null }, true],
    ['a sour one', { taste: { extraction: -1, strength: 0, flags: [] } }, false],
    ['one that was too weak', { taste: { extraction: 0, strength: -1, flags: [] } }, false],
    ['one on another paper', { filter_paper: 'cafec_t90' }, false],
  ])('offers %s: %s', (_name, change, offered) => {
    const log = buildLog(data({ brews: [brewed('w1', 2, 0, change)] }));
    expect(filterAnchorCandidate(log.filter)?.id ?? null).toBe(offered ? 'w1' : null);
  });
  it('offers only a brew newer than the anchor in use', () => {
    const d = data({ brews: [brewed('w1', 5, 0), brewed('w2', 2, 0, { bag_id: 'g2', bean_id: 'b2' })] });
    expect(filterAnchorCandidate(buildLog(withAnchor(d, d.brews[1])).filter)).toBeNull();
    expect(filterAnchorCandidate(buildLog(withAnchor(d, d.brews[0])).filter)?.id).toBe('w2');
  });
  it('is kept for each paper, and comes back with it', () => {
    const d = data({ brews: [brewed('w1', 5, 0), brewed('w2', 2, 0, { filter_paper: 'cafec_t90', grind_setting: 9.8 })] });
    const both = withAnchor(withAnchor(d, d.brews[0], 'tabbed'), d.brews[1], 't90');
    const paper = (filter_paper: string) => buildLog({ ...both, settings: { ...both.settings, filter_paper } }).filter;
    expect(activeFilterAnchor(paper('hario_tabbed'))?.id).toBe('tabbed');
    expect(activeFilterAnchor(paper('cafec_t90'))?.id).toBe('t90');
    expect(activeFilterAnchor(paper('sibarist_fast'))).toBeNull();
  });
  it('uses the one K saved last', () => {
    const d = data({ brews: [brewed('w1', 5, 0), brewed('w2', 2, 0)] });
    const twice = withAnchor(withAnchor(d, d.brews[1], 'first', new Date(hoursAgo(1))), d.brews[0], 'second');
    expect(activeFilterAnchor(buildLog(twice).filter)?.id).toBe('second');
  });
  it.each<[string, AppEvent, boolean]>([
    ['burrs taken out', event('gear_changed', 1, 'burrs'), false],
    ['K starting again', event('re_anchor', 1), false],
    ['a new basket', event('gear_changed', 1, 'basket_id'), true],
  ])('after %s, is still used: %s', (_name, change, used) => {
    const d = data({ brews: [brewed('w1', 2, 0)], events: [change] });
    expect(activeFilterAnchor(buildLog(withAnchor(d, d.brews[0])).filter) !== null).toBe(used);
  });
  it('follows its brew when that changes, and goes when it is no longer balanced', () => {
    const d = withAnchor(data({ brews: [brewed('w1', 2, 0)], shots: [shot()] }), brewed('w1', 2, 0));
    const after = (brews: Brew[]) => anchorsAfter({ ...d, brews }, (a) => a.kind === 'filter' && a.brew_id === 'w1');
    expect(after([brewed('w1', 2, 0, { grind_setting: 9.3 })])).toMatchObject({ put: [{ id: 'a1', kind: 'filter', setting: 9.3 }], remove: [] });
    expect(after([brewed('w1', 2, 1)])).toEqual({ put: [], remove: ['a1'] });
    expect(after([])).toEqual({ put: [], remove: ['a1'] });
  });
});

describe('another bag of a coffee K dialed in before', () => {
  const used = { dose_g: 16, water_g: 250, water_temp_c: 96, grind_setting: 9, steep_s: 165 };
  const good = brewed('w1', 312, 0, { ...used, plan: used });
  const again = bag({ id: 'g3' });
  const bags = [bag(), bag({ id: 'g2', bean_id: 'b2' }), again];
  const start = (d: Partial<LogData>) => today({ ...data({ bags }), ...d }, again);
  it('starts from that recipe, and says so', () => {
    const { rec, next } = start({ brews: [good] });
    expect(next).toMatchObject({ plan: used, after: null, headline: 'Start with your last recipe' });
    expect(next.why).toBe('Your brew of this coffee on 9 Dec tasted balanced.');
    expect(rec.uncalibrated).toBe(true); // there is no anchor yet
  });
  it('keeps that start for the rules once the bag has its own brews', () => {
    const own = brewed('w2', 2, 1, { bag_id: 'g3', ...used, plan: used });
    const { rec, next } = start({ brews: [good, own] });
    expect(rec).toMatchObject({ grind_setting: 9, water_temp_c: 96 });
    expect(next.plan).toEqual({ ...used, grind_setting: 9.5 });
  });
  it('uses the last balanced brew, not one that came after it', () => {
    const later = brewed('w2', 200, 0, { ...used, grind_setting: 9.2, plan: used });
    const off = brewed('w3', 100, 1, { ...used, plan: used });
    expect(start({ brews: [good, later, off] }).next.plan.grind_setting).toBe(9.2);
  });
  it.each<[string, Partial<LogData>]>([
    ['another coffee', { brews: [{ ...good, bag_id: 'g2', bean_id: 'b2' }] }],
    ['a brew that was never balanced', { brews: [brewed('w1', 300, 1, { ...used, plan: used })] }],
    ['a brew on another paper', { brews: [{ ...good, filter_paper: 'cafec_t90' }] }],
    ['a brew from before the burrs were out', { brews: [good], events: [event('gear_changed', 200, 'burrs')] }],
  ])('does not start from %s', (_name, change) => {
    expect(start(change).next).toMatchObject({ plan: { dose_g: 15, water_temp_c: 94, grind_setting: 9.5 }, headline: null });
  });
});

describe('a paper without an anchor', () => {
  it('starts from the newest anchor of another paper, and stays uncalibrated', () => {
    const d = data({ brews: [brewed('w1', 9, 0, { grind_setting: 9.2 }), brewed('w2', 5, 0, { filter_paper: 'cafec_t90', grind_setting: 9 })] });
    const both = withAnchor(withAnchor(d, d.brews[0], 'tabbed'), d.brews[1], 't90');
    const other = { ...both, settings: { ...both.settings, filter_paper: 'sibarist_fast' } };
    expect(today(other, d.bags[0]).rec).toMatchObject({ grind_setting: 9, uncalibrated: true });
    expect(recipeFor(buildLog(other), d.bags[0], medium(), NOW).filter.otherPaper?.id).toBe('t90');
    expect(recipeFor(buildLog(both), d.bags[0], medium(), NOW).filter.otherPaper).toBeNull();
  });
  it('starts from the default after burr work', () => {
    const d = data({ brews: [brewed('w1', 9, 0, { grind_setting: 9.2 })], events: [event('gear_changed', 1, 'burrs')] });
    const other = { ...withAnchor(d, d.brews[0]), settings: { ...d.settings, filter_paper: 'cafec_t90' } };
    expect(today(other).rec.grind_setting).toBe(9.5);
  });
});

it('finds the last balanced brew of a bag', () => {
  const log = (brews: Brew[]) => currentBrewLog(buildLog(data({ brews })).filter, 'g1');
  expect(dialedBrew(log([brewed('w1', 5, 0), brewed('w2', 2, 0), brewed('w3', 1, 1)]))?.id).toBe('w2');
  expect(dialedBrew(log([brewed('w1', 5, -1)]))).toBeNull();
});
