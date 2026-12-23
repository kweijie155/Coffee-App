// One test per espresso feedback rule, then the step sequences, limits and
// guardrails (SPEC 6.4).
import { describe, expect, it } from 'vitest';
import { replayFeedback, ruleActions, type FeedbackBag, type FeedbackShot, type Suggestion } from './feedback';
import { defaultRules, type FeedbackRule, type Rules } from './rules';
import { timeWindow } from './window';

// A medium roast at 18 g in, 36 g out: the window is 25-30 s.
const plan = { dose_g: 18, yield_g: 36, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard' as const };
const bag: FeedbackBag = { roast_class: 'medium', basket_rated_g: 18 };
type Changes = Partial<Omit<FeedbackShot, 'taste'>> & { e?: number; s?: number; flags?: string[]; taste?: null };

function shot({ e = 0, s = 0, flags = [], taste, ...rest }: Changes = {}): FeedbackShot {
  return {
    dose_g: 18, yield_g: 36, time_s: 27, first_drip_s: 7, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard', plan,
    taste: taste === null ? null : { extraction: e, strength: s, flags: flags as [] },
    ...rest,
  };
}
const after = (shots: FeedbackShot[], b: FeedbackBag = bag, rules?: Rules) => replayFeedback(shots, b, rules).at(-1)!;
// The next shot, pulled exactly as suggested.
const follow = (sug: Suggestion, changes: Changes) =>
  shot({ dose_g: sug.next.dose_g, yield_g: sug.next.yield_g, grind_setting: sug.next.grind_setting, tca_preset: sug.next.tca_preset, flush_level: sug.next.flush_level, plan: sug.next, ...changes });

describe('each rule', () => {
  it('choked: under half the yield after 45 s, coarser by the most allowed', () => {
    const s = after([shot({ yield_g: 12, time_s: 50, e: 1 })]);
    expect(s).toMatchObject({ rule_id: 'choked', title: 'Grind 6 steps coarser', variable: 'grind' });
    expect(s.next.grind_setting).toBe(2.4);
    expect(s.checks).toHaveLength(3);
  });
  it('choked: also when K says there was nothing to taste', () => {
    expect(after([shot({ yield_g: 4, time_s: 30, taste: null })])).toMatchObject({ rule_id: 'choked', reason: 'Only 4 g came out in 30 s.' });
    expect(after([shot({ time_s: 60, taste: null })])).toMatchObject({ rule_id: 'choked', reason: '36 g came out in 60 s.' });
  });
  it('a slow shot that reached its yield is not choked', () => {
    expect(after([shot({ time_s: 50, e: 1 })]).rule_id).not.toBe('choked');
  });
  it.each([
    ['sour and bitter', { flags: ['sour_and_bitter'] }],
    ['harsh', { flags: ['harsh'] }],
    ['channeling seen', { channeling_seen: true }],
    ['spurts', { spurts: true }],
    ['one side running faster', { uneven_side: true }],
  ])('channeling: %s shows the prep checklist and changes nothing', (_, changes) => {
    const s = after([shot({ e: -1, time_s: 20, ...changes })]);
    expect(s).toMatchObject({ rule_id: 'channeling', kind: 'checklist', variable: null, next: plan });
    expect(s.checklist).toEqual(defaultRules.esp.puck_prep_checklist);
  });
  it('an early first drip is a sign too, but only when the shot was in time or slow, and not simply balanced', () => {
    const early = (c: Changes) => after([shot({ first_drip_s: 4.9, ...c })]).rule_id;
    expect(early({ e: 1 })).toBe('channeling');
    expect(early({ e: 1, time_s: 33 })).toBe('channeling');
    expect(early({ e: 1, first_drip_s: 5 })).toBe('in_window_bitter'); // not early
    expect(early({ e: 1, first_drip_s: null })).toBe('in_window_bitter'); // not timed
    expect(early({ e: -1, time_s: 22 })).toBe('fast_sour'); // fast as well: the grind is too coarse
    expect(early({})).toBe('dialed'); // the cup was right
    expect(early({ s: -1 })).toBe('channeling');
  });
  it('still uneven after the checklist: a little coarser, unless it ran fast', () => {
    const uneven = shot({ spurts: true, e: 1 });
    const s = after([uneven, uneven]);
    expect(s).toMatchObject({ rule_id: 'channeling', kind: 'change', title: 'Grind 2 steps coarser', checklist: [], prep_fault: true });
    expect(s.explain).toMatch(/still runs unevenly/);
    const fast = shot({ spurts: true, e: 1, time_s: 21 });
    expect(after([fast, fast])).toMatchObject({ rule_id: 'channeling', kind: 'checklist' });
  });
  it('roast defect: vegetal twice after raising extraction', () => {
    const first = shot({ flags: ['vegetal'], e: -1, time_s: 20 });
    const finer = follow(after([first]), { flags: ['vegetal'], e: -1, time_s: 27 });
    const s = after([first, finer]);
    expect(s).toMatchObject({ rule_id: 'roast_defect', roast_defect_suspected: true, variable: 'yield' });
    expect(s.next.grind_setting).toBe(finer.grind_setting);
  });
  it('roast defect: shorter, then cooler, then stop, and never back to grind', () => {
    const veg = { flags: ['vegetal'], e: -1 };
    const shots = [shot({ ...veg, time_s: 20 })];
    const out = [after(shots)];
    for (const time_s of [27, 22, 24, 27]) {
      shots.push(follow(out.at(-1)!, { ...veg, time_s }));
      out.push(after(shots));
    }
    expect(out.map((s) => s.title)).toEqual([
      'Grind 4 steps finer', 'Pull a shorter shot: 32 g in the cup', 'Brew one step cooler: flush level cool',
      "Stop adjusting: it's probably the roast", "Stop adjusting: it's probably the roast",
    ]);
    expect(out.at(-1)!.next).toEqual(shots.at(-1)!.plan);
  });
  it('roast defect: still remembered after a shot with spurts', () => {
    const veg = { flags: ['vegetal'], e: -1 };
    const a = shot({ ...veg, time_s: 20 });
    const b = follow(after([a]), { ...veg, time_s: 27, spurts: true });
    expect(after([a, b]).rule_id).toBe('channeling');
    expect(after([a, b, follow(after([a, b]), { ...veg, time_s: 27 })]).rule_id).toBe('roast_defect');
  });
  it('vegetal twice without raising extraction is not a roast defect', () => {
    const first = shot({ flags: ['vegetal'], e: 1, time_s: 34 });
    expect(after([first, follow(after([first]), { flags: ['vegetal'], e: 1, time_s: 33 })]).rule_id).toBe('slow_bitter');
  });
  it('fast and sour: finer, sized by how fast it ran', () => {
    // ln(20.5 / 15) / 0.13 = 2.4, so 2 steps.
    const s = after([shot({ time_s: 22, e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'fast_sour', title: 'Grind 2 steps finer', reason: 'Ran 3 s fast and sour.' });
    expect(s.next).toEqual({ ...plan, grind_setting: 1.6 });
    expect(after([shot({ time_s: 20, e: -2 })]).title).toBe('Grind 4 steps finer');
    expect(after([shot({ time_s: 24.9, e: -1 })]).title).toBe('Grind 1 step finer'); // never less than 1
  });
  it('slow and bitter: coarser', () => {
    const s = after([shot({ time_s: 35, e: 1 })]);
    expect(s).toMatchObject({ rule_id: 'slow_bitter', title: 'Grind 2 steps coarser', reason: 'Ran 5 s slow and bitter.' });
    expect(s.next.grind_setting).toBe(2);
  });
  it('slow and sour: check the dose and go coarser', () => {
    const s = after([shot({ time_s: 35, e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'slow_sour', title: 'Grind 2 steps coarser' });
    expect(s.checks).toHaveLength(2);
  });
  it('fast and bitter: the prep checklist', () => {
    expect(after([shot({ time_s: 20, e: 1 })])).toMatchObject({ rule_id: 'fast_bitter', kind: 'checklist' });
  });
  it.each([
    ['fast', 20, 0, 'fast_bitter', 'checklist'],
    ['slow', 35, 0, 'slow_bitter', 'grind'],
    ['in time', 27, 0, 'drying', 'checklist'],
    ['fast and sour', 20, -1, 'fast_sour', 'grind'],
    ['slow and sour', 35, -1, 'slow_sour', 'grind'],
    ['in time and sour', 27, -1, 'drying', 'checklist'],
  ])('drying, %s', (_, time_s, e, rule_id, does) => {
    const s = after([shot({ time_s, e, flags: ['drying'] })]);
    expect([s.rule_id, s.variable ?? s.kind]).toEqual([rule_id, does]);
    expect(s.reason).toContain(e < 0 ? 'sour' : 'balanced, but drying');
  });
  it('drying in time: the checklist once, then by taste', () => {
    const run = (e: number) => {
      const shots = [shot({ e, flags: ['drying'] })];
      const out = [after(shots)];
      for (let i = 0; i < 3; i++) {
        shots.push(follow(out.at(-1)!, { e, flags: ['drying'], time_s: 27 }));
        out.push(after(shots));
      }
      return out.map((s) => s.title);
    };
    expect(run(0)).toEqual(['Check your puck prep, then pull the same recipe again', 'Pull a shorter shot: 32 g in the cup', 'Brew one step cooler: flush level cool', 'Grind 1 step coarser']);
    expect(run(-1).slice(1)).toEqual(['Pull a longer shot: 40 g in the cup', 'Brew one step hotter: flush level hot', 'Grind 1 step finer']);
  });
  it('drying again after a shot without it: the checklist again', () => {
    const dry = { flags: ['drying'] };
    expect(replayFeedback([shot(dry), shot(dry), shot(), shot(dry)], bag).map((s) => s.rule_id)).toEqual(['drying', 'in_window_bitter', 'dialed', 'drying']);
  });
  it('salty counts as sour', () => {
    const ids = [20, 27, 35].map((time_s) => after([shot({ time_s, flags: ['salty'] })]).rule_id);
    expect(ids).toEqual(['fast_sour', 'in_window_sour', 'slow_sour']);
  });
  it('an early first drip gets the checklist once, then the taste decides', () => {
    const early = { e: -1, first_drip_s: 4 };
    expect(replayFeedback([shot(early), shot(early)], bag).map((s) => s.title)).toEqual(['Check your puck prep, then pull the same recipe again', 'Pull a longer shot: 40 g in the cup']);
  });
  it('in time but sour: longer ratio', () => {
    expect(after([shot({ e: -1 })])).toMatchObject({ rule_id: 'in_window_sour', variable: 'yield', next: { ...plan, yield_g: 40 } });
  });
  it('in time but bitter: shorter ratio', () => {
    expect(after([shot({ e: 2 })])).toMatchObject({ rule_id: 'in_window_bitter', variable: 'yield', next: { ...plan, yield_g: 32 } });
  });
  it('balanced but weak or intense: ratio only', () => {
    expect(after([shot({ s: -1 })])).toMatchObject({ rule_id: 'weak', next: { ...plan, yield_g: 32 } });
    expect(after([shot({ s: 2 })])).toMatchObject({ rule_id: 'intense', next: { ...plan, yield_g: 40 } });
  });
  it('dialed: balanced, whatever the time, with the grind that was really used', () => {
    const s = after([shot({ time_s: 40, yield_g: 38, dose_g: 18.2, grind_setting: 1.7 })]);
    expect(s).toMatchObject({ rule_id: 'dialed', kind: 'dialed', next: { ...plan, grind_setting: 1.7 } });
  });
  it('dialed: small misses on the scale do not add up', () => {
    const shots = [shot({ yield_g: 37.5 })];
    for (let i = 0; i < 7; i++) {
      const { next } = after(shots);
      shots.push(shot({ ...next, yield_g: next.yield_g + 1.5, plan: next }));
    }
    expect(after(shots).next).toEqual(plan);
  });
  it('dialed: another dose or yield than planned is the new recipe', () => {
    expect(after([shot({ yield_g: 41, time_s: 30 })]).next).toEqual({ ...plan, yield_g: 41 });
    expect(after([shot({ dose_g: 18.5, yield_g: 37 })]).next).toEqual({ ...plan, dose_g: 18.5, yield_g: 37 });
  });
});

describe('far from the usual time', () => {
  it.each([
    ['sour', { e: -1 }],
    ['bitter', { e: 1 }],
    ['balanced but weak', { s: -1 }],
    ['balanced but drying', { flags: ['drying'] }],
  ])('36 g in 18 s and %s: finer, sized by the time', (_, c) => {
    // ln(20.5 / 11) / 0.13 = 4.8, so 5 steps.
    const s = after([shot({ time_s: 18, ...c })]);
    expect(s).toMatchObject({ rule_id: 'far_too_fast', title: 'Grind 5 steps finer', next: { ...plan, grind_setting: 1.3 } });
    expect(s.explain).toMatch(/fix the grind first/);
    // With the first drip logged as well, which a gusher reaches early.
    expect(after([shot({ time_s: 12, first_drip_s: 3, ...c })])).toMatchObject({ rule_id: 'far_too_fast', title: 'Grind 6 steps finer' });
  });
  it.each([
    ['sour', { e: -1 }],
    ['bitter', { e: 1 }],
    ['balanced but strong', { s: 1 }],
  ])('36 g in 40 s and %s: coarser, after a look at the dose', (_, c) => {
    const s = after([shot({ time_s: 40, ...c })]);
    expect(s).toMatchObject({ rule_id: 'far_too_slow', title: 'Grind 4 steps coarser' });
    expect(s.checks).toHaveLength(2);
  });
  it('stays with the taste rules up to 5 s outside the window', () => {
    expect([20, 19.9, 35, 35.1].map((time_s) => after([shot({ time_s, e: 1 })]).rule_id)).toEqual(['fast_bitter', 'far_too_fast', 'slow_bitter', 'far_too_slow']);
  });
  it('leaves a balanced cup alone, and looks at the puck first when it ran unevenly', () => {
    expect(after([shot({ time_s: 14 })]).rule_id).toBe('dialed');
    expect(after([shot({ time_s: 14, e: 1, spurts: true })]).rule_id).toBe('channeling');
  });
});

describe('time window', () => {
  it('comes from the yield the shot really had, not the target', () => {
    // 27 s is in time for 36 g. For 48 g the window is 31-36 s, so it ran fast.
    expect(after([shot({ time_s: 27, e: -1 })]).rule_id).toBe('in_window_sour');
    const s = after([shot({ time_s: 27, yield_g: 48, e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'fast_sour', time_window_s: [31, 36] });
  });
});

describe('next_if_still sequences', () => {
  function sequence(first: Changes, b: FeedbackBag = bag, n = 4) {
    const shots = [shot(first)];
    const out = [after(shots, b)];
    for (let i = 1; i < n; i++) {
      const { yield_g: _y, grind_setting: _g, tca_preset: _p, flush_level: _f, ...taste } = first;
      // Keep the time on the same side of the window as the yield changes.
      const next = follow(out.at(-1)!, taste);
      shots.push(next);
      out.push(after(shots, b));
    }
    return out.map((s) => s.variable ?? s.kind);
  }
  it('in time but sour: ratio, then hotter, then finer', () => {
    expect(sequence({ e: -1, time_s: 28 })).toEqual(['yield', 'temperature', 'grind', 'grind']);
  });
  it('in time but bitter: ratio, then cooler, then coarser', () => {
    expect(sequence({ e: 1, time_s: 27 })).toEqual(['yield', 'temperature', 'grind', 'grind']);
  });
  it('slow and sour: coarser, then hotter', () => {
    expect(sequence({ e: -1, time_s: 34 }, bag, 3)).toEqual(['grind', 'temperature', 'temperature']);
  });
  it('fast and bitter: checklist, then cooler, then ratio', () => {
    expect(sequence({ e: 1, time_s: 21 }, bag, 3)).toEqual(['checklist', 'temperature', 'yield']);
  });
  it('repeats the step when K did not apply it', () => {
    const first = shot({ e: -1 });
    expect(after([first, shot({ e: -1 })])).toMatchObject({ variable: 'yield', next: { yield_g: 40 } });
  });
  it('starts again when another rule came between', () => {
    const a = shot({ e: -1 });
    const b = follow(after([a]), { s: -1, time_s: 28 });
    const c = follow(after([a, b]), { e: -1, time_s: 27 });
    expect(after([a, b, c]).variable).toBe('yield');
  });
  it('skips a temperature step that is not possible, and says so', () => {
    const hot = { ...plan, tca_preset: 3, flush_level: 'hot' as const };
    const a = shot({ e: -1, tca_preset: 3, flush_level: 'hot', plan: hot });
    const s = after([a, follow(after([a]), { e: -1, time_s: 28 })]);
    expect(s).toMatchObject({ variable: 'grind', title: 'Grind 1 step finer' });
    expect(s.note).toMatch(/can't go any hotter/);
  });
  it('says that another preset has to wait until the machine is switched on again', () => {
    const at = { tca_preset: 2, flush_level: 'hot' as const };
    const a = shot({ e: -1, ...at, plan: { ...plan, ...at } });
    const s = after([a, follow(after([a]), { e: -1, time_s: 28 })]);
    expect(s).toMatchObject({ title: 'Brew one step hotter: preset 3, flush level hot', variable: 'temperature' });
    expect(s.note).toMatch(/the next time you switch the machine on/);
    const flushOnly = shot({ e: -1 });
    expect(after([flushOnly, follow(after([flushOnly]), { e: -1, time_s: 28 })])).toMatchObject({ title: 'Brew one step hotter: flush level hot', note: null });
  });
  it('reaches preset 4 only for a very light roast on a warm machine', () => {
    const veryLight: FeedbackBag = { ...bag, roast_class: 'very_light' };
    const hot = { ...plan, tca_preset: 3, flush_level: 'hot' as const };
    const a = shot({ e: -1, tca_preset: 3, flush_level: 'hot', plan: hot, warmup_minutes: 45 });
    const b = (warmup_minutes: number) => follow(after([a], veryLight), { e: -1, time_s: 28, warmup_minutes });
    expect(after([a, b(45)], veryLight)).toMatchObject({ variable: 'temperature', next: { tca_preset: 4, flush_level: 'cool' } });
    expect(after([a, b(20)], veryLight).variable).toBe('grind');
  });
});

describe('ratio changes', () => {
  const next = (c: Changes) => after([shot(c)]);
  it('never go the wrong way after a shot that missed its yield', () => {
    expect(next({ yield_g: 22, time_s: 21, e: -1 }).title).toBe('Pull a longer shot: 36 g in the cup');
    expect(next({ yield_g: 44, time_s: 32, s: -1 }).title).toBe('Pull a shorter shot: 36 g in the cup');
    expect(next({ yield_g: 3, time_s: 12, s: -1 })).toMatchObject({ title: 'Keep this recipe', next: plan });
  });
  it('stop at the shortest and longest ratio any roast uses', () => {
    const run = (s: number, yield_g: number) => next({ s, yield_g, plan: { ...plan, yield_g } });
    expect(run(-1, 29).next.yield_g).toBe(27); // 1:1.5
    expect(run(-1, 27)).toMatchObject({ title: 'Keep this recipe', variable: null, checklist: [] });
    expect(run(1, 56).next.yield_g).toBe(57); // 1:3.2
    expect(run(1, 57)).toMatchObject({ title: 'Keep this recipe', note: 'The shot is already as long as the recipes in this app go.' });
  });
});

describe('what carries over', () => {
  it('drops a yield change that was skipped, so only one thing changes', () => {
    const a = shot({ e: -1 }); // suggests 40 g
    const b = shot({ e: -1, time_s: 23.5, plan: { ...plan, yield_g: 40 } }); // pulled 36 g again
    expect(after([a, b])).toMatchObject({ variable: 'grind', next: { yield_g: 36 } });
  });
  it('never repeats a grind or preset the guardrails rule out', () => {
    const s = after([shot({ grind_setting: 1.6 })], { ...bag, chirp_point: 1.45 });
    expect(s).toMatchObject({ kind: 'dialed', next: { grind_setting: 1.75 } });
    expect(s.note).toMatch(/Go back to grind 1.75/);
    const hot = after([shot({ e: -1, tca_preset: 4, flush_level: 'standard' })]);
    expect(hot).toMatchObject({ variable: 'yield', next: { tca_preset: 3, flush_level: 'hot' } });
    expect(hot.note).toMatch(/Go back to preset 3/);
  });
});

describe('a clock that started at the first drip', () => {
  it('gets the fill time added', () => {
    const typed = { time_s: 20, timer_source: 'first_drip' as const, e: -1 };
    expect(after([shot({ ...typed, first_drip_s: 8 })])).toMatchObject({ rule_id: 'in_window_sour', reason: 'Ran in time (28 s) and sour.' });
    expect(after([shot({ ...typed, first_drip_s: null })]).rule_id).toBe('in_window_sour'); // 7 s when not timed
    expect(after([shot({ ...typed, timer_source: 'lever_up' })]).rule_id).toBe('fast_sour');
  });
});

describe('guardrails', () => {
  it('never moves more than 6 steps, even after rounding to the dial', () => {
    expect(after([shot({ grind_setting: 1.78, taste: null })])).toMatchObject({ title: 'Grind 5.7 steps coarser', next: { grind_setting: 2.35 } });
  });
  it('changes exactly one setting per suggestion', () => {
    const all = replayFeedback([shot({ e: -1 }), shot({ time_s: 20, e: -2 }), shot({ time_s: 36, e: 1 }), shot({ s: 1 }), shot({ time_s: 19, e: 1 })], bag);
    all.forEach((s) => {
      const changed = (Object.keys(plan) as (keyof typeof plan)[]).filter((k) => s.next[k] !== plan[k]);
      expect(changed.length, s.rule_id).toBe(s.kind === 'change' ? 1 : 0);
    });
  });
  it('never suggests a yield below any recipe, even after a tiny shot', () => {
    const tiny = { ...plan, yield_g: 8 };
    expect(after([shot({ plan: tiny, yield_g: 6, time_s: 17, s: 1 })])).toMatchObject({ rule_id: 'intense', title: 'Pull a longer shot: 27 g in the cup' });
  });
  it('still says to go back from the chirp point when no other change is possible', () => {
    const p = { ...plan, yield_g: 57, grind_setting: 1.6 };
    const s = after([shot({ plan: p, grind_setting: 1.6, yield_g: 57, time_s: 34, s: 2 })], { ...bag, chirp_point: 1.45 });
    expect(s).toMatchObject({ title: 'Keep this recipe', next: { grind_setting: 1.75 } });
    expect(s.note).toMatch(/Go back to grind 1.75.*as long/);
  });
  it('never goes finer than the chirp point plus its margin', () => {
    const chirpy = { ...bag, chirp_point: 1.45 };
    expect(after([shot({ time_s: 12, e: -2 })], chirpy)).toMatchObject({ title: 'Grind 0.5 steps finer', next: { grind_setting: 1.75 } });
    const s = after([shot({ time_s: 12, e: -2, grind_setting: 1.75 })], chirpy);
    expect(s).toMatchObject({ kind: 'checklist', note: 'The grinder is already as fine as is safe.' });
    expect(s.checklist.length).toBeGreaterThan(0);
  });
  it.each([
    ['an Ethiopian', { origin: 'Ethiopia' }],
    ['a decaf', { decaf: true }],
  ])('lowers the dose of %s that choked twice', (_, extra) => {
    const b = { ...bag, ...extra };
    const a = shot({ yield_g: 10, time_s: 50, taste: null });
    expect(after([a], b).variable).toBe('grind');
    const second = follow(after([a], b), { yield_g: 12, time_s: 50, taste: null });
    const s = after([a, second], b);
    expect(s).toMatchObject({ variable: 'dose', next: { dose_g: 17, yield_g: 34 }, tag: 'sourced: Rao 2024' });
    // Once per bag, so a third choke goes coarser again.
    expect(after([a, second, follow(s, { yield_g: 12, time_s: 50, taste: null })], b).variable).toBe('grind');
    expect(after([a, second], bag).variable).toBe('grind'); // other coffees keep going coarser
  });
});

describe('rules the app cannot read', () => {
  const rule = (changes: object): FeedbackRule => ({ ...defaultRules.esp.feedback_rules[3], ...changes });
  it('reads every rule in the JSON', () => {
    for (const r of defaultRules.esp.feedback_rules) expect(ruleActions(r).length, r.id).toBeGreaterThan(0);
  });
  it('has a reason for every later step', () => {
    for (const r of defaultRules.esp.feedback_rules) {
      const later = r.then.next_if_still === undefined ? 0 : [r.then.next_if_still].flat().length;
      expect(r.explain_next?.length ?? 0, r.id).toBe(later);
    }
  });
  it('throws on an unknown action or condition', () => {
    expect(() => ruleActions(rule({ then: { grind_steps: 'a bit' } }))).toThrow(/can't read/);
    expect(() => ruleActions(rule({ then: { pressure: 1 } }))).toThrow(/"pressure"/);
    expect(() => ruleActions(rule({ then: { ratio: 1, next_if_still: 'wish harder' } }))).toThrow(/"wish harder"/);
    const rules: Rules = { ...defaultRules, esp: { ...defaultRules.esp, feedback_rules: [rule({ order: 0, if: { moon: 'full' } })] } };
    expect(() => replayFeedback([shot()], bag, rules)).toThrow(/"moon"/);
  });
});

describe('the time window on long shots', () => {
  it('stays open once the 36 s cap applies', () => {
    expect([48, 50, 60, 70].map((y) => timeWindow(18, y))).toEqual([[31, 36], [32, 36], [32, 36], [32, 36]]);
  });
});

describe('learning from the shots of a bag', () => {
  it('asks for a prep check when the same recipe takes a different time', () => {
    const [a, b] = [shot({ e: -1 }), shot({ e: -1, time_s: 33 })];
    const s = after([a, b]);
    expect(s).toMatchObject({ rule_id: 'repeatability_check', kind: 'checklist', variable: null, next: plan });
    expect(s.reason).toBe('Pulled the same way as an earlier shot, but the time was 6 s different.');
    expect(s.checklist).toEqual(defaultRules.esp.puck_prep_checklist);
    // Within 4 s, the taste decides as usual.
    expect(after([a, shot({ e: -1, time_s: 31 })]).rule_id).not.toBe('repeatability_check');
    // Asked once. After that the taste rules go on.
    expect(after([a, b, shot({ e: -1, time_s: 39 })]).rule_id).toBe('far_too_slow');
  });
  it('a shot with an uneven puck is no twin, and teaches nothing about the grinder', () => {
    const uneven = shot({ time_s: 20, spurts: true, flags: ['sour_and_bitter'] });
    expect(after([uneven])).toMatchObject({ rule_id: 'channeling', prep_fault: true });
    expect(after([uneven, shot({ time_s: 27.5 })])).toMatchObject({ kind: 'dialed', balanced: true });
    // Its own reason stays, instead of the repeat check's.
    expect(after([shot(), uneven]).rule_id).toBe('channeling');
    // 23 s and sour asks for the same steps with and without a channeled shot before.
    const start = shot({ time_s: 27.5, e: 1 });
    const channeled = shot({ time_s: 15, grind_setting: 1.6, channeling_seen: true });
    const sour = shot({ time_s: 23, grind_setting: 1.9, e: -1 });
    expect(after([start, channeled, sour]).title).toBe(after([start, sour]).title);
  });
  it('calls a balanced shot dialed in, also when its time differs from the one before', () => {
    expect(after([shot(), shot({ time_s: 33 })])).toMatchObject({ rule_id: 'dialed', kind: 'dialed', balanced: true, prep_fault: false, checklist: [] });
  });
  it('choked comes before the repeatability check', () => {
    expect(after([shot(), shot({ yield_g: 12, time_s: 50, e: 1 })]).rule_id).toBe('choked');
  });
  it('moves the time window to the balanced shot', () => {
    const [first, second] = replayFeedback([shot({ time_s: 32 }), shot({ e: 1, time_s: 33 })], bag);
    expect(first).toMatchObject({ kind: 'dialed', time_window_s: [25, 30], window_shift_s: 4.5 });
    expect(second.time_window_s).toEqual([29.5, 34.5]); // 32 s in the middle
    expect(second.rule_id).toBe('in_window_bitter'); // not slow any more
  });
  it('moves it by 5 s at most, so one lucky cup far from the usual time cannot take it along', () => {
    const [first, second] = replayFeedback([shot({ time_s: 16 }), shot({ e: -1, time_s: 17 })], bag);
    expect(first).toMatchObject({ kind: 'dialed', window_shift_s: -5 });
    expect(second).toMatchObject({ rule_id: 'fast_sour', variable: 'grind', time_window_s: [20, 25] });
    expect(after([shot({ time_s: 48 })]).window_shift_s).toBe(5);
  });
  it('allows for another yield when it moves the window', () => {
    // 40 g has a window of 27-32 s, so 33.5 s there is 4 s later than usual.
    const [first, second] = replayFeedback([shot({ yield_g: 40, time_s: 33.5 }), shot({ e: 1, time_s: 32 })], bag);
    expect(first.window_shift_s).toBe(4);
    expect(second.time_window_s).toEqual([29, 34]);
  });
  it('averages the balanced shots, counting the first of a session half', () => {
    const half = { time: 0.5, taste: 0.5 };
    const s = after([shot({ time_s: 30.5, weight: half }), shot({ time_s: 33.5 })]);
    expect(s.window_shift_s).toBe(5); // (0.5 x 3 + 1 x 6) / 1.5
  });
  it('does not move the window for a shot a guardrail leaves out', () => {
    expect(after([shot({ time_s: 36, weight: { time: 0, taste: 0 } })]).window_shift_s).toBe(0);
    expect(after([shot({ time_s: 27 }), shot({ time_s: 33 })]).window_shift_s).toBe(0); // they disagree
  });
  it('sizes a grind change with this bag\'s own sensitivity', () => {
    // Fast and sour at 16 s, or 9 s of flow. The target is 20.5 s: ln(20.5 / 9)
    // is 0.82, which is 6 steps at the prior.
    const fast = shot({ e: -1, time_s: 16, grind_setting: 1.8 });
    expect(after([fast]).title).toBe('Grind 6 steps finer');
    // Here one step had doubled the flow time, so b goes from 0.13 to 0.27.
    const sharp = [shot({ e: 1, time_s: 25, grind_setting: 1.7 }), fast];
    expect(after(sharp).title).toBe('Grind 3 steps finer');
    // The same shots teach nothing when a guardrail leaves them out.
    expect(after(sharp.map((s) => ({ ...s, weight: { time: 0, taste: 0 } }))).title).toBe('Grind 6 steps finer');
  });
  it('doubts a taste that flips on a small grind change', () => {
    const flip = (c: Changes) => after([shot({ e: -1, time_s: 25 }), shot({ e: 1, time_s: 28, grind_setting: 1.6, ...c })]).taste_unreliable;
    expect(flip({})).toBe(true); // 2 steps
    expect(flip({ grind_setting: 1.7 })).toBe(true);
    expect(flip({ grind_setting: 1.5 })).toBe(false); // 3 steps can do that
    expect(flip({ grind_setting: 1.8 })).toBe(false); // no grind change at all
    expect(flip({ e: 0 })).toBe(false);
    expect(flip({ yield_g: 40 })).toBe(false); // something else changed too
    expect(flip({ tca_preset: 3 })).toBe(false);
  });
});

describe('a recipe from elsewhere', () => {
  const found: FeedbackBag = { ...bag, window_shift_s: 4 };
  it('judges the time by that recipe until a shot tasted right', () => {
    const [first, second, third] = replayFeedback([shot({ e: -1, time_s: 32 }), shot({ time_s: 26, grind_setting: 1.9 }), shot({ e: 1, time_s: 26 })], found);
    expect(first).toMatchObject({ rule_id: 'in_window_sour', time_window_s: [29, 34], window_shift_s: 4 });
    // 26 s was 3 s too fast for the recipe, and K liked it.
    expect(second).toMatchObject({ kind: 'dialed', time_window_s: [29, 34], window_shift_s: -1.5 });
    expect(third.time_window_s).toEqual([23.5, 28.5]);
  });
});

describe('the words', () => {
  it('name the sign that points at the puck', () => {
    const reason = (c: Changes) => after([shot(c)]).reason;
    expect(reason({ spurts: true, e: 1 })).toBe('You saw spurts, and it ran in time (27 s).');
    expect(reason({ uneven_side: true, time_s: 33 })).toBe('One side ran faster, and it ran 3 s slow.');
    expect(reason({ first_drip_s: 4.2, e: -1 })).toBe('The first drip came early, at 4.2 s, and it ran in time (27 s).');
    expect(reason({ flags: ['sour_and_bitter'], time_s: 22 })).toBe('It was sour and bitter at once, and it ran 3 s fast.');
    expect(reason({ flags: ['harsh'] })).toBe('It tasted harsh, and it ran in time (27 s).');
  });
  it('say what was off when only the strength was', () => {
    expect(after([shot({ s: -1 })]).reason).toBe('Ran in time (27 s) and balanced, but weak.');
    expect(after([shot({ s: 1, time_s: 33 })]).reason).toBe('Ran 3 s slow and balanced, but strong.');
  });
  it('explain each step, not only the first', () => {
    const sour = shot({ e: -1 });
    const [a, b] = replayFeedback([sour, follow(after([sour]), { e: -1, time_s: 28 })], bag);
    expect(a.explain).toMatch(/leave the grind alone/);
    expect(b).toMatchObject({ variable: 'temperature' });
    expect(b.explain).toMatch(/[Hh]otter water/);
  });
});
