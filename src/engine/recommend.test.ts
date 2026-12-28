import { describe, expect, it } from 'vitest';
import glossary from '../../docs/knowledge-bank/data/bean_glossary.json';
import { prepareBean } from './bean';
import { espresso } from './espresso';
import { filterRecipe } from './filter';
import { nextMoves, normaliseTag, recommend, type TraceTag } from './recommend';
import { defaultRules, type Rules } from './rules';
import type { AnchorContext, BeanInput, TraceEntry } from './types';

// Every distinct tag in the four data files, and what the app shows for it.
// A tag that is new to the JSON fails the test below until it is added here,
// so someone decides what it may claim.
const DATA_TAGS: Record<string, TraceTag> = {
  'coin sourced: Barista Hustle; doses heuristic': 'heuristic',
  consensus: 'consensus',
  'consensus; heuristic size': 'heuristic',
  'consensus; heuristic for medium_light and medium_dark': 'heuristic',
  'consensus; heuristic step sizes': 'heuristic',
  consensus_direction: 'heuristic',
  heuristic: 'heuristic',
  'heuristic (Q10 1.5 for whole-bean degassing, Labuza 2001 via SCA review)': 'heuristic',
  'heuristic except milk temperature': 'heuristic',
  'heuristic, adapted from Barista Hustle': 'heuristic',
  'heuristic, direction from Rao 2024': 'heuristic',
  'heuristic, within sourced ranges (CoffeeGeek, Blue Bottle)': 'heuristic',
  'heuristic; preset change sourced: Whole Latte Love, Seattle Coffee Gear': 'heuristic',
  sourced: 'sourced',
  'sourced (Sample Coffee); fridge rule heuristic': 'heuristic',
  'sourced intervals, heuristic default': 'heuristic',
  'sourced ranges, heuristic rule': 'heuristic',
  'sourced technique (home-barista HX guide, WLL); TCA magnitudes heuristic': 'heuristic',
  'sourced, secondary transcription': 'sourced',
  'sourced: Barista Hustle': 'sourced',
  'sourced: Clive': 'sourced',
  'sourced: Clive, Rao': 'sourced',
  'sourced: Hario UK Switch guide': 'sourced',
  'sourced: Rao 2019': 'sourced',
  'sourced: Rao 2024': 'sourced',
  'sourced: Rao; r/Coffee advice; heuristic next step': 'heuristic',
  'sourced: SCA 25 Magazine': 'sourced',
  'sourced: Square Mile Switch guide': 'sourced',
  'sourced: Vibrant paper test (paper); heuristic (burrs)': 'heuristic',
  'sourced: Whole Latte Love': 'sourced',
  sourced_anecdote_heuristic: 'heuristic',
  sourced_chart_values: 'heuristic',
  'sourced_concept_heuristic_values (expert review: +6 prior)': 'heuristic',
  sourced_direction: 'sourced_direction',
  'sourced_direction: Barista Hustle; heuristic step sizes': 'heuristic',
  'sourced_direction: Hario UK Switch guide (30 s longer); heuristic order and sizes': 'heuristic',
  'sourced_direction: Hario UK Switch guide; heuristic limit': 'heuristic',
  'sourced_direction: Hario UK, Square Mile, Hoffmann; heuristic step sizes': 'heuristic',
  'sourced_direction: Hario UK, Square Mile; heuristic step sizes': 'heuristic',
  'sourced_direction: Rao (see 04)': 'sourced_direction',
  'sourced_direction: Rao 2024; heuristic step size': 'heuristic',
  'sourced_direction: Rao; heuristic step sizes': 'heuristic',
  'sourced_direction: Square Mile, Hoffmann; heuristic step sizes': 'heuristic',
  'sourced_direction: Square Mile, Kasuya; heuristic size': 'heuristic',
  'sourced_direction: Square Mile; heuristic rounding': 'heuristic',
  'sourced_direction: Square Mile; heuristic size': 'heuristic',
  sourced_direction_heuristic_values: 'heuristic',
  sourced_mapping_low_confidence: 'heuristic',
  sourced_ratio: 'heuristic',
  sourced_single_test: 'heuristic',
};

// Every "tag" string in a JSON value, at any depth.
function tagsIn(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, v]) =>
    key === 'tag' && typeof v === 'string' ? [v] : tagsIn(v),
  );
}

describe('normaliseTag', () => {
  it('never overstates a tag from the data files', () => {
    const { esp, fil, gear, tasting } = defaultRules;
    const found = new Set([esp, fil, gear, tasting, glossary].flatMap(tagsIn));
    const shown = Object.fromEntries([...found].map((tag) => [tag, normaliseTag(tag)]));
    expect(shown).toEqual(DATA_TAGS);
  });
  // Tags the data files don't hold: M5 adds the learned ones.
  it.each([
    ['learned', 'learned'],
    ['learned (from 6 shots of this bag)', 'learned'],
    ['learned_guess', 'heuristic'],
    ['something new', 'heuristic'],
    ['', 'heuristic'],
  ])('"%s" -> %s', (raw, want) => {
    expect(normaliseTag(raw)).toBe(want);
  });
});

describe('recommend', () => {
  const bean: BeanInput = { id: 'bag-1', roast_class: 'light', roast_confidence: 0.5, process: 'natural', days_off_roast: 10, days_room: 10 };
  const now = new Date('2026-12-21T08:00:00Z');

  it.each([
    { anchors: 'both', espresso_anchor: 2.4, filter_anchor: 8.3, esp: false, fil: false, either: false },
    { anchors: 'espresso only', espresso_anchor: 2.4, filter_anchor: null, esp: false, fil: true, either: true },
    { anchors: 'filter only', espresso_anchor: null, filter_anchor: 8.3, esp: true, fil: false, either: true },
    { anchors: 'neither', espresso_anchor: null, filter_anchor: null, esp: true, fil: true, either: true },
  ])('uncalibrated flags with anchors: $anchors', ({ espresso_anchor, filter_anchor, esp, fil, either }) => {
    const rec = recommend(bean, { filter_recipe_id: 'hoffmann_switch', espresso_anchor, filter_anchor }, now);
    expect(rec.espresso.uncalibrated).toBe(esp);
    expect(rec.filter.uncalibrated).toBe(fil);
    expect(rec.uncalibrated).toBe(either);
  });

  it('passes the bag, the profile and the rules through to both recipes', () => {
    // Nothing here is a default, so anything dropped or swapped changes a value.
    const fresh: BeanInput = { id: 'bag-2', roast_class: 'light', roast_confidence: 0.6, process: 'natural', altitude_min: 1900, days_off_roast: 4, days_room: 2 };
    const anchorContext: AnchorContext = { roast_class: 'medium_dark', process: 'honey', altitude_band: 'low', decaf: false, species: ['arabica'], frozen: false, effective_age_days: 30, roast_confidence: 0.7 };
    // One change each for prepareBean (climate_q10), espresso (yield tolerance) and filterRecipe (rpm).
    const { esp, fil, gear } = defaultRules;
    const rules: Rules = {
      esp: { ...esp, aging_model: { ...esp.aging_model, climate_q10: 2 }, yield_tolerance_g: { ...esp.yield_tolerance_g, value: 3 } },
      fil: { ...fil, rpm: { ...fil.rpm, default: 820 } },
      gear,
      tasting: defaultRules.tasting,
      conv: defaultRules.conv,
      lib: defaultRules.lib,
    };

    const rec = recommend(
      fresh,
      { espresso_anchor: 2.4, anchor_context: anchorContext, filter_anchor: 8.3, filter_recipe_id: 'hoffmann_1cup_v60', basket_rated_g: 20, chirp_point: 0.5, espresso_rpm: 900, feed_method: 'dump' },
      now,
      rules,
    );

    const prepared = prepareBean(fresh, rules);
    const { rule_trace: espTrace, ...espRecipe } = espresso(prepared, { anchor: 2.4, anchorContext, basketRatedG: 20, chirpPoint: 0.5 }, rules);
    const { rule_trace: filTrace, ...filRecipe } = filterRecipe(prepared, { recipeId: 'hoffmann_1cup_v60', anchor: 8.3 }, rules);
    expect(rec.espresso).toEqual({ ...espRecipe, grind_rpm: 900, feed_method: 'dump', ...nextMoves(espRecipe.time_window_s, rules) });
    expect(rec.filter).toEqual(filRecipe);

    // One merged trace, which splits back into each recipe's own.
    const traceOf = (recipe: string) =>
      rec.rule_trace.filter((t) => t.recipe === recipe).map((t) => ({ rule_id: t.rule_id, tag: t.tag_detail }));
    const bare = (trace: TraceEntry[]) => trace.map(({ rule_id, tag }) => ({ rule_id, tag }));
    expect(traceOf('espresso')).toEqual(bare(espTrace));
    expect(traceOf('filter')).toEqual(bare(filTrace));
    expect(rec.rule_trace).toHaveLength(espTrace.length + filTrace.length);

    expect(rec.bean_id).toBe('bag-2');
    expect(rec.created_at).toBe('2026-12-21T08:00:00.000Z');
    expect(rec.days_off_roast).toBe(4);
    expect(rec.rest_warning).toBe('2 days of rest, not counting the freezer; minimum 7 for this roast as espresso');
    expect(rec.confidence).toBe(0.6);
    expect(rec.filter.target_total).toBe('3:00');
  });

  it('shows the normalised tag and keeps the raw one as detail', () => {
    const rec = recommend(bean, { filter_recipe_id: 'hoffmann_switch' }, now);
    const baseline = rec.rule_trace.find((t) => t.rule_id === 'baseline_light');
    expect(baseline).toEqual({ recipe: 'espresso', rule_id: 'baseline_light', tag: 'heuristic', tag_detail: 'consensus_direction', effect: 'ratio 1:2.5, 95 °C, grind 2 steps finer' });
  });

  it('describes what every rule did, in plain words', () => {
    const aged: BeanInput = { roast_class: 'light', roast_confidence: 0.9, process: 'experimental', altitude_min: 1950, decaf: true, days_off_roast: 60, days_room: 60 };
    const rec = recommend(aged, { filter_recipe_id: 'hoffmann_switch' }, now);
    for (const t of rec.rule_trace) expect(t.effect, t.rule_id).not.toBe('');
    const effect = (id: string) => rec.rule_trace.find((t) => t.rule_id === id)?.effect;
    expect(effect('overlap_damping')).toMatch(/altitude counts for 50%/);
    expect(effect('dose_rules')).toBe('dose 19 g');
    expect(effect('time_window_model')).toMatch(/^time [\d.]+-[\d.]+ s$/);
    expect(effect('aging_model')).toMatch(/^dose \+0.5 g, grind [\d.]+ steps finer$/);
  });

  it('says which way to move, with sizes from the feedback rules', () => {
    const rec = recommend(bean, { filter_recipe_id: 'hoffmann_switch' }, now);
    const [lo, hi] = rec.espresso.time_window_s;
    expect(rec.espresso.if_fast).toBe(`Faster than ${lo} s and sour: grind 1-6 steps finer.`);
    expect(rec.espresso.if_slow).toBe(`Slower than ${hi} s and bitter: grind 1-6 steps coarser.`);
    expect(rec.espresso.grind_rpm).toBeNull(); // no sourced default
    expect(rec.espresso.feed_method).toBe('slow');
  });

  it('copes with details it does not have', () => {
    const recipes = defaultRules.fil.recipes.map((r) => ({ ...r, target_total: undefined }));
    const rules: Rules = { ...defaultRules, fil: { ...defaultRules.fil, recipes } };
    const rec = recommend({ roast_class: 'light', roast_confidence: 0.5 }, { filter_recipe_id: 'hoffmann_switch' }, now, rules);
    expect('bean_id' in rec).toBe(false);
    expect('target_total' in rec.filter).toBe(false);
    expect(rec.days_off_roast).toBeNull();
    expect(rec.rest_warning).toBeNull();
  });
});
