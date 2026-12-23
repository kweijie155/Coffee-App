// Checks each entry of filter_rules.json that TypeScript can't (see rules.ts).
import { describe, expect, it } from 'vitest';
import { defaultRules } from './rules';

const { fil, gear } = defaultRules;

describe('filter_rules.json', () => {
  it('has a different order for every feedback rule, and an explanation', () => {
    const orders = fil.feedback_rules.map((r) => r.order);
    expect(new Set(orders).size).toBe(orders.length);
    for (const r of fil.feedback_rules) expect([typeof r.order, r.explain.endsWith('.')], r.id).toEqual(['number', true]);
  });
  it('explains every next step of a rule in its own words', () => {
    for (const r of fil.feedback_rules) {
      const why = [r.explain, ...(r.explain_next ?? [])];
      expect(why.length - 1, r.id).toBe([r.then.next_if_still ?? []].flat().length);
      expect(new Set(why).size, r.id).toBe(why.length);
      expect(why.every((x) => x.endsWith('.')), r.id).toBe(true);
    }
  });
  it('tries past_peak before drying, which would always win otherwise', () => {
    const order = (id: string) => fil.feedback_rules.find((r) => r.id === id)!.order;
    expect(order('past_peak')).toBeLessThan(order('drying'));
    expect(order('dialed')).toBeLessThan(order('natural_stall')); // taste decides
  });
  it('gives every Switch step a time, in order, that agrees with its label', () => {
    const steps = fil.recipes.find((r) => r.id === 'hoffmann_switch')!.steps!;
    const at = steps.map((s) => s.at_s!);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const s of steps) {
      const clock = s.t.match(/^(\d):(\d\d)$/);
      if (clock) expect(Number(clock[1]) * 60 + Number(clock[2]), s.t).toBe(s.at_s);
      else expect(s.at_s, s.t).toBe(fil.pouring.bloom_s[0]);
    }
  });
  it('sets the Switch\'s total time from the valve and the drawdown', () => {
    const r = fil.recipes.find((x) => x.id === 'hoffmann_switch')!;
    const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    expect(r.target_total).toBe(r.drawdown_s!.map((s) => clock(r.steps!.at(-1)!.at_s! + s)).join('-'));
  });
  it('knows K\'s brewer and paper', () => {
    expect(fil.papers.relative_total_time_vs_hario_tabbed[gear.filter_brewer.paper]).toBe(1);
    expect(gear.grinder.brewer_offsets_steps_from_filter_anchor[gear.filter_brewer.id]).toBeTypeOf('number');
  });
});
