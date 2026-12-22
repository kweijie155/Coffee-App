// One test per filter feedback rule, including no match, then the step
// sequences, the halfway rule and the limits (SPEC 6.4).
import { describe, expect, it } from 'vitest';
import { brewMoves, drawdownFromTime, replayBrews, totalTimeRange, type BrewBag, type BrewSuggestion, type FeedbackBrew } from './brewFeedback';
import { defaultRules, type Rules } from './rules';

// A medium washed coffee before calibration: 15 g, 250 g at 94 °C, grind 9.5.
const plan = { dose_g: 15, water_g: 250, water_temp_c: 94, grind_setting: 9.5 };
const bag: BrewBag = { process: 'washed', recipe_id: 'hoffmann_switch' };
const natural: BrewBag = { ...bag, process: 'natural' };
type Changes = Partial<Omit<FeedbackBrew, 'taste'>> & { e?: number; s?: number; flags?: string[] };

function brew({ e = 0, s = 0, flags = [], ...rest }: Changes = {}): FeedbackBrew {
  return { ...plan, plan, drawdown: 'normal', total_time_s: null, taste: { extraction: e, strength: s, flags: flags as [] }, ...rest };
}
const after = (brews: FeedbackBrew[], b: BrewBag = bag, rules?: Rules) => replayBrews(brews, b, rules).at(-1)!;
// The next brew, made exactly as suggested.
const follow = (sug: BrewSuggestion, changes: Changes) => brew({ ...sug.next, plan: sug.next, ...changes });
// Every suggestion when K follows each one and the cup keeps tasting the same.
function chain(changes: Changes, length: number, b: BrewBag = bag): BrewSuggestion[] {
  const brews = [brew(changes)];
  while (brews.length < length) brews.push(follow(after(brews, b), changes));
  return replayBrews(brews, b);
}
const titles = (s: BrewSuggestion[]) => s.map((x) => x.title);

describe('each rule', () => {
  it('uneven: gentler pours first, then coarser, then hotter', () => {
    const [first, ...rest] = chain({ flags: ['sour_and_bitter'], e: -1 }, 3);
    expect(first).toMatchObject({ rule_id: 'uneven', kind: 'technique', variable: null, next: plan, title: 'Pour more gently, same recipe' });
    expect(first.technique).toEqual(defaultRules.fil.techniques.gentle_pour.steps);
    expect(first.reason).toBe('Drained at a normal speed and tasted sour and bitter at once.');
    expect(titles(rest)).toEqual(['Grind 5 steps coarser', 'Use hotter water: 96 °C']);
  });
  it('past_peak: drying after a finer grind goes back', () => {
    const s = after([brew(), brew({ grind_setting: 9, flags: ['drying'] })]);
    expect(s).toMatchObject({ rule_id: 'past_peak', title: 'Grind 5 steps coarser', variable: 'grind' });
    expect(s.next).toEqual(plan);
  });
  it('drying: coarser, then cooler', () => {
    const s = chain({ flags: ['drying'] }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'drying', reason: 'Drained at a normal speed and tasted balanced but drying.' });
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Use cooler water: 92 °C']);
  });
  it.each(['fast', 'normal', 'slow', 'stalled'] as const)('dialed: a balanced brew that drained %s is the bag\'s recipe', (drawdown) => {
    const used = { dose_g: 15.2, water_g: 252, grind_setting: 9.4 };
    const s = after([brew({ drawdown, ...used })], natural);
    expect(s).toMatchObject({ rule_id: 'dialed', kind: 'dialed', balanced: true, variable: null, title: 'Dialed in' });
    expect(s.next).toEqual({ ...plan, ...used });
  });
  it('natural_stall: coarser, then cooler, then water first', () => {
    const s = chain({ drawdown: 'stalled', e: 1 }, 3, natural);
    expect(s[0].rule_id).toBe('natural_stall');
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Use cooler water: 92 °C', 'Pour the water first, then the coffee']);
  });
  it('stalled: coarser, then water first', () => {
    const s = chain({ drawdown: 'stalled', e: -1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'stalled', reason: 'Stalled and tasted sour.' });
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Pour the water first, then the coffee']);
  });
  it('sour_intense: less coffee before a finer grind', () => {
    const s = chain({ e: -1, s: 1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'sour_intense', variable: 'dose', reason: 'Drained at a normal speed and tasted sour and intense.' });
    expect(s[0].next).toEqual({ ...plan, dose_g: 14 });
    expect(titles(s)).toEqual(['Use less coffee: 14 g', 'Grind 5 steps finer']);
  });
  it('fast_sour: 5 steps finer, or 10 when the total time was far too short', () => {
    const fast = (total_time_s: number | null) => after([brew({ drawdown: 'fast', e: -2, total_time_s })]);
    expect(fast(null)).toMatchObject({ rule_id: 'fast_sour', title: 'Grind 5 steps finer', reason: 'Drained fast and tasted sour.' });
    expect(fast(150).title).toBe('Grind 5 steps finer'); // 45 s short of 3:15
    expect(fast(149).title).toBe('Grind 10 steps finer');
    expect(fast(149).next.grind_setting).toBe(8.5);
  });
  it('fast_sour: finer again while it stays fast, then hotter', () => {
    expect(titles(chain({ drawdown: 'fast', e: -1 }, 4))).toEqual(['Grind 5 steps finer', 'Grind 5 steps finer', 'Use hotter water: 96 °C', 'Grind 5 steps finer']);
  });
  it('slow_bitter: 5 steps coarser, or 10 when it took far too long', () => {
    const slow = (total_time_s: number | null) => after([brew({ drawdown: 'slow', e: 1, total_time_s })]);
    expect(slow(null)).toMatchObject({ rule_id: 'slow_bitter', title: 'Grind 5 steps coarser', reason: 'Drained slowly and tasted bitter.' });
    expect(slow(300).title).toBe('Grind 5 steps coarser'); // 45 s past 4:15
    expect(slow(301).next.grind_setting).toBe(10.5);
  });
  it.each(['normal', 'fast'] as const)('bitter: %s, coarser and then cooler', (drawdown) => {
    const s = chain({ drawdown, e: 1 }, 2);
    expect(s[0].rule_id).toBe('bitter');
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Use cooler water: 92 °C']);
  });
  it('hollow: sour at a normal speed, finer and then hotter', () => {
    const s = chain({ e: -1 }, 3);
    expect(s[0].rule_id).toBe('hollow');
    expect(titles(s)).toEqual(['Grind 5 steps finer', 'Use hotter water: 96 °C', 'Grind 5 steps finer']);
  });
  it('heavy_slow: coarser, then less coffee', () => {
    const s = chain({ drawdown: 'slow', s: 1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'heavy_slow', reason: 'Drained slowly and tasted balanced but intense.' });
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Use less coffee: 14 g']);
  });
  it('weak_clean: more coffee, same grind', () => {
    const s = after([brew({ s: -1 })]);
    expect(s).toMatchObject({ rule_id: 'weak_clean', title: 'Use more coffee: 16 g', reason: 'Drained at a normal speed and tasted balanced but weak.' });
    expect(s.next).toEqual({ ...plan, dose_g: 16 });
  });
  it('strong_clean: less coffee, and hot water for this cup', () => {
    const s = after([brew({ s: 2 })]);
    expect(s).toMatchObject({ rule_id: 'strong_clean', title: 'Use less coffee: 14 g' });
    expect(s.note).toMatch(/hot water/);
  });
  it('no match: says so and keeps the recipe', () => {
    const s = after([brew({ drawdown: 'slow', e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'no_match', kind: 'none', variable: null, balanced: false, title: 'Keep this recipe and log another brew', reason: 'Drained slowly and tasted sour.' });
    expect(s.explain).toMatch(/^No rule covers this combination yet/);
    expect(s.next).toEqual(plan);
  });
});

describe('across every combination', () => {
  const combos = (['fast', 'normal', 'slow', 'stalled'] as const).flatMap((drawdown) =>
    [-2, -1, 0, 1, 2].flatMap((e) => [-2, -1, 0, 1, 2].flatMap((s) => [[], ['drying'], ['sour_and_bitter'], ['vegetal', 'harsh', 'salty', 'stale']].map((flags) => ({ drawdown, e, s, flags })))));
  it('changes one thing at most, and says what happened and why', () => {
    for (const c of combos) for (const b of [bag, natural]) {
      for (const s of chain(c, 6, b)) {
        const changed = (Object.keys(plan) as (keyof typeof plan)[]).filter((k) => s.next[k] !== s.hold[k]);
        const label = JSON.stringify(c);
        expect(changed.length, label).toBe(s.kind === 'change' ? 1 : 0);
        expect([s.title, s.reason, s.explain, s.tag].every(Boolean), label).toBe(true);
        expect(`${s.title}${s.reason}${s.explain}${s.note}${s.technique}`, label).not.toMatch(/[\u2013\u2014]|undefined|NaN/);
      }
    }
  });
  it('only a slow, sour brew that isn\'t intense has no rule', () => {
    const none = combos.filter((c) => after([brew(c)]).rule_id === 'no_match');
    expect(none.every((c) => c.drawdown === 'slow' && c.e < 0 && c.s < 1)).toBe(true);
    expect(none.length).toBeGreaterThan(0);
  });
});

describe('following along', () => {
  it('repeats a suggestion K has not tried', () => {
    const s = replayBrews([brew({ e: -1 }), brew({ e: -1 })], bag);
    expect(titles(s)).toEqual(['Grind 5 steps finer', 'Grind 5 steps finer']);
  });
  it('takes out a coffee change K skipped, so two things never change at once', () => {
    const first = brew({ s: 1 }); // use 14 g
    const planned = { ...plan, dose_g: 14 };
    const s = after([first, brew({ e: 1, dose_g: 15, plan: planned })]); // K stayed at 15 g
    expect(s).toMatchObject({ title: 'Grind 5 steps coarser', next: { ...plan, grind_setting: 10 } });
  });
  it('carries the grind and temperature K used, and the planned coffee and water', () => {
    const s = after([brew({ e: 1, grind_setting: 9.3, water_temp_c: 92, dose_g: 15.3, water_g: 256 })]);
    expect(s.hold).toEqual({ dose_g: 15, water_g: 250, grind_setting: 9.3, water_temp_c: 92 });
    expect(s.next.grind_setting).toBe(9.8);
  });
  it('works from the ratio in the cup when it changes the coffee', () => {
    // 17 g by mistake and too strong: 15 g is already the change.
    expect(after([brew({ s: 1, dose_g: 17 })]).title).toBe('Use less coffee: 15 g');
  });
});

describe('halfway between two tastes', () => {
  const sour = brew({ e: -1 }); // at 9.5, so 9.0 next
  const bitter = follow(after([sour]), { e: 1 });
  it('goes to the middle instead of back and forth', () => {
    const s = after([sour, bitter]);
    expect(s).toMatchObject({ title: 'Grind 2.5 steps coarser', note: 'Halfway, because 9.50 tasted sour.' });
    expect(s.next.grind_setting).toBe(9.25);
  });
  it('leaves the grind alone once the middle is too close to taste', () => {
    const s = after([sour, bitter, follow(after([sour, bitter]), { e: -1 })]);
    expect(s.title).toBe('Use hotter water: 96 °C'); // the middle of 9.25 and 9.00 is under 2 steps away
  });
  it('drying after a finer grind goes halfway when the last setting was sour', () => {
    const s = after([sour, follow(after([sour]), { flags: ['drying'] })]);
    expect(s).toMatchObject({ rule_id: 'past_peak', title: 'Grind 2.5 steps coarser' });
  });
  it('learns nothing about the grind from a cup that was sour and bitter at once', () => {
    const uneven = brew({ grind_setting: 9, e: 1, flags: ['sour_and_bitter'] });
    expect(after([uneven, brew({ e: -1 })]).next.grind_setting).toBe(9);
  });
  it('never asks for the same settings twice', () => {
    // Coffees that are sour above one setting, bitter below another, and
    // balanced nowhere the app can reach.
    for (let line = 8; line < 11; line += 0.05) {
      const cup = (g: number) => (g > line ? -1 : 1);
      const brews = [brew({ e: cup(9.5) })];
      for (let i = 0; i < 12 && after(brews).kind === 'change'; i++) {
        const s = after(brews);
        brews.push(follow(s, { e: cup(s.next.grind_setting) }));
      }
      const tried = brews.map((b) => `${b.grind_setting} ${b.water_temp_c} ${b.dose_g}`);
      expect(new Set(tried).size, `sour above ${line}: ${tried}`).toBe(tried.length);
    }
  });
});

describe('limits', () => {
  it('stops at the end of the dial', () => {
    const s = after([brew({ e: 1, grind_setting: 15.8 })]);
    expect(s).toMatchObject({ title: 'Grind 2 steps coarser', next: { ...plan, grind_setting: 16 } });
    expect(after([brew({ e: 1, grind_setting: 16 })])).toMatchObject({ title: 'Use cooler water: 92 °C', note: 'The grinder is already as coarse as it goes.' });
  });
  it('never goes finer than is safe for the burrs', () => {
    const s = after([brew({ e: -1, grind_setting: 1.4 })], { ...bag, chirp_point: 1 });
    expect(s.next.grind_setting).toBe(1.3);
  });
  it('keeps the water between the floor and the ceiling', () => {
    const cooler = [brew({ flags: ['drying'], water_temp_c: 89 })];
    cooler.push(follow(after(cooler), { flags: ['drying'] }));
    expect(after(cooler).title).toBe('Use cooler water: 88 °C');
    const hotter = [brew({ e: -1, water_temp_c: 100 })];
    hotter.push(follow(after(hotter), { e: -1 }));
    // No hotter than boiling, so it goes finer again.
    expect(after(hotter)).toMatchObject({ title: 'Grind 5 steps finer', note: 'The water can\'t go any hotter for this coffee.' });
  });
  it('keeps the ratio inside the sourced range, then says so', () => {
    const s = chain({ s: 1 }, 2);
    expect(s[0].next.dose_g).toBe(14); // 1:17.9; 13.5 g would be past 1:18
    expect(s[1]).toMatchObject({ kind: 'none', title: 'Keep this recipe and log another brew', rule_id: 'strong_clean' });
    expect(s[1].note).toMatch(/as little coffee as the recipes in this app use/);
    expect(chain({ s: -1 }, 4).at(-1)!.next.dose_g).toBe(17.5); // 1:14.3; 18 g would be past 1:14
  });
  it('rejects a condition, an action or a step it does not know', () => {
    const withRule = (rule: object) => ({ ...defaultRules, fil: { ...defaultRules.fil, feedback_rules: [{ id: 'x', order: 1, explain: 'x', if: {}, then: { grind_steps: 5 }, ...rule }] } });
    expect(() => after([brew()], bag, withRule({ if: { moon: 'full' } }))).toThrow(/condition "moon"/);
    expect(() => after([brew()], bag, withRule({ if: { extraction: 0 }, then: { pray: true } }))).toThrow(/action "pray"/);
    expect(() => after([brew()], bag, withRule({ if: { extraction: 0 }, then: { grind_steps: 5, next_if_still: 'stir twice' } }))).toThrow(/"stir twice"/);
    expect(() => after([brew()], bag, withRule({ if: { extraction: 0 }, then: { technique: 'juggle' } }))).toThrow(/"juggle"/);
  });
  it('a large miss needs a target time', () => {
    const recipes = defaultRules.fil.recipes.map((r) => ({ ...r, target_total: undefined }));
    const s = after([brew({ drawdown: 'fast', e: -1, total_time_s: 100 })], bag, { ...defaultRules, fil: { ...defaultRules.fil, recipes } });
    expect(s.title).toBe('Grind 5 steps finer');
  });
});

describe('time', () => {
  it('reads the recipe\'s total time', () => {
    expect(totalTimeRange('hoffmann_switch')).toEqual([195, 255]);
    expect(totalTimeRange('hoffmann_1cup_v60')).toEqual([180, 180]);
    expect(totalTimeRange('hoffmann_iced_aeropress')).toBeNull();
  });
  it.each([[null, null], [194, 'fast'], [195, 'normal'], [255, 'normal'], [256, 'slow'], [300, 'slow'], [301, 'stalled']] as const)('%s s is a first guess of %s', (seconds, guess) => {
    expect(drawdownFromTime(seconds, 'hoffmann_switch')).toBe(guess);
  });
  it('has no guess without a target', () => {
    expect(drawdownFromTime(200, 'hoffmann_iced_aeropress')).toBeNull();
  });
});

it('says before the first brew which way to go, with the sizes from the rules', () => {
  expect(brewMoves()).toEqual(['Drained fast and sour: grind 5 steps finer.', 'Drained slowly and bitter: grind 5 steps coarser.']);
});
