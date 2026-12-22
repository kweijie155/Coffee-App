import { describe, expect, it } from 'vitest';
import { normaliseTag, recommend } from './recommend';

describe('normaliseTag', () => {
  it.each([
    ['sourced', 'sourced'],
    ['sourced_direction', 'sourced_direction'],
    ['consensus_direction', 'consensus'],
    ['sourced_ratio', 'sourced'],
    ['sourced_concept_heuristic_values (expert review: +6 prior)', 'heuristic'],
    ['heuristic (Q10 1.5 for whole-bean degassing)', 'heuristic'],
    ['sourced_direction_heuristic_values', 'heuristic'],
    ['something new', 'heuristic'],
  ])('%s -> %s', (raw, want) => {
    expect(normaliseTag(raw)).toBe(want);
  });
});

describe('recommend', () => {
  const bean = { id: 'bag-1', roast_class: 'light' as const, roast_confidence: 0.5, process: 'natural' as const, days_off_roast: 10, days_room: 10 };

  it('flags uncalibrated until both anchors exist', () => {
    const now = new Date('2026-12-21T08:00:00Z');
    expect(recommend(bean, { filter_recipe_id: 'hoffmann_switch' }, now).uncalibrated).toBe(true);
    const calibrated = recommend(bean, { filter_recipe_id: 'hoffmann_switch', espresso_anchor: 1.8, filter_anchor: 9.0 }, now);
    expect(calibrated.uncalibrated).toBe(false);
  });
  it('keeps the raw tag next to the normalised one', () => {
    const rec = recommend(bean, { filter_recipe_id: 'hoffmann_switch' }, new Date());
    const baseline = rec.rule_trace.find((t) => t.rule_id === 'baseline_light');
    expect(baseline).toEqual({ rule_id: 'baseline_light', tag: 'consensus', tag_detail: 'consensus_direction' });
  });
  it('reports confidence, bean id and drops a missing target time', () => {
    const rec = recommend(bean, { filter_recipe_id: 'hoffmann_switch' }, new Date());
    expect(rec.confidence).toBe(0.5);
    expect(rec.bean_id).toBe('bag-1');
    expect('target_total' in rec.filter).toBe(false);
  });
});
