// The learned layer (SPEC 6.5): one test per rule and guardrail.
import { describe, expect, it } from 'vitest';
import { defaultRules, type Rules } from '../engine';
import { bag, bean, logData, roaster, shot } from '../storage/testData';
import type { AppEvent, Bag, Bean, Shot } from '../storage/types';
import { anchorsAfter, correctRoast, printedLevel } from './actions';
import { activeAnchor, anchorCandidate, anchorFrom, anchorTooFar, buildLog, canAnchor, currentLog, isBalancedStraight, learnFor, logOf, recipeFor, shotWeights } from './learning';
import type { LogData } from './log';

const NOW = new Date('2026-12-22T09:30:00Z');
const taste = (extraction: number, tasted_in: 'straight' | 'milk' | 'iced' = 'straight') => ({ extraction, strength: 0, flags: [], tasted_in });
// A medium washed coffee grown at medium altitude has no offsets at all, so its
// predicted setting is the anchor itself: 1.8 by default.
const medium = (c: Partial<Bean> = {}) => bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false }, ...c });
const plan = { dose_g: 18, yield_g: 36, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard' as const };
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
// A balanced shot in the middle of a session.
const good = (id: string, h: number, c: Partial<Shot> = {}): Shot =>
  shot({ id, timestamp: hoursAgo(h), plan, ...plan, time_s: 27.5, session_shot_index: 2, grind_rpm: 1000, basket_id: 'basket-1', taste: taste(0), ...c });
const event = (type: AppEvent['type'], h: number, detail?: AppEvent['detail']): AppEvent => ({ id: `${type}-${h}`, type, at: hoursAgo(h), detail });
const changed = (field: string, h: number) => event('gear_changed', h, { field });
// Roasted 10 days ago and kept at 21 °C, so nothing has aged yet.
const fresh = (c: Partial<Bag> = {}) => bag({ roast_date: '2026-12-12', ...c });
const data = (c: Parameters<typeof logData>[0] = {}): LogData => {
  const d = logData({ beans: [medium()], bags: [fresh()], ...c });
  return { ...d, settings: { ...d.settings, storage_temp_c: 21, ...c?.settings } };
};
const learn = (d: LogData, of: Bag = d.bags[0]) => learnFor(buildLog(d), of, d.beans.get(of.bean_id)!, NOW);
const recipe = (d: LogData, of: Bag = d.bags[0]) => recipeFor(buildLog(d), of, d.beans.get(of.bean_id)!, NOW).rec.espresso;

describe('how much a shot counts', () => {
  const weigh = (shots: Shot[], events: AppEvent[] = []) => shotWeights(shots, events);
  it('counts a normal shot in full', () => {
    expect(weigh([good('a', 2), good('b', 1)]).get('b')).toEqual({ time: 1, taste: 1, why: null });
  });
  it.each<[string, Partial<Shot>, AppEvent[]]>([
    ['water', {}, [changed('water_profile', 1.5)]],
    ['basket', { basket_id: 'basket-2' }, []],
    ['basket', {}, [changed('basket_id', 1.5)]],
    ['burrs', {}, [changed('burrs', 1.5)]],
    ['feeding method', { feed_method: 'dump' }, []],
    ['grinder RPM', { grind_rpm: 900 }, []],
    ['puck screen', { puck_prep: ['puck_screen'] }, []],
  ])('leaves out the first shot after a change of %s, and only that one', (name, change, events) => {
    const w = weigh([good('a', 2), good('b', 1, change), good('c', 0.5, change)], events);
    expect(w.get('b')).toEqual({ time: 0, taste: 0, why: `It's the first shot after a change of ${name}, so the app doesn't learn from it.` });
    expect(w.get('c')).toMatchObject({ time: 1, taste: 1 });
  });
  it('knows every change the guardrail names', () => {
    // A name the app can't spot would switch the guardrail off without a word.
    expect(() => weigh([good('a', 2), good('b', 1)])).not.toThrow();
    const rules: Rules = { ...defaultRules, esp: { ...defaultRules.esp, guardrails: { ...defaultRules.esp.guardrails, no_learning_after_change_of: ['moon_phase'] } } };
    expect(() => shotWeights([good('a', 2), good('b', 1)], [], rules)).toThrow(/moon_phase/);
  });
  it('does not call an RPM that was never entered a change', () => {
    expect(weigh([good('a', 2, { grind_rpm: undefined }), good('b', 1)]).get('b')).toMatchObject({ taste: 1 });
  });
  it('leaves out 2 shots after maintenance', () => {
    const w = weigh([good('a', 5), good('b', 3), good('c', 2), good('d', 1)], [event('maintenance', 4)]);
    expect([...w.values()].map((x) => x.taste)).toEqual([1, 0, 0, 1]);
  });
  it('counts the first shot of a session half', () => {
    expect(weigh([good('a', 1, { session_shot_index: 1 })]).get('a')).toEqual({ time: 0.5, taste: 0.5, why: 'The first shot of a session counts half.' });
  });
  it.each(['milk', 'iced'] as const)('counts a taste through %s half, but its time in full', (tasted_in) => {
    expect(weigh([good('a', 1, { taste: taste(0, tasted_in) })]).get('a')).toMatchObject({ time: 1, taste: 0.5 });
  });
  it('halves once, not twice', () => {
    expect(weigh([good('a', 1, { session_shot_index: 1, taste: taste(0, 'milk') })]).get('a')).toMatchObject({ taste: 0.5 });
  });
  it('pauses learning when a repeat takes more than 4 s longer', () => {
    const log = buildLog(data({ shots: [good('a', 2), good('b', 1, { time_s: 32 })] }));
    expect(log.dialed).toEqual([]);
    expect(log.weights.get('b')?.why).toMatch(/very different time/);
    // A third one that agrees with one of them brings that pair back.
    const third = (time_s: number) => buildLog(data({ shots: [good('a', 2), good('b', 1, { time_s: 32 }), good('c', 0.5, { time_s })] }));
    expect(third(27).dialed.map((d) => d.shot.id)).toEqual(['a', 'c']);
    // Also when that is the second one, though the app asked for prep after it.
    expect(third(32).dialed.map((d) => d.shot.id)).toEqual(['b', 'c']);
    expect(canAnchor(third(32), good('b', 1, { time_s: 32 }))).toBe(true);
  });
  it('dials a shot in once the puck prep is fixed', () => {
    const uneven = good('a', 2, { time_s: 20, spurts: true, taste: { ...taste(0), flags: ['sour_and_bitter'] } });
    const log = buildLog(data({ shots: [uneven, good('b', 1)] }));
    expect(currentLog(log, 'g1').suggestions.map((s) => s.kind)).toEqual(['checklist', 'dialed']);
    expect(log.dialed.map((d) => d.shot.id)).toEqual(['b']);
    expect(anchorCandidate(log, 'slow')?.id).toBe('b');
    expect(log.weights.get('a')).toMatchObject({ time: 0, why: expect.stringMatching(/points at the puck/) });
  });
  it('does not let a shot that is left out cancel a good one', () => {
    const log = buildLog(data({ shots: [good('a', 2), good('b', 1, { time_s: 33 })], events: [changed('water_profile', 1.5)] }));
    expect(log.dialed.map((d) => d.shot.id)).toEqual(['a']);
    expect(currentLog(log, 'g1').suggestions[1].kind).toBe('dialed');
  });
});

describe('anchors', () => {
  it('saves exactly the fields anchor_context lists', () => {
    const d = data({ shots: [good('a', 1, { grind_setting: 1.75, puck_prep: ['puck_screen'] })] });
    const a = anchorFrom(d.shots[0], d, 'anchor', NOW);
    expect(Object.keys(a.context).sort()).toEqual([...defaultRules.esp.anchor_context.fields].sort());
    expect(a).toEqual({
      id: 'anchor', created_at: NOW.toISOString(), shot_id: 'a', shot_at: d.shots[0].timestamp, bag_id: 'g1', feed_method: 'slow', setting: 1.75,
      context: {
        roast_class: 'medium', roast_confidence: 0.9, process: 'washed', altitude_band: 'medium', decaf: false, species: ['arabica'], frozen: false,
        // 10 days in a 30 °C room, the temperature saved with the shot.
        effective_age_days: 14.4, feed_method: 'slow', rpm: 1000, basket_id: 'basket-1', dose_g: 18, preset: 2, flush_level: 'standard', flow_control: 'none', puck_screen: true,
      },
    });
  });
  it.each<[string, Partial<Shot>, boolean]>([
    ['a balanced straight shot', {}, true],
    ['the first shot of a session', { session_shot_index: 1 }, true],
    ['a sour shot', { taste: taste(-1) }, false],
    ['a milk drink', { drink_type: 'flat_white', taste: taste(0) }, false],
    ['a straight shot tasted in milk', { taste: taste(0, 'milk') }, false],
    ['a shot with channeling', { channeling_seen: true }, false],
    ['a choked shot', { taste: null, yield_g: 8, time_s: 50 }, false],
    ['a balanced shot 5 s outside the usual time', { time_s: 20 }, true],
    ['a balanced shot far too fast', { time_s: 16 }, false],
    ['a balanced shot far too slow', { time_s: 41 }, false],
  ])('offers %s: %s', (_name, change, offered) => {
    const log = buildLog(data({ shots: [good('a', 1, change)] }));
    expect(anchorCandidate(log, 'slow')?.id ?? null).toBe(offered ? 'a' : null);
    expect(canAnchor(log, log.data.shots[0])).toBe(offered);
  });
  it('says why a balanced shot far from the usual time is not offered', () => {
    const why = (change: Partial<Shot>) => {
      const log = buildLog(data({ shots: [good('a', 1, change)] }));
      return anchorTooFar(log, log.data.shots[0]);
    };
    expect(why({ time_s: 16 })).toEqual({ pace: 'faster', usual: [25, 30] });
    expect(why({ time_s: 41 })).toEqual({ pace: 'slower', usual: [25, 30] });
    expect(why({ time_s: 27 })).toBeNull();
    expect(why({ time_s: 16, taste: taste(-1) })).toBeNull(); // not balanced: nothing to explain
    expect(why({ time_s: 16, drink_type: 'latte' })).toBeNull();
  });
  it('keeps an anchor that was saved from such a shot', () => {
    const d = data({ shots: [good('a', 1, { time_s: 16 })] });
    d.anchors = [anchorFrom(d.shots[0], d, 'old', NOW)];
    const log = buildLog(d);
    expect(activeAnchor(log, 'slow')?.id).toBe('old');
    expect(isBalancedStraight(log, d.shots[0])).toBe(true);
  });
  it('does not offer the first shot after a gear change', () => {
    const log = buildLog(data({ shots: [good('a', 3, { taste: taste(-1) }), good('b', 1, { grind_rpm: 900 })] }));
    expect(anchorCandidate(log, 'slow')).toBeNull();
  });
  it('keeps one per feed method', () => {
    const d = data({ shots: [good('s', 3, { grind_setting: 1.75 }), good('x', 2.5, { feed_method: 'dump' }), good('d', 2, { feed_method: 'dump', grind_setting: 2.2 })] });
    d.anchors = [anchorFrom(d.shots[0], d, 'slow', NOW), anchorFrom(d.shots[2], d, 'dump', NOW)];
    const log = buildLog(d);
    expect(activeAnchor(log, 'slow')?.setting).toBe(1.75);
    expect(activeAnchor(log, 'dump')?.setting).toBe(2.2);
    // Another bag, so that only the anchor speaks.
    const other = [fresh(), fresh({ id: 'g2', bean_id: 'b2' })];
    const beans = [medium(), medium({ id: 'b2', process_normalised: 'natural', roaster_id: null })];
    const on = (feed_method: 'slow' | 'dump') => recipe({ ...data({ ...d, beans, bags: other }), settings: { ...d.settings, feed_method } }, other[1]);
    expect(on('slow')).toMatchObject({ uncalibrated: false, anchor_setting: 1.75, grind_setting: 1.85 }); // a natural: 1 step coarser
    expect(on('dump')).toMatchObject({ uncalibrated: false, anchor_setting: 2.2, grind_setting: 2.3 });
    expect(recipe({ ...data({ ...d, anchors: [d.anchors[0]], beans, bags: other }), settings: { ...d.settings, feed_method: 'dump' } }, other[1]).uncalibrated).toBe(true);
  });
  it('uses the newest one, and offers a newer balanced shot', () => {
    const d = data({ shots: [good('a', 30), good('b', 1, { grind_setting: 1.75 })] });
    d.anchors = [anchorFrom(d.shots[0], d, 'old', new Date(hoursAgo(29)))];
    expect(anchorCandidate(buildLog(d), 'slow')?.id).toBe('b');
    d.anchors.push(anchorFrom(d.shots[1], d, 'new', NOW));
    expect(activeAnchor(buildLog(d), 'slow')?.id).toBe('new');
    expect(anchorCandidate(buildLog(d), 'slow')).toBeNull();
  });
  it('follows its shot when that is edited, and goes when it is not balanced any more', () => {
    const d = data({ shots: [good('a', 1)] });
    d.anchors = [anchorFrom(d.shots[0], d, 'anchor', NOW)];
    const all = () => true;
    expect(anchorsAfter({ ...d, shots: [good('a', 1, { grind_setting: 1.7 })] }, all).put).toMatchObject([{ id: 'anchor', setting: 1.7 }]);
    expect(anchorsAfter({ ...d, shots: [good('a', 1, { taste: taste(1) })] }, all)).toEqual({ put: [], remove: ['anchor'] });
    expect(anchorsAfter({ ...d, shots: [] }, all)).toEqual({ put: [], remove: ['anchor'] });
    // A corrected roast level changes what the anchor is compared with.
    const darker = new Map([['b1', medium({ roast_class_resolved: 'medium_dark' })]]);
    expect(anchorsAfter({ ...d, beans: darker }, all).put[0].context.roast_class).toBe('medium_dark');
    expect(anchorsAfter({ ...d, shots: [] }, () => false)).toEqual({ put: [], remove: [] });
  });
  it('stays when its shot is still balanced but no longer teaches anything', () => {
    const d = data({ shots: [good('a', 3), good('b', 2)] });
    d.anchors = [anchorFrom(d.shots[1], d, 'anchor', NOW)];
    const kept = (shots: Shot[]) => anchorsAfter({ ...d, shots }, () => true);
    // A later repeat that ran 6 s longer, and an RPM K corrected.
    expect(kept([...d.shots, good('c', 1, { time_s: 33.5 })])).toMatchObject({ put: [{ id: 'anchor' }], remove: [] });
    expect(kept([d.shots[0], good('b', 2, { grind_rpm: 1100 })])).toMatchObject({ put: [{ context: { rpm: 1100 } }], remove: [] });
  });
});

describe('a re-anchor starts the learning again and deletes nothing', () => {
  const d = data({ shots: [good('a', 9, { grind_setting: 1.7, time_s: 33 }), good('b', 8, { grind_setting: 1.6, time_s: 39, taste: taste(1) }), good('c', 7, { grind_setting: 1.7, time_s: 33 })] });
  d.anchors = [anchorFrom(d.shots[2], d, 'anchor', new Date(hoursAgo(6)))];
  it.each<[string, AppEvent]>([
    ['K asking for it', event('re_anchor', 1)],
    ['a new basket', changed('basket_id', 1)],
    ['a puck screen', changed('puck_screen', 1)],
    ['clean or new burrs', changed('burrs', 1)],
    ['a flow-control paddle', changed('flow_control', 1)],
  ])('after %s', (_name, reset) => {
    const before = learn(d);
    expect(before.anchor?.id).toBe('anchor');
    expect(Object.keys(before.learned).sort()).toEqual(['grind_offset', 'sensitivity', 'window_shift']);

    const after = { ...d, events: [reset] };
    expect(learn(after)).toMatchObject({ anchor: null, learned: {}, shift: null, log: { shots: [] } });
    expect(recipe(after)).toMatchObject({ uncalibrated: true, grind_setting: 1.8, time_window_s: [25, 30] });
    // Everything is still there, with the same advice as before.
    const log = buildLog(after);
    expect(log.data.shots).toHaveLength(3);
    expect(log.data.anchors).toHaveLength(1);
    expect(logOf(log, d.shots[2])).toEqual(logOf(buildLog(d), d.shots[2]));
    // Taking the reset away brings it all back, because nothing was stored.
    expect(learn({ ...after, events: [] })).toEqual(before);
  });
  it.each<[string, AppEvent]>([
    ['another RPM', changed('espresso_rpm', 1)],
    ['a new basket size for the same basket', changed('basket_rated_g', 1)],
    ['water', changed('water_profile', 1)],
    ['maintenance', event('maintenance', 1)],
    ['switching the machine on', event('machine_on', 1)],
  ])('but not after %s', (_name, e) => {
    expect(learn({ ...d, events: [e] })).toEqual(learn(d));
  });
  it('counts shots from the reset onwards', () => {
    const later = { ...d, events: [changed('burrs', 5)], shots: [...d.shots, good('first', 4, { grind_setting: 2 }), good('second', 3, { grind_setting: 2.1 })] };
    expect(currentLog(buildLog(later), 'g1').shots.map((s) => s.id)).toEqual(['first', 'second']);
    // The first one after the change doesn't teach, so the offset is 2.1's alone.
    expect(learn(later).learned.grind_offset).toMatchObject({ source: 'dialed_offset', from: 'from 1 balanced shot of this bag' });
    expect(learn(later).learned.grind_offset?.steps).toBeCloseTo(3, 10);
  });
  it('keeps every prior in the config', () => {
    const { sensitivity_model, aging_model, roast_baselines } = defaultRules.esp;
    expect([sensitivity_model.b_prior_per_step, aging_model.grind_drift_days_per_step, roast_baselines.medium.ratio]).toEqual([0.13, 14, 2]);
  });
});

describe('dialed offset of a bag', () => {
  it('is the dialed setting minus the predicted one, in steps', () => {
    const d = data({ shots: [good('a', 1, { grind_setting: 1.6 })] });
    expect(learn(d).learned.grind_offset?.steps).toBeCloseTo(-2, 10);
    expect(recipe(d).grind_setting).toBe(1.6);
  });
  it('averages balanced shots by their weight', () => {
    // (0.5 x 1.7 + 1 x 1.55) / 1.5 = 1.6
    const d = data({ shots: [good('a', 3, { grind_setting: 1.7, session_shot_index: 1 }), good('b', 2, { grind_setting: 1.55 })] });
    expect(learn(d).learned.grind_offset?.steps).toBeCloseTo(-2, 10);
  });
  it('ignores shots that were not balanced', () => {
    expect(learn(data({ shots: [good('a', 1, { taste: taste(-1), grind_setting: 2.4 })] })).learned.grind_offset).toBeUndefined();
  });
  it('stays with its feed method', () => {
    const d = data({ shots: [good('a', 1, { grind_setting: 1.6, feed_method: 'dump' })] });
    expect(learn(d).learned.grind_offset).toBeUndefined();
    expect(learn(d).log.shots).toEqual([]);
  });
  it('allows for how much the bag has aged since', () => {
    // Pulled at 21 effective days; today is 35, so 1 step finer than then. The
    // offset itself stays the same.
    const old = fresh({ roast_date: '2026-11-17' });
    const d = data({ bags: [old], shots: [good('a', 14 * 24, { grind_setting: 1.6, storage_temp_c: 21 })] });
    expect(learn(d)).toMatchObject({ shift: { aging_steps: -1, state_steps: 0, dose_g: 0, days: 14 } });
    expect(learn(d).learned.grind_offset?.steps).toBeCloseTo(-2, 10);
    expect(recipe(d).grind_setting).toBe(1.5);
  });
  it('shows up in the trace as learned', () => {
    const { rec } = recipeFor(buildLog(data({ shots: [good('a', 1, { grind_setting: 1.6 })] })), fresh(), medium(), NOW);
    expect(rec.rule_trace.find((t) => t.rule_id === 'dialed_offset')).toMatchObject({ tag: 'learned', tag_detail: 'learned: from 1 balanced shot of this bag' });
  });
});

describe('aging learned from the bag', () => {
  it('replaces the model after 3 balanced shots over 7 days', () => {
    const bagged = fresh({ roast_date: '2026-12-02' });
    // 1 step finer every 4 days, long before the model starts at day 21.
    const shots = [good('a', 9 * 24, { grind_setting: 1.9 }), good('b', 5 * 24, { grind_setting: 1.8 }), good('c', 1 * 24, { grind_setting: 1.7 })];
    const { learned, shift } = learn(data({ bags: [bagged], shots }));
    expect(learned.aging?.steps_per_day).toBeCloseTo(-0.25, 5);
    expect(learned.aging?.from).toBe('from 3 balanced shots of this bag');
    expect(shift?.aging_steps).toBeCloseTo(-0.25, 5);
    expect(learn(data({ bags: [bagged], shots: shots.slice(1) })).learned.aging).toBeUndefined();
  });
});

describe('a new bag starts from the closest one dialed in', () => {
  const past = (id: string, h: number, grind_setting: number, beanChange: Partial<Bean>, shotChange: Partial<Shot> = {}) => ({
    bean: medium({ id: `bean-${id}`, coffee_name: id, ...beanChange }),
    bag: fresh({ id, bean_id: `bean-${id}` }),
    shot: good(id, h, { bag_id: id, bean_id: `bean-${id}`, grind_setting, ...shotChange }),
  });
  const start = (entries: ReturnType<typeof past>[], mine: Partial<Bean> = {}, bagChange: Partial<Bag> = {}) => {
    const newBag = fresh({ id: 'new', bean_id: 'mine', ...bagChange });
    const d = data({ beans: [medium({ id: 'mine', ...mine }), ...entries.map((e) => e.bean)], bags: [newBag, ...entries.map((e) => e.bag)], shots: entries.map((e) => e.shot) });
    return learn(d, newBag);
  };
  it('uses its offset and names it', () => {
    const r = start([past('Santos', 5, 1.6, {})]);
    expect(r.similarBag?.id).toBe('Santos');
    expect(r.learned.grind_offset).toMatchObject({ source: 'similar_coffee', from: 'from 1 balanced shot of Santos, Test Roaster, roasted 12 Dec' });
    expect(r.learned.grind_offset?.steps).toBeCloseTo(-2, 10);
  });
  it.each<[string, Partial<Bean>, Partial<Shot>]>([
    ['roast level', { roast_class_resolved: 'medium_dark' }, {}],
    ['process', { process_normalised: 'natural' }, {}],
    ['decaf', { decaf: true }, {}],
    ['species', { species: ['arabica', 'robusta'] }, {}],
    ['frozen beans', {}, { frozen: true }],
    ['feed method', {}, { feed_method: 'dump' }],
  ])('only when the %s matches', (_name, beanChange, shotChange) => {
    expect(start([past('other', 5, 1.6, beanChange, shotChange)]).similarBag).toBeNull();
  });
  it('prefers the same coffee, then roaster, then altitude, then the latest', () => {
    const other = { roaster_id: null };
    const high = { altitude_masl: { min: 1900, max: 2000, defaulted_from_origin: false } };
    const latest = past('latest', 5, 1.6, { ...other, ...high });
    const older = past('older', 6, 1.6, { ...other, ...high });
    const altitude = past('altitude', 7, 1.6, other);
    const sameRoaster = past('roaster', 8, 1.6, high);
    const again = past('again', 9, 1.6, {});
    again.bag.bean_id = again.shot.bean_id = 'mine'; // the same coffee, bought before
    const pick = (list: ReturnType<typeof past>[]) => start(list).similarBag?.id;
    expect(pick([older, latest])).toBe('latest');
    expect(pick([older, latest, altitude])).toBe('altitude');
    expect(pick([older, latest, altitude, sameRoaster])).toBe('roaster');
    expect(pick([older, latest, altitude, sameRoaster, again])).toBe('again');
  });
  it('stops as soon as the bag has a balanced shot of its own', () => {
    const p = past('Santos', 5, 1.6, {});
    const d = data({ beans: [medium(), p.bean], bags: [fresh(), p.bag], shots: [p.shot, good('own', 1, { grind_setting: 1.9 })] });
    expect(learn(d, d.bags[0])).toMatchObject({ similarBag: null, learned: { grind_offset: { source: 'dialed_offset' } } });
  });
  it('stops the app on a rule name it does not know', () => {
    const esp = { ...defaultRules.esp, learning: { ...defaultRules.esp.learning, similar_coffee: { ...defaultRules.esp.learning.similar_coffee, must_match: ['star_sign'] } } };
    const p = past('Santos', 5, 1.6, {});
    const d = data({ beans: [medium(), p.bean], bags: [fresh(), p.bag], shots: [p.shot] });
    expect(() => learnFor(buildLog(d), d.bags[0], medium(), NOW, { ...defaultRules, esp })).toThrow(/star_sign/);
  });
});

describe('preferred ratio for a roast level', () => {
  const others = (yields: number[], c: Partial<Shot> = {}, b: Partial<Bean> = {}) => {
    const beans = [medium({ id: 'mine' }), medium({ id: 'other', process_normalised: 'natural', ...b })];
    const bags = [fresh({ id: 'new', bean_id: 'mine' }), fresh({ id: 'old', bean_id: 'other' })];
    const shots = yields.map((yield_g, i) => good(`s${i}`, 40 - i, { bag_id: 'old', bean_id: 'other', yield_g, time_s: 30, ...c }));
    return learn(data({ beans, bags, shots }), bags[0]).learned.ratio;
  };
  it('is the average of at least 3 balanced straight shots of other bags', () => {
    expect(others([38, 38])).toBeUndefined();
    expect(others([38, 38, 38])).toEqual({ value: expect.closeTo(38 / 18, 10), from: 'from 3 balanced shots of other medium roasts' });
  });
  it('uses the last 10', () => {
    expect(others([33, 33, ...Array<number>(10).fill(38)])?.value).toBeCloseTo(38 / 18, 10);
  });
  it('leaves out milk drinks and other roast levels', () => {
    expect(others([32, 32, 32], { drink_type: 'flat_white' })).toBeUndefined();
    expect(others([45, 45, 45], {}, { roast_class_resolved: 'light' })).toBeUndefined();
  });
  it('takes out what the process or decaf had added to the ratio', () => {
    // The decaf rule makes its shots shorter. That must not turn into a taste
    // for short shots of regular coffee.
    const added = defaultRules.esp.modifiers.find((m) => m.when.decaf)!.ratio!;
    expect(added).toBe(-0.1);
    expect(others([36, 36, 36], {}, { decaf: true })?.value).toBeCloseTo(2 - added, 10);
  });
  it('stays inside the ratio range of that roast level', () => {
    const [low, high] = defaultRules.esp.roast_baselines.medium.ratio_range;
    expect([low, high]).toEqual([2, 2.2]);
    expect(others([80, 80, 80])?.value).toBe(high);
    expect(others([19, 19, 19])?.value).toBe(low);
    for (const b of Object.values(defaultRules.esp.roast_baselines)) expect(b.ratio_range.every(Number.isFinite)).toBe(true);
  });
  it('is not used on a bag because of its own shots', () => {
    expect(learn(data({ shots: [1, 2, 3].map((n) => good(`s${n}`, n, { yield_g: 45, time_s: 30 })) })).learned.ratio).toBeUndefined();
  });
});

describe('sensitivity and time window of a bag', () => {
  it('fits only shots of the same bag, feed method and RPM', () => {
    const a = good('a', 3, { time_s: 27, first_drip_s: 7 });
    const finer = { grind_setting: 1.6, time_s: 47, taste: taste(1) };
    expect(learn(data({ shots: [a, good('b', 2, finer)] })).learned.sensitivity?.from).toBe('from 1 pair of shots of this bag');
    expect(learn(data({ shots: [a, good('b', 2, { ...finer, grind_rpm: 900 })] })).learned.sensitivity).toBeUndefined();
    expect(learn(data({ shots: [a, good('b', 2, { ...finer, feed_method: 'dump' })] })).learned.sensitivity).toBeUndefined();
    const bags = [fresh(), fresh({ id: 'g2' })];
    expect(learn(data({ bags, shots: [a, good('b', 2, { ...finer, bag_id: 'g2' })] }), bags[0]).learned.sensitivity).toBeUndefined();
  });
  it('moves the window to the balanced shot', () => {
    const d = data({ shots: [good('a', 1, { time_s: 31 })] });
    expect(learn(d).learned.window_shift).toEqual({ seconds: 3.5, from: 'from 1 balanced shot of this bag' });
    expect(recipe(d).time_window_s).toEqual([28.5, 33.5]);
  });
});

describe('a roast level that turned out different', () => {
  it('is remembered under the printed level', () => {
    expect(correctRoast(undefined, 'light', 'medium_light')).toEqual({ light: 'medium_light' });
    expect(correctRoast({ light: 'medium_light' }, 'light', 'medium')).toEqual({ light: 'medium' });
    expect(correctRoast({ light: 'medium_light' }, 'light', 'light')).toEqual({});
    // A coffee printed medium-light says nothing about this roaster's light.
    expect(correctRoast({ light: 'medium_light' }, 'medium_light', 'medium')).toEqual({ light: 'medium_light', medium_light: 'medium' });
    expect(correctRoast({ light: 'medium_light' }, 'dark', 'medium_dark')).toEqual({ light: 'medium_light', dark: 'medium_dark' });
  });
  it('keeps the printed level with the coffee', () => {
    const before = (c: Partial<Bean>, guessed = false) => ({ bean: medium(c), guessed });
    const now = { level: 'medium' as const, guessed: false, dialedIn: false, offered: null };
    expect(printedLevel(null, now)).toBe('medium');
    expect(printedLevel(null, { ...now, offered: 'light' })).toBe('light'); // K took the level the app offered
    expect(printedLevel(null, { ...now, guessed: true })).toBeNull();
    // Before the bag is dialed in, another level fixes a typing mistake.
    expect(printedLevel(before({ roast_class_resolved: 'light' }), now)).toBe('medium');
    expect(printedLevel(before({ roast_class_resolved: 'light' }), { ...now, dialedIn: true })).toBe('light');
    expect(printedLevel(before({ roast_class_resolved: 'medium_light', roast_class_printed: 'light' }), now)).toBe('light');
    expect(printedLevel(before({ roast_class_resolved: 'light' }, true), { ...now, dialedIn: true })).toBe('medium');
  });
  it('has a roaster to belong to', () => expect(roaster.roast_corrections).toBeUndefined());
});
