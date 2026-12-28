import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { espressoFound, v60Found } from '../engine/testRecipes';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { AppEvent, Bag, Bean, Brew, Shot } from '../storage/types';
import { buildLog } from './learning';
import type { LogEntry } from './log';
import { nextBrew, nextShot } from './plan';
import { bagFor, differsNow, recipeAgain, repeating, withoutRepeat, withRepeat } from './repeat';

const now = new Date('2026-12-22T09:30:00');
const taste = (extraction: number, strength = 0) => ({ extraction, strength, flags: [], tasted_in: 'straight' as const });
const at = (day: number, hour = 1) => `2026-12-${String(day).padStart(2, '0')}T0${hour}:00:00.000Z`;

describe('what K repeats', () => {
  const [good, bad] = [shot({ id: 'good', timestamp: at(18) }), shot({ id: 'bad', timestamp: at(19), taste: taste(1) })];
  const data = { shots: [good, bad], brews: [brew()] };
  const kept = withRepeat({}, 'g1', good, data);

  it('holds for that bag and that way of brewing', () => {
    expect(repeating(kept, 'g1', data)).toEqual({ espresso: good, filter: null });
    expect(repeating(kept, 'g2', data)).toEqual({ espresso: null, filter: null });
    expect(repeating(withRepeat(kept, 'g1', data.brews[0], data), 'g1', data)).toEqual({ espresso: good, filter: data.brews[0] });
  });
  it('ends with the next shot of the bag, whatever recipe that is pulled with', () => {
    const next = shot({ id: 'next', timestamp: at(20), recipe_id: 'other' });
    expect(repeating(kept, 'g1', { ...data, shots: [next, bad, good] }).espresso).toBeNull();
    expect(repeating(kept, 'g1', { ...data, shots: [bad, good, { ...next, bag_id: 'g2' }] }).espresso).toBe(good);
    expect(repeating(kept, 'g1', { ...data, brews: [...data.brews, brew({ id: 'w2', timestamp: at(21) })] }).espresso).toBe(good);
  });
  it('is gone when its shot is', () => {
    expect(repeating(kept, 'g1', { ...data, shots: [bad] }).espresso).toBeNull();
  });
  it('can be the shot of an earlier bag, on a new one without shots', () => {
    expect(repeating(withRepeat({}, 'g2', good, data), 'g2', data).espresso).toBe(good);
  });
  it('is dropped when K goes back to the app\'s next step', () => {
    expect(repeating(withoutRepeat(kept, 'g1', 'espresso'), 'g1', data).espresso).toBeNull();
    expect(withoutRepeat(kept, 'g1', 'filter')).toEqual(kept);
  });
});

describe('the bag to repeat it with', () => {
  const [own, other] = [bag(), bag({ id: 'g2', created_at: at(20) })];
  const finished: Bag = { ...own, status: 'finished', finished_date: '2026-12-19' };
  const on = (bags: Bag[], events: AppEvent[] = []) => bagFor(shot({ timestamp: at(18) }), buildLog(logData({ bags, events })))?.id;
  it('is its own while that is open or in the freezer, else an open one of the same coffee', () => {
    expect([on([other, own]), on([other, { ...own, status: 'frozen' }]), on([finished, other])]).toEqual(['g1', 'g1', 'g2']);
  });
  it('is none when there is no open bag, or when the dial says something else since', () => {
    expect([on([finished]), on([finished, { ...other, bean_id: 'b2' }]), on([own], [{ id: 'e', type: 're_anchor', at: at(19) }])]).toEqual([undefined, undefined, undefined]);
  });
});

describe('what K does differently now', () => {
  const { settings } = logData({});
  const now = { ...settings, feed_method: 'slow' as const, espresso_rpm: 1000, filter_paper: 'hario_tabbed' };
  it('is how the beans go in, or the speed of the grinder', () => {
    expect(differsNow(shot({ feed_method: 'dump', grind_rpm: 1000 }), now)).toBe('You put the beans in all at once then, so expect to adjust.');
    expect(differsNow(shot({ feed_method: 'slow', grind_rpm: 1000 }), { ...now, feed_method: 'dump' })).toBe('You fed the beans slowly then, with the motor running, so expect to adjust.');
    expect(differsNow(shot({ feed_method: 'slow', grind_rpm: 800 }), now)).toBe('The grinder ran at 800 RPM then, so expect to adjust.');
  });
  it('is the paper of a brew, or the speed of the grinder', () => {
    expect(differsNow(brew({ filter_paper: 'cafec_t90' }), now)).toBe('You used Cafec T-90 paper then, so expect to adjust.');
    expect(differsNow(brew({ filter_paper: 'other' }), now)).toBe('You used another paper then, so expect to adjust.');
    expect(differsNow(brew({ filter_paper: 'hario_tabbed', grind_rpm: defaultRules.fil.rpm.default - 100 }), now)).toBe(`The grinder ran at ${defaultRules.fil.rpm.default - 100} RPM then, so expect to adjust.`);
  });
  it('is nothing when it is the same, or not known', () => {
    expect(differsNow(shot({ feed_method: 'slow', grind_rpm: 1000 }), now)).toBeNull();
    expect(differsNow(shot({ feed_method: 'slow', grind_rpm: undefined }), now)).toBeNull();
    expect(differsNow(shot({ feed_method: 'slow', grind_rpm: 800 }), { ...now, espresso_rpm: null })).toBeNull();
    expect(differsNow(brew({ filter_paper: 'hario_tabbed', grind_rpm: defaultRules.fil.rpm.default }), now)).toBeNull();
  });
});

const medium = bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false } });
const plan = { dose_g: 18, yield_g: 36, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard' as const };
const pulled = (c: Partial<Shot>) => shot({ plan, yield_g: 36, time_s: 27, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard', ...c });
interface With { shots?: Shot[]; brews?: Brew[]; bean?: Bean; bags?: Bag[]; bag?: Bag; basket?: number }
function again(entry: LogEntry | null, { shots = [], brews = [], bean: b = medium, bags = [bag()], bag: inBag = bags[0], basket = 18 }: With) {
  const data = logData({ shots, brews, beans: [b], bags });
  const r = recipeAgain(buildLog({ ...data, settings: { ...data.settings, basket_rated_g: basket } }), inBag, b, now, entry);
  return { ...r, next: nextShot(r.rec, r.learning, 'straight', b.roast_class_resolved, 45, null, basket), brew: nextBrew(r.rec, r.filter) };
}

describe('the next shot, repeating one from before', () => {
  const first = pulled({ id: 'first', timestamp: at(20, 1), dose_g: 18.2, yield_g: 38, time_s: 26 });
  const second = pulled({ id: 'second', timestamp: at(20, 2), grind_setting: 1.6, time_s: 34, taste: taste(1) });

  it('has the settings of that shot, not the app\'s next step', () => {
    const { next, repeats } = again(first, { shots: [first, second] });
    expect(again(null, { shots: [first, second] }).next.plan).not.toEqual(plan);
    // Dose and yield as planned: 0.2 g too much on the scale wasn't a decision.
    expect(next).toMatchObject({ plan, headline: 'Your shot of 20 Dec again', drift: null });
    expect(repeats).toBe(first);
  });
  it('says how that shot was', () => {
    const { next } = again(second, { shots: [first, second] });
    expect(next).toMatchObject({ plan: { ...plan, grind_setting: 1.6 }, headline: 'Your shot of 20 Dec again' });
    expect(next.after!.reason).toMatch(/bitter/i);
  });
  it('is the app\'s own next step when that says to repeat it', () => {
    const { next, repeats } = again(first, { shots: [first] });
    expect(repeats).toBeNull();
    expect(next).toEqual(again(null, { shots: [first] }).next);
  });
  it('moves with the age of the beans, like a recipe that is dialed in', () => {
    const [old, later] = [{ ...first, timestamp: at(5) }, { ...second, timestamp: at(6) }];
    const own = again(null, { shots: [old] }).next;
    expect(own.headline).toMatch(/^Dialed in: .+ finer$/);
    expect(again(old, { shots: [old, later] }).next).toMatchObject({ plan: own.plan, headline: own.headline!.replace('Dialed in', 'Your shot of 5 Dec'), drift: own.drift });
    // One that wasn't balanced yet stays as it was: age isn't what was wrong with it.
    expect(again(later, { shots: [old, later] }).next.plan.grind_setting).toBe(1.6);
  });
  it('comes from an earlier bag too, whose beans were older', () => {
    const finished = bag({ id: 'g0', status: 'finished', roast_date: '2026-10-01', open_date: '2026-10-10', finished_date: '2026-12-10' });
    const old = { ...first, bag_id: 'g0', timestamp: at(9) };
    const { next } = again(old, { shots: [old, { ...second, bag_id: 'g1' }], bags: [bag(), finished] });
    expect(next.plan.grind_setting).toBeGreaterThan(old.grind_setting);
    expect(next.headline).toMatch(/^Your shot of 9 Dec: .+ coarser$/);
    expect(next.drift).toMatch(/^The beans are \d+\sdays fresher now\.$/);
  });
  it('fits the basket K has now', () => {
    const { next } = again(first, { shots: [first, second], basket: 14 });
    expect(next.headline).toMatch(/^Use \d+ g of coffee$/);
  });

  it('brings back the recipe it was pulled with', () => {
    const [withIt, without] = [{ espresso: espressoFound.id }, {}].map((recipe_in_use) => ({ ...medium, recipes: [espressoFound], recipe_in_use }));
    expect(again(first, { shots: [first], bean: withIt })).toMatchObject({ bean: without, next: { plan }, repeats: first });
    const theirs = { ...first, recipe_id: espressoFound.id };
    expect(again(theirs, { shots: [theirs, second], bean: without })).toMatchObject({ bean: withIt, next: { plan }, repeats: theirs });
  });
});

describe('the next brew, repeating one from before', () => {
  const cup = (c: Partial<Brew>) => brew({ total_time_s: 200, ...c });
  const first = cup({ id: 'one', timestamp: at(18), taste: { extraction: -1, strength: 0, flags: [] } });
  const second = cup({ id: 'two', timestamp: at(19), grind_setting: 8.6, taste: { extraction: 1, strength: 0, flags: [] } });
  it('has the settings of that brew', () => {
    const { brew: next, repeats } = again(first, { brews: [first, second] });
    expect(next).toMatchObject({ plan: first.plan, headline: 'Your brew of 18 Dec again' });
    expect(repeats).toBe(first);
  });
  it('is the app\'s own next step when that says to repeat it', () => {
    const good = cup({ id: 'good', timestamp: at(20) });
    const { brew: next, repeats } = again(good, { brews: [first, good] });
    expect([next.headline, repeats]).toEqual(['Dialed in: repeat this', null]);
  });
  it('brings back the recipe it was made with', () => {
    const b = { ...medium, recipes: [v60Found], recipe_in_use: {} };
    const theirs = { ...first, recipe_id: v60Found.id };
    expect(again(theirs, { brews: [theirs, second], bean: b })).toMatchObject({ bean: { recipe_in_use: { filter: v60Found.id } }, filter: { recipe_id: v60Found.id }, brew: { plan: first.plan } });
  });
});
