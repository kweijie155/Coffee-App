import { describe, expect, it } from 'vitest';
import { prepareBean } from './bean';
import { withRecipes } from './convert';
import { filterRecipe, foundGrind, normaliseFilterAnchor } from './filter';
import { defaultRules } from './rules';
import { v60Found } from './testRecipes';

const medium = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, process: 'washed', days_room: 10 });
const sw = { recipeId: 'hoffmann_switch' };

describe('filterRecipe', () => {
  it('Hoffmann Switch for a medium washed bean, uncalibrated: 9.0 + 5 steps', () => {
    const r = filterRecipe(medium, { recipeId: 'hoffmann_switch' });
    expect(r.grind_setting).toBe(9.5);
    expect(r.water_temp_c).toBe(94);
    expect(r.dose_g).toBe(15);
    expect(r.water_g).toBe(250);
    expect(r.uncalibrated).toBe(true);
    expect(r.rule_trace.map((t) => t.rule_id)).toContain('filter_brewer_hario_switch');
  });
  it('offsets from a calibrated filter anchor', () => {
    const r = filterRecipe(medium, { recipeId: 'hoffmann_switch', anchor: 8.6 });
    expect(r.grind_setting).toBe(9.1);
    expect(r.uncalibrated).toBe(false);
  });
  it('lowers water to the ceiling', () => {
    const veryLight = prepareBean({ roast_class: 'very_light', roast_confidence: 0.9, process: 'washed' });
    const fil = { ...defaultRules.fil, water_temp_modifiers_c: { ...defaultRules.fil.water_temp_modifiers_c, ceiling: 98 } };
    expect(filterRecipe(veryLight, sw, { ...defaultRules, fil }).water_temp_c).toBe(98);
  });
  it('never goes below the floor', () => {
    const dark = prepareBean({ roast_class: 'dark', roast_confidence: 0.9, process: 'experimental' });
    expect(filterRecipe(dark, { recipeId: 'hoffmann_switch' }).water_temp_c).toBe(88);
  });
  it('treats a null anchor as uncalibrated and a missing process as washed', () => {
    const bean = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, process: null });
    const r = filterRecipe(bean, { ...sw, anchor: null });
    expect(r.uncalibrated).toBe(true);
    expect([r.water_temp_c, r.grind_setting]).toEqual([94, 9.5]);
  });
  it('rounds to 0.05 on the dial', () => {
    // a medium washed bean
    expect(filterRecipe(medium, { ...sw, anchor: 8.63 }).grind_setting).toBe(9.15);
  });
  it.each([['honey', 9.6], ['wet_hulled', 9.7], ['natural', 9.7], ['experimental', 9.8]] as const)('%s grind', (process, grind) => {
    const bean = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, process });
    expect(filterRecipe(bean, sw).grind_setting).toBe(grind);
  });
  it('starts from another paper\'s anchor while this one has none, and stays uncalibrated', () => {
    const r = filterRecipe(medium, { ...sw, prior: 8.6 });
    expect(r).toMatchObject({ grind_setting: 9.1, anchor_setting: 8.6, uncalibrated: true });
    expect(r.rule_trace).toContainEqual({ rule_id: 'filter_other_paper', tag: defaultRules.fil.learning.other_paper.tag, effect: { anchor_setting: 8.6 } });
    const own = filterRecipe(medium, { ...sw, anchor: 8.8, prior: 8.6 });
    expect(own).toMatchObject({ grind_setting: 9.3, uncalibrated: false });
    expect(own.rule_trace.map((t) => t.rule_id)).not.toContain('filter_other_paper');
  });
  it('starts from K\'s own recipe for a coffee dialed in before, instead of the rules', () => {
    const plan = { dose_g: 16, water_g: 250, water_temp_c: 96, grind_setting: 9.05, steep_s: 165, technique: 'water_first' };
    const r = filterRecipe(medium, { ...sw, again: { plan, from: 'from your brew of 3 Dec' } });
    expect(r).toMatchObject({ ...plan, uncalibrated: true });
    expect(r.rule_trace).toEqual([
      { rule_id: 'filter_recipe_hoffmann_switch', tag: 'sourced', effect: { set_dose_g: 15, water_g: 250 } },
      { rule_id: 'filter_same_coffee', tag: 'learned: from your brew of 3 Dec', effect: { set_dose_g: 16, water_g: 250, set_temp_c: 96, grind_setting: 9.05 } },
      { rule_id: 'filter_rpm', tag: defaultRules.fil.rpm.tag, effect: { rpm: defaultRules.fil.rpm.default } },
    ]);
    expect(filterRecipe(medium, { ...sw, again: { plan, from: 'x' }, anchor: 8.6 }).uncalibrated).toBe(false);
  });
  it('traces every rule with its tag', () => {
    const bean = prepareBean({ roast_class: 'dark', roast_confidence: 0.9, process: 'natural', altitude_min: 2000, decaf: true });
    const r = filterRecipe(bean, sw);
    expect(r.water_temp_c).toBe(88);
    expect(r.rule_trace).toEqual([
      { rule_id: 'filter_recipe_hoffmann_switch', tag: 'sourced', effect: { set_dose_g: 15, water_g: 250 } },
      { rule_id: 'filter_temp_dark', tag: 'sourced_direction_heuristic_values', effect: { set_temp_c: 89 } },
      { rule_id: 'filter_temp_natural', tag: 'sourced_direction', effect: { temp_c: -1 } },
      { rule_id: 'filter_temp_decaf', tag: 'sourced_direction', effect: { temp_c: -3 } },
      { rule_id: 'filter_temp_limits', tag: 'sourced_direction', effect: { set_temp_c: 88 } }, // 89 - 1 - 3 = 85, below the floor
      { rule_id: 'filter_grind_dark', tag: 'heuristic', effect: { grind_steps: 5 } },
      { rule_id: 'filter_grind_natural', tag: 'heuristic', effect: { grind_steps: 2 } },
      { rule_id: 'filter_grind_altitude_high', tag: 'heuristic', effect: { grind_steps: -2 } },
      { rule_id: 'filter_brewer_hario_switch', tag: 'heuristic', effect: { grind_steps: 5 } },
      { rule_id: 'filter_rpm', tag: 'sourced', effect: { rpm: 850 } },
    ]);
  });
  it('has the total time of the Switch recipe', () => {
    expect(filterRecipe(medium, sw).target_total).toBe('3:15-4:15');
  });
  it('rejects an unknown recipe', () => {
    expect(() => filterRecipe(medium, { recipeId: 'nope' })).toThrow(/Unknown filter recipe/);
  });
});

it('never asks for a setting the grinder does not have', () => {
  const dark = prepareBean({ roast_class: 'dark', roast_confidence: 0.9, process: 'natural' });
  expect(filterRecipe(dark, { ...sw, anchor: 15.8 }).grind_setting).toBe(16);
  const light = prepareBean({ roast_class: 'very_light', roast_confidence: 0.9, process: 'washed' });
  expect(filterRecipe(light, { ...sw, anchor: 0.1 }).grind_setting).toBe(0);
});

describe('normaliseFilterAnchor', () => {
  it('takes this bag\'s offsets out, back to a medium washed coffee in a V60', () => {
    expect(normaliseFilterAnchor(9.5, medium, 'hoffmann_switch')).toBe(9);
    const natural = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'natural', altitude_min: 1000 });
    expect(normaliseFilterAnchor(9.4, natural, 'hoffmann_switch')).toBe(9.4 - 0.1 * (-5 + 2 + 2 + 5) );
  });
  it('gives the same bag its own setting back, whatever the coffee', () => {
    for (const roast_class of ['very_light', 'light', 'medium_light', 'medium', 'medium_dark', 'dark'] as const) {
      for (const process of ['washed', 'natural', 'honey', 'experimental', 'wet_hulled'] as const) {
        for (const altitude_min of [null, 800, 1500, 2100]) {
          const bean = prepareBean({ roast_class, roast_confidence: 0.9, process, altitude_min });
          const anchor = normaliseFilterAnchor(9.35, bean, 'hoffmann_switch');
          expect(filterRecipe(bean, { ...sw, anchor }).grind_setting).toBe(9.35);
        }
      }
    }
  });
});

describe('filterRecipe() with a recipe from elsewhere', () => {
  const rules = withRecipes([v60Found, { ...v60Found, id: 'words', grinder: '', grind: 'medium-coarse' }, { ...v60Found, id: 'cool', temp_c: null }]);
  const natural = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'natural', altitude_min: 1950, days_room: 10 });

  it('keeps its temperature, dose, water and time, and starts halfway between two grind settings', () => {
    const r = filterRecipe(medium, { recipeId: 'f1' }, rules);
    // The app's own V60 setting for this coffee is 9.0, theirs is 8.7 on this dial.
    expect(foundGrind(medium, 'f1', null, rules)).toEqual({ own: 9, theirs: 8.7 });
    expect(r).toMatchObject({ recipe_id: 'f1', dose_g: 15, water_g: 250, water_temp_c: 94, target_total: '2:45-3:15', grind_setting: 8.85, uncalibrated: true });
    expect(r.rule_trace).toContainEqual({ rule_id: 'recipe_temp', tag: 'sourced: Paper Boat Roasters', effect: { set_temp_c: 94 } });
    expect(r.rule_trace).toContainEqual({ rule_id: 'recipe_grind', tag: rules.conv.filter_grind.tag, effect: { grind_steps: -1.5 } });
    expect(r.rule_trace.map((t) => t.rule_id)).not.toContain('filter_temp_medium');
  });
  it('moves theirs with K\'s own anchor', () => {
    expect(foundGrind(medium, 'f1', 8.6, rules)).toEqual({ own: 8.6, theirs: 8.3 });
    expect(filterRecipe(medium, { recipeId: 'f1', anchor: 8.6 }, rules).grind_setting).toBe(8.45);
  });
  it('takes the same steps out of an anchor again', () => {
    const setting = filterRecipe(natural, { recipeId: 'f1', anchor: 8.6 }, rules).grind_setting;
    expect(normaliseFilterAnchor(setting, natural, 'f1', rules)).toBeCloseTo(8.6, 1);
  });
  it('goes by the word when there is no setting', () => {
    expect(foundGrind(medium, 'words', null, rules)).toBeNull();
    expect(filterRecipe(medium, { recipeId: 'words' }, rules).grind_setting).toBe(10); // as coarse as a batch brewer
  });
  it('leaves the water to the roast level when they say nothing about it', () => expect(filterRecipe(medium, { recipeId: 'cool' }, rules).water_temp_c).toBe(94));
  it('leaves the app\'s own recipes alone', () => {
    expect(filterRecipe(natural, sw, rules)).toEqual(filterRecipe(natural, sw));
    expect(foundGrind(medium, 'hoffmann_switch', null, rules)).toBeNull();
  });
});
