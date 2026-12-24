// One test per filter feedback rule, including no match, then the step
// sequences, the halfway rule and the limits (SPEC 6.4).
import { describe, expect, it } from 'vitest';
import { brewMoves, drawdownFromTime, replayBrews, totalTimeRange, valveOpensAt, type BrewBag, type BrewSuggestion, type FeedbackBrew } from './brewFeedback';
import { withRecipes } from './convert';
import { defaultRules, type Rules } from './rules';
import { hybridFound, switchFound, v60Found } from './testRecipes';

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
  it('uneven: an even pour first, then coarser, then hotter', () => {
    const s = chain({ flags: ['sour_and_bitter'], e: -1 }, 3);
    expect(s[0]).toMatchObject({ rule_id: 'uneven', kind: 'technique', variable: null, next: plan });
    expect(s[0].technique).toEqual(defaultRules.fil.techniques.even_pour.steps);
    expect(s[0].reason).toBe('Drained normally and tasted sour and bitter at once.');
    expect(titles(s)).toEqual(['Wet the coffee evenly, same recipe', 'Grind 5 steps coarser', 'Use hotter water: 96 °C']);
  });
  it('past_peak: drying after a finer grind goes back', () => {
    const s = after([brew(), brew({ grind_setting: 9, flags: ['drying'] })]);
    expect(s).toMatchObject({ rule_id: 'past_peak', title: 'Grind 5 steps coarser', variable: 'grind' });
    expect(s.next).toEqual(plan);
  });
  it.each(['drying', 'harsh'])('uneven_sour: sour and %s at once is uneven too', (flag) => {
    const s = chain({ flags: [flag], e: -1 }, 3);
    expect(s[0]).toMatchObject({ rule_id: 'uneven_sour', reason: `Drained normally and tasted sour and ${flag}.` });
    expect(titles(s)).toEqual(['Wet the coffee evenly, same recipe', 'Grind 5 steps coarser', 'Use hotter water: 96 °C']);
  });
  it('drying: coarser, then cooler', () => {
    const s = chain({ flags: ['drying'] }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'drying', reason: 'Drained normally and tasted balanced but drying.' });
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Use cooler water: 92 °C']);
  });
  it.each(['fast', 'normal', 'slow', 'stalled'] as const)('dialed: a balanced brew that drained %s is the bag\'s recipe', (drawdown) => {
    const s = after([brew({ drawdown, grind_setting: 9.4 })], natural);
    expect(s).toMatchObject({ rule_id: 'dialed', kind: 'dialed', balanced: true, variable: null, title: 'Dialed in' });
    expect(s.next).toEqual({ ...plan, grind_setting: 9.4 });
  });
  it('harsh: an even pour first, then coarser, then cooler', () => {
    const s = chain({ flags: ['harsh'] }, 3);
    expect(s[0]).toMatchObject({ rule_id: 'harsh', balanced: false, reason: 'Drained normally and tasted balanced but harsh.' });
    expect(titles(s)).toEqual(['Wet the coffee evenly, same recipe', 'Grind 5 steps coarser', 'Use cooler water: 92 °C']);
    expect(after([brew({ flags: ['harsh'], e: 1 })]).rule_id).toBe('bitter'); // harsh and bitter is simply too much
  });
  it('salty: hotter, then finer, even when the rest tasted balanced', () => {
    const s = chain({ flags: ['salty'] }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'salty', balanced: false, reason: 'Drained normally and tasted balanced but salty.' });
    expect(titles(s)).toEqual(['Use hotter water: 96 °C', 'Grind 5 steps finer']);
  });
  it('natural_stall: coarser, then water first, then cooler', () => {
    const s = chain({ drawdown: 'stalled', e: 1 }, 3, natural);
    expect(s[0].rule_id).toBe('natural_stall');
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Pour the water first, then the coffee', 'Use cooler water: 92 °C']);
  });
  it('stalled: coarser, then water first', () => {
    const s = chain({ drawdown: 'stalled', e: -1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'stalled', reason: 'Stalled and tasted sour.' });
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Pour the water first, then the coffee']);
    expect(after([brew({ drawdown: 'stalled', flags: ['salty'] })]).rule_id).toBe('stalled'); // too clogged to judge by taste
  });
  it('sour_intense: less coffee before a finer grind', () => {
    const s = chain({ e: -1, s: 1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'sour_intense', variable: 'dose', reason: 'Drained normally and tasted sour and intense.' });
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
  it('slow_sour: hotter, then a longer steep, and only then finer', () => {
    const s = chain({ drawdown: 'slow', e: -1 }, 3);
    expect(s[0]).toMatchObject({ rule_id: 'slow_sour', reason: 'Drained slowly and tasted sour.' });
    expect(titles(s)).toEqual(['Use hotter water: 96 °C', 'Keep the valve closed 30 seconds longer', 'Grind 5 steps finer']);
    expect(s[1]).toMatchObject({ variable: 'steep', next: { ...plan, water_temp_c: 96, steep_s: 165 } });
    expect(s[2].next).toEqual({ ...plan, water_temp_c: 96, steep_s: 165, grind_setting: 9 }); // the longer steep stays
  });
  it('slow_bitter: 5 steps coarser, or 10 when it took far too long', () => {
    const slow = (total_time_s: number | null) => after([brew({ drawdown: 'slow', e: 1, total_time_s })]);
    expect(slow(null)).toMatchObject({ rule_id: 'slow_bitter', title: 'Grind 5 steps coarser', reason: 'Drained slowly and tasted bitter.' });
    expect(slow(300).title).toBe('Grind 5 steps coarser'); // 45 s past 4:15
    expect(slow(301).next.grind_setting).toBe(10.5);
    expect(titles(chain({ drawdown: 'slow', e: 1, s: -1 }, 4))).toEqual(['Grind 5 steps coarser', 'Grind 5 steps coarser', 'Pour and stir more gently, same recipe', 'Use cooler water: 92 °C']);
  });
  it.each(['normal', 'fast'] as const)('bitter_weak: %s, more coffee before a coarser grind', (drawdown) => {
    const s = chain({ drawdown, e: 1, s: -1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'bitter_weak', variable: 'dose' });
    expect(titles(s)).toEqual(['Use more coffee: 16 g', 'Grind 5 steps coarser']);
  });
  it.each(['normal', 'fast'] as const)('bitter: %s, coarser and then cooler', (drawdown) => {
    const s = chain({ drawdown, e: 1 }, 2);
    expect(s[0].rule_id).toBe('bitter');
    expect(titles(s)).toEqual(['Grind 5 steps coarser', 'Use cooler water: 92 °C']);
  });
  it('hollow: sour at a normal speed, finer, then hotter, then a longer steep', () => {
    const s = chain({ e: -1 }, 4);
    expect(s[0].rule_id).toBe('hollow');
    expect(titles(s)).toEqual(['Grind 5 steps finer', 'Use hotter water: 96 °C', 'Keep the valve closed 30 seconds longer', 'Grind 5 steps finer']);
  });
  it('heavy_slow: less coffee, which also drains faster, then coarser', () => {
    const s = chain({ drawdown: 'slow', s: 1 }, 2);
    expect(s[0]).toMatchObject({ rule_id: 'heavy_slow', reason: 'Drained slowly and tasted balanced but intense.' });
    expect(titles(s)).toEqual(['Use less coffee: 14 g', 'Grind 5 steps coarser']);
  });
  it('weak_clean: more coffee, same grind', () => {
    const s = after([brew({ s: -1 })]);
    expect(s).toMatchObject({ rule_id: 'weak_clean', title: 'Use more coffee: 16 g', reason: 'Drained normally and tasted balanced but weak.' });
    expect(s.next).toEqual({ ...plan, dose_g: 16 });
  });
  it('strong_clean: less coffee, and hot water for this cup', () => {
    const s = after([brew({ s: 2 })]);
    expect(s).toMatchObject({ rule_id: 'strong_clean', title: 'Use less coffee: 14 g' });
    expect(s.note).toMatch(/hot water/);
  });
});

describe('the words', () => {
  it('explain the step that is asked for, not the rule\'s first one', () => {
    const why = (changes: Changes, length: number, b?: BrewBag) => chain(changes, length, b).map((s) => s.explain);
    expect(why({ flags: ['sour_and_bitter'] }, 2)[1]).toMatch(/coarser grind/);
    expect(why({ drawdown: 'stalled', e: 1 }, 2)[1]).toMatch(/water in first/);
    expect(why({ flags: ['drying'] }, 2)[1]).toMatch(/[Cc]ooler water/);
    expect(why({ e: -1 }, 3)[2]).toMatch(/valve closed for longer/);
  });
  it('add what a vegetal or stale taste usually means, whatever the rule', () => {
    expect(after([brew({ flags: ['vegetal'] })])).toMatchObject({ kind: 'dialed', reason: 'Drained normally and tasted balanced but vegetal.', note: expect.stringMatching(/roast/) });
    expect(after([brew({ flags: ['stale'], e: 1 })])).toMatchObject({ rule_id: 'bitter', note: expect.stringMatching(/old beans/) });
  });
  it('list more than one off taste', () => {
    expect(after([brew({ s: 1, flags: ['drying', 'stale'] })]).reason).toBe('Drained normally and tasted balanced but intense, drying and stale.');
  });
});

describe('across every combination', () => {
  const combos = (['fast', 'normal', 'slow', 'stalled'] as const).flatMap((drawdown) =>
    [-2, -1, 0, 1, 2].flatMap((e) => [-2, -1, 0, 1, 2].flatMap((s) => [[], ['drying'], ['sour_and_bitter'], ['harsh'], ['salty'], ['vegetal', 'stale'], ['drying', 'harsh', 'salty']].map((flags) => ({ drawdown, e, s, flags })))));
  it('changes one thing at most, and says what happened and why', () => {
    for (const c of combos) for (const b of [bag, natural]) {
      for (const s of chain(c, 6, b)) {
        const changed = (['dose_g', 'water_g', 'water_temp_c', 'grind_setting', 'steep_s', 'technique'] as const).filter((k) => s.next[k] !== s.hold[k]);
        const label = JSON.stringify(c);
        expect(changed.length, label).toBe(s.kind === 'change' || s.next.technique !== s.hold.technique ? 1 : 0);
        expect([s.title, s.reason, s.explain, s.tag].every(Boolean), label).toBe(true);
        expect(`${s.title}${s.reason}${s.explain}${s.note}${s.technique}`, label).not.toMatch(/[\u2013\u2014]|undefined|NaN/);
      }
    }
  });
  it('has a rule for every one of them', () => {
    expect(combos.filter((c) => after([brew(c)]).rule_id === 'no_match')).toEqual([]);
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
  it('does the same for the water', () => {
    // Too bitter at 9.5 and too sour at 10, so the grind ends up between them.
    const cups = [1, -1, 1, -1]; // 9.50, 10.00, 9.75 at 94 °C, 9.75 at 92 °C
    const brews: FeedbackBrew[] = [brew({ e: cups[0] })];
    for (const e of cups.slice(1)) brews.push(follow(after(brews), { e }));
    expect(brews.at(-1)).toMatchObject({ grind_setting: 9.75, water_temp_c: 92 });
    expect(after(brews)).toMatchObject({ title: 'Use hotter water: 93 °C', note: 'Halfway, because 94 °C tasted bitter.', explain: defaultRules.fil.halfway.explain });
  });
  it('does the same for the coffee', () => {
    const weak = brew({ s: -1 });
    const strong = follow(after([weak]), { s: 1 });
    expect(after([weak, strong])).toMatchObject({ title: 'Use less coffee: 15.5 g', next: { ...plan, dose_g: 15.5 } });
    expect(after([weak, strong]).note).toMatch(/^Halfway, because 15 g tasted weak\./);
  });
  it('a cup at another temperature only counts where it says something', () => {
    // Sour at 10 with cooler water says nothing about 10 with hotter water...
    const sour10 = brew({ e: -1, grind_setting: 10, water_temp_c: 94 });
    expect(after([sour10, brew({ e: 1, water_temp_c: 96 })]).next.grind_setting).toBe(10);
    // ...but with hotter water it does: cooler water gives even less.
    const hot10 = brew({ e: -1, grind_setting: 10, water_temp_c: 98 });
    expect(after([hot10, brew({ e: 1, water_temp_c: 96 })]).next.grind_setting).toBe(9.75);
  });
  it('leaves out cups with another dose, because strength changes the taste too', () => {
    const strong = brew({ e: -1, s: 1, grind_setting: 10 });
    expect(after([strong, brew({ e: 1, dose_g: 14, plan: { ...plan, dose_g: 14 } })]).next.grind_setting).toBe(10);
  });
  it('stops short of a setting that was right for the flavour but too thin', () => {
    const thin = brew({ s: -1, dose_g: 17.5, plan: { ...plan, dose_g: 17.5 } });
    const finer = follow(after([thin, thin, thin]), { e: 1 });
    expect(finer.grind_setting).toBe(9);
    expect(after([thin, thin, thin, finer])).toMatchObject({ title: 'Grind 2.5 steps coarser', note: 'Halfway, because 9.50 tasted weak.' });
  });
  it('a salty cup counts as sour', () => {
    expect(after([brew({ flags: ['salty'], grind_setting: 10 }), brew({ e: 1 })]).next.grind_setting).toBe(9.75);
  });
});

// Pretend coffees that answer every recipe the way coffee does: finer, hotter and
// longer give more, and more coffee gives a stronger cup.
describe('dialing in pretend coffees', () => {
  const at = (x: number, low: number, high: number) => (x < low ? -1 : x > high ? 1 : 0);
  // How much comes out, in grind steps from 9.5 at 94 °C, 2:15 and 15 g.
  const more = (b: BrewSuggestion['next']) => (9.5 - b.grind_setting) * 10 + (b.water_temp_c - 94) * 1.5 + ((b.steep_s ?? 135) - 135) / 15;
  function dial(best: number, room: number, strong: number, speed: (g: number) => FeedbackBrew['drawdown']) {
    const cup = (p: BrewSuggestion['next']) => brew({ ...p, plan: p, drawdown: speed(p.grind_setting), e: at(more(p), best - room, best + room), s: at(p.dose_g + more(p) * 0.03, strong - 0.4, strong + 0.4) });
    const brews = [cup(plan)];
    let all = replayBrews(brews, bag);
    while (brews.length < 20 && !['dialed', 'none'].includes(all.at(-1)!.kind)) {
      brews.push(cup(all.at(-1)!.next));
      all = replayBrews(brews, bag);
    }
    return { brews, all };
  }
  const normal = () => 'normal' as const;
  it('never asks for the same recipe twice', () => {
    for (let best = -20; best <= 20; best += 1.3) for (const room of [0.2, 0.6, 1.5, 3]) for (const strong of [14, 15, 15.7, 17]) for (const speed of [normal, () => 'slow' as const, () => 'fast' as const]) {
      const { brews, all } = dial(best, room, strong, speed);
      const tried = brews.map((b, i) => `${b.grind_setting} ${b.water_temp_c} ${b.dose_g} ${b.plan.steep_s} ${i > 0 && all[i - 1].kind === 'technique'}`);
      expect(new Set(tried).size, `best ${best}, room ${room}, strong ${strong}: ${tried.join(' | ')}`).toBe(tried.length);
    }
  });
  it('ends at a balanced cup when the coffee has one to give', () => {
    for (let best = -20; best <= 20; best += 0.5) for (const strong of [14.5, 15, 16, 17]) {
      const { brews, all } = dial(best, 1.5, strong, normal);
      expect(all.at(-1)!.kind, `best ${best}, strong ${strong}: ${brews.map((b) => `${b.grind_setting}/${b.water_temp_c}/${b.dose_g}/${b.plan.steep_s}`)}`).toBe('dialed');
      expect(brews.length).toBeLessThanOrEqual(12);
    }
  });
});

describe('a second try', () => {
  const good = brew();
  it('comes before a change when these settings tasted balanced before', () => {
    const s = after([good, good, brew({ e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'repeat', kind: 'none', variable: null, title: 'Same grind, brew it once more', tag: defaultRules.fil.repeat_before_change.tag, next: plan });
    expect(s.reason).toBe('Drained normally and tasted sour.');
  });
  it('only until two of the last three cups were off the same way', () => {
    const [sour, bitter, thin] = [brew({ e: -1 }), brew({ e: 1 }), brew({ e: -2, s: -1 })];
    expect(after([good, sour, sour]).title).toBe('Grind 5 steps finer');
    expect(after([good, sour, good, thin]).title).toBe('Grind 5 steps finer'); // both sour
    expect(after([good, sour, bitter]).rule_id).toBe('repeat'); // no direction in that
    expect(after([good, sour, bitter, sour]).title).toBe('Grind 5 steps finer');
    expect(after([good, sour, good, good, sour]).rule_id).toBe('repeat'); // the first one is too long ago
  });
  it('sees the same flag as the same way', () => {
    const drying = brew({ flags: ['drying'] });
    expect(after([good, drying, drying]).title).toBe('Grind 5 steps coarser');
    expect(after([good, drying, brew({ e: -1 })]).rule_id).toBe('repeat');
  });
  it.each<[string, Changes]>([['grind', { grind_setting: 9.4 }], ['temperature', { water_temp_c: 95 }], ['dose', { dose_g: 15.5 }], ['steep', { plan: { ...plan, steep_s: 165 } }]])('not when the %s was another one', (_name, changes) => {
    expect(after([good, brew({ e: -1, ...changes })]).kind).toBe('change');
  });
  it('is not needed for a better pour, which changes no setting', () => {
    expect(after([good, brew({ flags: ['sour_and_bitter'] })]).rule_id).toBe('uneven');
  });
});

describe('a recipe that tasted balanced', () => {
  it.each<[string, Changes, string]>([
    ['grind', { grind_setting: 9.2, e: 1 }, 'Grind 3 steps coarser'],
    ['grind, whichever way it is off', { grind_setting: 9.2, e: -1 }, 'Grind 3 steps coarser'],
    ['temperature', { water_temp_c: 96, e: 1 }, 'Use cooler water: 94 °C'],
    ['dose', { dose_g: 16, plan: { ...plan, dose_g: 16 }, s: 1 }, 'Use less coffee: 15 g'],
    ['steep', { plan: { ...plan, steep_s: 165 }, e: 1 }, 'Keep the valve closed 30 seconds shorter'],
  ])('is where to go back to when only the %s changed', (_name, changes, title) => {
    const s = after([brew(), brew(changes)]);
    expect(s).toMatchObject({ kind: 'change', title, explain: defaultRules.fil.back_to_balanced.explain, tag: defaultRules.fil.back_to_balanced.tag });
    expect({ steep_s: undefined, ...s.next }).toEqual({ steep_s: undefined, ...plan });
  });
  it('is left alone when its last cup was off', () => {
    const brews = [brew(), brew({ e: -1 }), brew({ e: -1 })];
    brews.push(follow(after(brews), { e: 1 })); // 9.00 was too far
    expect(after(brews)).toMatchObject({ title: 'Grind 2.5 steps coarser', note: 'Halfway, because 9.50 tasted sour.' });
  });
  it('is left alone when more than one setting changed', () => {
    expect(after([brew(), brew({ grind_setting: 9.2, water_temp_c: 96, e: 1 })]).title).toBe('Grind 5 steps coarser');
  });
});

describe('a balanced brew', () => {
  it('keeps the planned coffee and water when they were nearly met, so misses don\'t add up', () => {
    const near = brew({ dose_g: 15.3, water_g: 254 });
    expect(after([near]).next).toEqual(plan);
  });
  it('takes what K really used when that was something else', () => {
    expect(after([brew({ dose_g: 16, water_g: 240 })]).next).toEqual({ ...plan, dose_g: 16, water_g: 240 });
  });
  it('keeps the steep time and the way of brewing', () => {
    const used = { ...plan, steep_s: 165, technique: 'water_first' };
    expect(after([brew({ plan: used })])).toMatchObject({ kind: 'dialed', next: used });
  });
});

it('gives advice about pouring once for the same recipe, then moves on', () => {
  const uneven = brew({ flags: ['sour_and_bitter'] });
  const s = replayBrews([uneven, { ...uneven, taste: { ...uneven.taste, extraction: 1, flags: [] } }, uneven], bag);
  expect(titles(s)).toEqual(['Wet the coffee evenly, same recipe', 'Grind 5 steps coarser', 'Grind 5 steps coarser']);
});

describe('water first', () => {
  const stalled: Changes = { drawdown: 'stalled', e: 1 };
  it('stays once it is suggested', () => {
    const brews = [brew(stalled)];
    brews.push(follow(after(brews), stalled));
    const s = after(brews);
    expect(s).toMatchObject({ kind: 'technique', title: 'Pour the water first, then the coffee', next: { technique: 'water_first' } });
    brews.push(follow(s, { e: 1 }));
    expect(after(brews).next.technique).toBe('water_first');
  });
  it('is not suggested when K already brews that way', () => {
    const wet = { ...plan, technique: 'water_first' };
    const brews = [brew({ ...stalled, plan: wet })];
    brews.push(follow(after(brews), stalled));
    expect(after(brews)).toMatchObject({ kind: 'change', variable: 'grind' });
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
    // No hotter than boiling, so it steeps for longer instead.
    expect(after(hotter)).toMatchObject({ title: 'Keep the valve closed 30 seconds longer', note: 'The water can\'t go any hotter for this coffee.' });
  });
  it('keeps the ratio inside the sourced range, then uses something else', () => {
    const strong = chain({ s: 1 }, 2);
    expect(strong[0].next.dose_g).toBe(14); // 1:17.9; 13.5 g would be past 1:18
    expect(strong[1]).toMatchObject({ kind: 'technique', title: 'Add a little hot water to the cup', rule_id: 'strong_clean' });
    expect(strong[1].note).toBe('This is already as little coffee as the recipes in this app use.');
    const weak = chain({ s: -1 }, 3);
    expect(weak.map((x) => x.next.dose_g)).toEqual([16, 17, 17]);
    expect(weak[2]).toMatchObject({ title: 'Grind 5 steps finer' });
    expect(chain({ s: -1 }, 4).at(-1)!.next.dose_g).toBe(17.5); // 1:14.3; 18 g would be past 1:14
  });
  it('keeps the steep under its longest time', () => {
    const longest = { ...plan, steep_s: defaultRules.fil.steep_change.longest_s, water_temp_c: 100 };
    const s = after([brew({ drawdown: 'slow', e: -1, water_temp_c: 100, plan: longest })]);
    expect(s).toMatchObject({ title: 'Grind 5 steps finer', note: 'The water can\'t go any hotter for this coffee. The valve is already closed for as long as is useful.' });
  });
  it('says why when nothing can change', () => {
    const rules = { ...defaultRules, fil: { ...defaultRules.fil, feedback_rules: [{ id: 'x', order: 1, explain: 'Go hotter.', if: { extraction: -1 }, then: { temp_c: 2 } }] } };
    expect(after([brew({ e: -1, water_temp_c: 100 })], bag, rules)).toMatchObject({ kind: 'none', title: 'Keep this recipe and log another brew', explain: 'The water can\'t go any hotter for this coffee.', note: null });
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
  it('moves with a longer steep', () => {
    expect(totalTimeRange('hoffmann_switch', { steep_s: 165 })).toEqual([225, 285]);
    expect(drawdownFromTime(224, 'hoffmann_switch', { steep_s: 165 })).toBe('fast');
    expect(drawdownFromTime(285, 'hoffmann_switch', { steep_s: 165 })).toBe('normal');
    // 45 s short of 3:45, and one second more.
    const quick = (total_time_s: number) => after([brew({ drawdown: 'fast', e: -1, total_time_s, plan: { ...plan, steep_s: 165 } })]).title;
    expect([quick(180), quick(179)]).toEqual(['Grind 5 steps finer', 'Grind 10 steps finer']);
  });
  it('has no guess without a target', () => {
    expect(drawdownFromTime(200, 'hoffmann_iced_aeropress')).toBeNull();
  });
});

describe('a recipe from elsewhere', () => {
  const rules = withRecipes([v60Found, switchFound, hybridFound]);
  const on = (id: string): BrewBag => ({ ...bag, recipe_id: id });
  const next = (id: string, changes: Changes, length: number) => {
    const brews = [brew(changes)];
    while (brews.length < length) brews.push(follow(after(brews, on(id), rules), changes));
    return after(brews, on(id), rules);
  };

  it('goes by its own total time', () => {
    expect(totalTimeRange('f1', {}, rules)).toEqual([165, 195]);
    expect(drawdownFromTime(160, 'f1', {}, rules)).toBe('fast');
  });
  it('knows when a closed valve opens, also when it was open before', () => {
    expect(['s1', 'h1', 'f1'].map((id) => valveOpensAt(id, {}, rules))).toEqual([150, 105, null]);
    expect(valveOpensAt('hoffmann_switch')).toBe(135);
  });
  it('can keep a closed valve closed for longer', () => {
    const slow: Changes = { drawdown: 'slow', e: -1 };
    expect(next('s1', slow, 2)).toMatchObject({ title: 'Keep the valve closed 30 seconds longer', next: { steep_s: 180 } });
    expect(totalTimeRange('s1', { steep_s: 180 }, rules)).toEqual([220, 260]);
    expect(next('f1', slow, 2)).toMatchObject({ title: 'Grind 5 steps finer', note: 'This recipe has no valve to keep closed.' });
  });
  it('only puts the water in first when the valve starts closed', () => {
    const stalled: Changes = { drawdown: 'stalled', e: 1 };
    expect(next('s1', stalled, 2).title).toBe('Pour the water first, then the coffee');
    for (const id of ['f1', 'h1']) expect(next(id, stalled, 2)).toMatchObject({ title: 'Grind 5 steps coarser', note: null });
  });
  it('goes on from water that is cooler than the app would take', () => {
    const cool: Changes = { water_temp_c: 82, plan: { ...plan, water_temp_c: 82 } };
    expect(next('f1', { ...cool, drawdown: 'slow', e: -1 }, 1).title).toBe('Use hotter water: 84 °C');
    expect(next('f1', { ...cool, flags: ['drying'] }, 2).note).toBe('The water can\'t go any cooler for this coffee.');
  });
});

it('says before the first brew which way to go, with the sizes from the rules', () => {
  expect(brewMoves()).toEqual(['Drained fast and sour: grind 5 steps finer.', 'Drained slowly and bitter: grind 5 steps coarser.']);
});
