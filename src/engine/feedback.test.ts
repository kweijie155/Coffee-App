// One test per espresso feedback rule, then the step sequences, limits and
// guardrails (SPEC 6.4).
import { describe, expect, it } from 'vitest';
import { replayFeedback, ruleActions, type FeedbackBag, type FeedbackShot, type Suggestion } from './feedback';
import { defaultRules, type FeedbackRule, type Rules } from './rules';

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
    expect(s).toMatchObject({ rule_id: 'choked', title: 'Grind 4 steps coarser', variable: 'grind' });
    expect(s.next.grind_setting).toBe(2.2);
    expect(s.checks).toHaveLength(3);
  });
  it('choked: also when K says there was nothing to taste', () => {
    expect(after([shot({ yield_g: 4, time_s: 30, taste: null })]).rule_id).toBe('choked');
  });
  it('a slow shot that reached its yield is not choked', () => {
    expect(after([shot({ time_s: 50, e: 1 })]).rule_id).toBe('slow_bitter');
  });
  it.each([
    ['sour and bitter', { flags: ['sour_and_bitter'] }],
    ['harsh', { flags: ['harsh'] }],
    ['channeling seen', { channeling_seen: true }],
    ['spurts', { spurts: true }],
    ['first drip under 5 s', { first_drip_s: 4.9 }],
  ])('channeling: %s shows the prep checklist and changes nothing', (_, changes) => {
    const s = after([shot({ e: -1, time_s: 20, ...changes })]);
    expect(s).toMatchObject({ rule_id: 'channeling', kind: 'checklist', variable: null, next: plan });
    expect(s.checklist).toEqual(defaultRules.esp.puck_prep_checklist);
  });
  it('first drip at exactly 5 s, or not timed, is not channeling', () => {
    expect(after([shot({ first_drip_s: 5 })]).rule_id).toBe('dialed');
    expect(after([shot({ first_drip_s: null })]).rule_id).toBe('dialed');
  });
  it('roast defect: vegetal twice after raising extraction', () => {
    const first = shot({ flags: ['vegetal'], e: -1, time_s: 20 });
    const finer = follow(after([first]), { flags: ['vegetal'], e: -1, time_s: 27 });
    const s = after([first, finer]);
    expect(s).toMatchObject({ rule_id: 'roast_defect', roast_defect_suspected: true, variable: 'yield' });
    expect(s.next.grind_setting).toBe(finer.grind_setting);
    expect(s.note).toMatch(/cooler/);
  });
  it('vegetal twice without raising extraction is not a roast defect', () => {
    const first = shot({ flags: ['vegetal'], e: 1, time_s: 35 });
    expect(after([first, follow(after([first]), { flags: ['vegetal'], e: 1, time_s: 33 })]).rule_id).toBe('slow_bitter');
  });
  it('fast and sour: finer, sized by how fast it ran', () => {
    // ln(20.5 / 15) / 0.13 = 2.4, so 2 steps.
    const s = after([shot({ time_s: 22, e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'fast_sour', title: 'Grind 2 steps finer', reason: 'Ran 3 s fast and sour.' });
    expect(s.next).toEqual({ ...plan, grind_setting: 1.6 });
    expect(after([shot({ time_s: 12, e: -2 })]).title).toBe('Grind 4 steps finer'); // never more than 4
    expect(after([shot({ time_s: 24.9, e: -1 })]).title).toBe('Grind 1 step finer'); // never less than 1
  });
  it('slow and bitter: coarser', () => {
    const s = after([shot({ time_s: 36, e: 1 })]);
    expect(s).toMatchObject({ rule_id: 'slow_bitter', title: 'Grind 3 steps coarser', reason: 'Ran 6 s slow and bitter.' });
    expect(s.next.grind_setting).toBe(2.1);
  });
  it('slow and sour: check the dose and go coarser', () => {
    const s = after([shot({ time_s: 36, e: -1 })]);
    expect(s).toMatchObject({ rule_id: 'slow_sour', title: 'Grind 2 steps coarser' });
    expect(s.checks).toHaveLength(2);
  });
  it('fast and bitter: the prep checklist', () => {
    expect(after([shot({ time_s: 20, e: 1 })])).toMatchObject({ rule_id: 'fast_bitter', kind: 'checklist' });
  });
  it('drying counts as fast and bitter, whatever the time', () => {
    expect(after([shot({ flags: ['drying'] })])).toMatchObject({ rule_id: 'fast_bitter', kind: 'checklist' });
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
  it('dialed: balanced, whatever the time, keeping what was really pulled', () => {
    const s = after([shot({ time_s: 40, yield_g: 38, dose_g: 18.2, grind_setting: 1.7 })]);
    expect(s).toMatchObject({ rule_id: 'dialed', kind: 'dialed', next: { ...plan, dose_g: 18.2, yield_g: 38, grind_setting: 1.7 } });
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
    expect(sequence({ e: -1, time_s: 40 }, bag, 3)).toEqual(['grind', 'temperature', 'temperature']);
  });
  it('fast and bitter: checklist, then cooler, then ratio', () => {
    expect(sequence({ e: 1, time_s: 18 }, bag, 3)).toEqual(['checklist', 'temperature', 'yield']);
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
  it('reaches preset 4 only for a very light roast on a warm machine', () => {
    const veryLight: FeedbackBag = { ...bag, roast_class: 'very_light' };
    const hot = { ...plan, tca_preset: 3, flush_level: 'hot' as const };
    const a = shot({ e: -1, tca_preset: 3, flush_level: 'hot', plan: hot, warmup_minutes: 45 });
    const b = (warmup_minutes: number) => follow(after([a], veryLight), { e: -1, time_s: 28, warmup_minutes });
    expect(after([a, b(45)], veryLight)).toMatchObject({ variable: 'temperature', next: { tca_preset: 4, flush_level: 'cool' } });
    expect(after([a, b(20)], veryLight).variable).toBe('grind');
  });
});

describe('guardrails', () => {
  it('changes exactly one setting per suggestion', () => {
    const all = replayFeedback([shot({ e: -1 }), shot({ time_s: 20, e: -2 }), shot({ time_s: 36, e: 1 }), shot({ s: 1 }), shot({ time_s: 19, e: 1 })], bag);
    all.forEach((s) => {
      const changed = (Object.keys(plan) as (keyof typeof plan)[]).filter((k) => s.next[k] !== plan[k]);
      expect(changed.length, s.rule_id).toBe(s.kind === 'change' ? 1 : 0);
    });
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
    // 17 g is as low as an 18 g basket goes, so a third choke goes coarser again.
    expect(after([a, second, follow(s, { yield_g: 12, time_s: 50, taste: null })], b).variable).toBe('grind');
    expect(after([a, second], bag).variable).toBe('grind'); // other coffees keep going coarser
  });
});

describe('rules the app cannot read', () => {
  const rule = (changes: object): FeedbackRule => ({ ...defaultRules.esp.feedback_rules[3], ...changes });
  it('reads every rule in the JSON', () => {
    for (const r of defaultRules.esp.feedback_rules) expect(ruleActions(r).length, r.id).toBeGreaterThan(0);
  });
  it('throws on an unknown action or condition', () => {
    expect(() => ruleActions(rule({ then: { grind_steps: 'a bit' } }))).toThrow(/can't read/);
    expect(() => ruleActions(rule({ then: { pressure: 1 } }))).toThrow(/"pressure"/);
    expect(() => ruleActions(rule({ then: { ratio: 1, next_if_still: 'wish harder' } }))).toThrow(/"wish harder"/);
    const rules: Rules = { ...defaultRules, esp: { ...defaultRules.esp, feedback_rules: [rule({ order: 0, if: { moon: 'full' } })] } };
    expect(() => replayFeedback([shot()], bag, rules)).toThrow(/"moon"/);
  });
});
