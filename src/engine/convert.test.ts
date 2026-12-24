import { describe, expect, it } from 'vitest';
import { espressoSource, filterRule, grindWords, onDial } from './convert';
import { defaultRules } from './rules';
import { espressoFound as recipe, hybridFound, pour, switchFound as sw, v60Found as v60 } from './testRecipes';
import type { FoundRecipe } from './types';

describe('onDial', () => {
  const at = (grinder: string, grind: string) => onDial(grinder, grind)?.setting;

  it('puts a Comandante setting on the 064S dial', () =>
    expect(onDial('Comandante C40', '24 clicks')).toEqual({ grinder: 'Comandante C40', theirs: 24, ends: ['15', '25'], unit: 'clicks', place: 0.9, setting: 8.7 }));
  it('writes the ends of their range the way they write their setting', () => {
    const ends = (grinder: string, grind: string) => onDial(grinder, grind)?.ends;
    expect(ends('1Zpresso J-Ultra', '2.2.0')).toEqual(['1.6.3', '2.8.4']);
    expect(ends('1Zpresso K-Ultra', '7.5')).toEqual(['5.3', '9.2']);
    expect(ends('1Zpresso K-Ultra', '0.7.5')).toEqual(['0.5.3', '0.9.2']);
    expect(ends('1Zpresso JX-Pro', '2.4.2')).toEqual(['2.2.0', '3.8.1']);
    expect(ends('1Zpresso JX-Pro', '98 clicks')).toEqual(['88', '153']);
    expect(ends('KINGrinder K6', '1.30')).toEqual(['0.48', '1.22']);
    // The Ode has two marks between its numbers
    expect(ends('Fellow Ode Gen 2', '4.1')).toEqual(['2.2', '5.2']);
    expect(ends('Fellow Ode Gen 2', '4')).toEqual(['2.2', '5.2']);
    expect(ends('Timemore 064S', '8.5')).toEqual(['3.3', '9.3']);
    expect(ends('', '600 microns')).toEqual(['400', '700']);
  });
  it('leaves a setting of the same grinder as it is', () => expect(at('Timemore Sculptor 064S', '8.5')).toBe(8.5));
  it('takes the middle of a range', () => expect(at('Comandante', '22-26 clicks')).toBe(8.7));

  it('knows rotations, numbers and ticks', () => {
    expect(at('1Zpresso J-Ultra', '2.2.0')).toBe(6.1);
    expect(at('1Zpresso J-Ultra', '2.2')).toBe(6.1); // 2 rotations and 2 numbers
    expect(at('1Zpresso J-Ultra', '2 rotations and 20 clicks')).toBe(6.1);
    expect(at('1Zpresso K-Ultra', '7.5')).toBe(6.7); // number 7, tick 5
    expect(at('1Zpresso K-Ultra', '0.7.5')).toBe(6.7);
    expect(at('1Zpresso JX-Pro', '2.4.2')).toBe(4.2);
    expect(at('KINGrinder K6', '90 clicks')).toBe(10.7);
    expect(at('KINGrinder K6', '1.30')).toBe(10.7);
    expect(at('Fellow Ode Gen 2', '5.1')).toBe(8.6); // a third above 5
    expect(at('Fellow Ode Gen 2', '4.5')).toBe(7); // there is no fifth mark, so this is a half
  });

  it('tells grinders with nearly the same name apart', () => {
    expect(onDial('Timemore Sculptor 064', '4')?.grinder).toBe('Timemore Sculptor 064');
    expect(onDial('timemore 078s', '6')?.grinder).toBe('Timemore Sculptor 078S');
    expect(onDial('Ode Gen 1', '2')?.grinder).toBe('Fellow Ode Gen 1');
    expect(onDial('Mahlkonig EK43S', '9')?.grinder).toBe('Mahlkönig EK43 S');
    expect(onDial('Mahlkönig EK 43', '9')?.grinder).toBe('Mahlkönig EK43');
  });

  it('finds the grinder in the setting, and never reads its name as a number', () => {
    expect(at('', '24 clicks on a Comandante C40 MK4')).toBe(8.7);
    expect(at('C40', 'C40: 24')).toBe(8.7);
    expect(at('Fellow Ode Gen 2', 'Ode Gen 2 at 5 (medium-fine, 1400 rpm)')).toBe(8);
  });

  it('reads a size in microns, whatever the grinder', () => {
    expect(onDial('', 'about 600 microns')).toMatchObject({ grinder: 'microns', setting: 7.3 });
    expect(at('Mystery 3000', '700µm')).toBe(9.3);
  });

  it('says nothing about what it does not know', () => {
    expect(onDial('Mystery 3000', '12')).toBeNull();
    expect(onDial('Comandante C40', 'medium-fine')).toBeNull();
    expect(onDial('Timemore C3 ESP', '14')).toBeNull(); // another dial than the C3
    expect(onDial('', '')).toBeNull();
  });
  it('says nothing about a setting for another drink', () => {
    expect(onDial('Comandante C40', '3 clicks')).toBeNull();
    expect(onDial('Comandante C40', '40 clicks')).toBeNull();
  });

  it('has a source and a range that goes up for every grinder', () => {
    for (const g of defaultRules.conv.grinders) {
      expect(g.source, g.name).toMatch(/^https:/);
      expect(g.v60[1], g.name).toBeGreaterThan(g.v60[0]);
    }
  });
});

describe('grindWords', () => {
  it('knows how coarse a word is', () => {
    expect(grindWords('Medium-fine, like table salt')).toBe('v60_1cup');
    expect(grindWords('medium')).toBe('hario_switch');
    expect(grindWords('Medium to coarse')).toBe('batch_brewer');
    expect(grindWords('coarse, like sea salt')).toBe('kasuya_4_6');
    expect(grindWords('24 clicks')).toBeNull();
  });
  it('names offsets the grinder has', () => {
    for (const { offset_as } of defaultRules.conv.grind_words) expect(typeof defaultRules.gear.grinder.brewer_offsets_steps_from_filter_anchor[offset_as]).toBe('number');
  });
});

describe('espressoSource', () => {
  it('keeps the ratio, the temperature and the time of an espresso', () =>
    expect(espressoSource({ ...recipe, time_s: [28, 32] })).toEqual({ by: 'Paper Boat Roasters', dose_g: 18, ratio: 2.33, temp_c: 93, window_shift_s: 0, grind_steps: 0 }));
  it('takes a ratio on its own', () => expect(espressoSource({ ...recipe, dose_g: null, out_g: null, ratio: 2.5 })).toMatchObject({ dose_g: null, ratio: 2.5 }));
  it('leaves out what the recipe leaves out', () =>
    expect(espressoSource({ ...recipe, out_g: null, temp_c: null })).toMatchObject({ dose_g: 18, ratio: null, temp_c: null, window_shift_s: 0, grind_steps: 0 }));
  it('keeps the ratio within what the app works with', () => {
    expect(espressoSource({ ...recipe, out_g: 18 }).ratio).toBe(1.5);
    expect(espressoSource({ ...recipe, out_g: 90 }).ratio).toBe(3.2);
  });
  it('moves the time by 5 s at most, and grinds finer for a longer shot', () => {
    const slow = espressoSource({ ...recipe, time_s: [45, 50] });
    expect(slow.window_shift_s).toBe(5);
    expect(slow.grind_steps).toBeLessThan(-1);
    const quick = espressoSource({ ...recipe, time_s: [18, 20] });
    expect(quick.window_shift_s).toBe(-5);
    expect(quick.grind_steps).toBeGreaterThan(1);
  });
  it('adds the wait for the first drip when they count from it', () =>
    expect(espressoSource({ ...recipe, time_s: [22, 24], from_first_drip: true })).toMatchObject({ window_shift_s: 0 }));
});

describe('filterRule', () => {
  const steps = (r: FoundRecipe) => filterRule(r).steps!.map((s) => [s.at_s, s.to_g ?? null, s.valve ?? null]);

  it('brews a V60 recipe with the valve open', () => {
    const rule = filterRule(v60);
    expect(rule).toMatchObject({ id: 'f1', brewer: 'hario_switch', dose_g: 15, water_g: 250, target_total: '2:45-3:15', tag: 'sourced: Paper Boat Roasters' });
    expect(rule.found).toEqual({ temp_c: 94, offset_as: 'v60_1cup', on_dial: 8.7, method: 'theirs', kind: 'cone', asked_g: 250 });
    expect(steps(v60)).toEqual([[0, 45, null], [45, 150, null], [80, 250, null], [110, null, null]]);
    expect(rule.steps![0].say).toBe('Pour to {g} and swirl');
    expect(rule.prepare!.text).toContain('Leave the valve open');
  });

  it('starts the clock with the first step, whenever they do', () => {
    const late = { ...v60, steps: [pour(10, 45, 'Pour to {g}'), pour(45, 150, 'Pour to {g}'), pour(80, 250, 'Pour to {g}')] };
    expect(filterRule(late).steps!.map((s) => [s.t, s.at_s])).toEqual([['0:00', 0], ['0:45', 45], ['1:20', 80]]);
  });
  it('gives one total time some room either side', () => expect(filterRule({ ...v60, time_s: [180, 180] }).target_total).toBe('2:40-3:20'));
  it('works a total time out from the last pour when they give none', () => expect(filterRule({ ...v60, time_s: null }).target_total).toBe('2:05-3:05'));

  it('keeps the valve steps of a Switch recipe', () => {
    const rule = filterRule(sw);
    expect(rule).toMatchObject({ dose_g: 15, water_g: 250, target_total: '3:10-3:50', found: { offset_as: 'hario_switch', on_dial: null } });
    expect(steps(sw)).toEqual([[0, 50, 'closed'], [30, 250, null], [150, null, 'open']]);
    // A longer steep moves the valve step along, and no other.
    expect(rule.steps!.map((s) => s.with_valve ?? false)).toEqual([false, false, true]);
    expect(rule.prepare!.text).toContain('Close the valve');
  });
  it('makes a Switch recipe small enough for the closed cone', () => {
    const big = { ...sw, dose_g: 20, out_g: 320, steps: [pour(0, 60, 'Pour to {g}', 'closed'), pour(30, 320, 'Pour to {g}'), pour(150, null, 'Open the valve', 'open')] };
    expect(filterRule(big)).toMatchObject({ dose_g: 15.5, water_g: 250 });
    expect(steps(big).map((s) => s[1])).toEqual([45, 250, null]);
  });
  it('only counts the water that stands behind the closed valve', () => {
    expect(filterRule(hybridFound)).toMatchObject({ dose_g: 20, water_g: 280 });
    expect(filterRule(hybridFound).steps!.map((s) => s.with_valve ?? false)).toEqual([false, false, false, true]);
  });
  it('scales a recipe down that is too big for the cone', () =>
    expect(filterRule({ ...v60, dose_g: 60, out_g: 1000, steps: [pour(0, 120, 'Pour to {g}'), pour(45, 1000, 'Pour to {g}')] })).toMatchObject({ dose_g: 30, water_g: 500, found: { offset_as: 'v60_ultimate_30g' } }));

  it('uses the app\'s own V60 pours when they give none, at their size', () => {
    const rule = filterRule({ ...v60, dose_g: 20, out_g: 320, steps: [] });
    expect(rule).toMatchObject({ dose_g: 20, water_g: 320, target_total: '2:45-3:15', found: { method: 'hoffmann_1cup_v60' } });
    expect(rule.steps!.map((s) => s.to_g ?? null)).toEqual([65, null, 130, 190, 255, 320, null]);
    expect(rule.steps!.every((s) => s.at_s !== undefined && s.say !== undefined && s.valve === undefined)).toBe(true);
  });
  it('uses them too when the pours don\'t add up to the water', () => expect(filterRule({ ...v60, steps: [pour(0, 45, 'Pour to {g}')] }).found!.method).toBe('hoffmann_1cup_v60'));
  it('takes pours that go past the water at their word', () => expect(filterRule({ ...v60, out_g: 240 })).toMatchObject({ water_g: 250, dose_g: 15 }));

  it('brews another method\'s ratio and temperature as the app\'s own Switch recipe', () => {
    const rule = filterRule({ ...v60, gear: 'AeroPress', dose_g: 14, out_g: 200, temp_c: 90, steps: [pour(0, 200, 'Pour to {g}'), pour(90, null, 'Press')] });
    expect(rule).toMatchObject({ dose_g: 17.5, water_g: 250, target_total: '3:15-4:15', found: { temp_c: 90, offset_as: 'hario_switch', on_dial: null, method: 'hoffmann_switch' } });
    expect(rule.steps!.map((s) => s.valve ?? null)).toEqual(['closed', null, null, 'open']);
  });
  it('does the same for a Switch recipe that does not say when the valve opens', () =>
    expect(filterRule({ ...sw, dose_g: 16, out_g: 240, steps: [], grinder: 'C40', grind: '26 clicks' })).toMatchObject({ dose_g: 16, water_g: 240, target_total: '3:15-4:15', found: { on_dial: 9.9, method: 'hoffmann_switch' } }));

  it('works with half a recipe', () => {
    const bare = { ...v60, steps: [], time_s: null, grinder: '', grind: '', gear: '' };
    expect(filterRule({ ...bare, dose_g: 15, out_g: null, ratio: 16 })).toMatchObject({ dose_g: 15, water_g: 240 });
    expect(filterRule({ ...bare, dose_g: null, out_g: null, ratio: 16 })).toMatchObject({ dose_g: 15.5, water_g: 250 });
    expect(filterRule({ ...bare, dose_g: null, out_g: 300, ratio: null })).toMatchObject({ dose_g: 18, water_g: 300 });
    expect(filterRule({ ...bare, dose_g: null, out_g: null, ratio: null, temp_c: 92 })).toMatchObject({ dose_g: 15, water_g: 250, found: { temp_c: 92 } });
  });
  it('lets words choose the grind when there is no setting', () => {
    expect(filterRule({ ...v60, grinder: '', grind: 'coarse' }).found).toMatchObject({ offset_as: 'kasuya_4_6', on_dial: null });
    expect(filterRule({ ...v60, grinder: '', grind: '' }).found).toMatchObject({ offset_as: 'v60_1cup', on_dial: null });
  });
  it('calls a recipe without a name something', () => expect(filterRule({ ...v60, by: '' })).toMatchObject({ name: 'A recipe you added', tag: 'sourced: a recipe you added' }));

  it('has a template and an offset for every brewer in the rules', () => {
    const { conv, fil, gear } = defaultRules;
    for (const b of conv.brewers) expect(fil.recipes.find((r) => r.id === b.without_pours)?.steps?.every((s) => s.at_s !== undefined && s.say), b.kind).toBe(true);
    for (const name of [conv.valve_open.offset_as, conv.valve_open.large_offset_as, conv.valve_closed.offset_as]) expect(typeof gear.grinder.brewer_offsets_steps_from_filter_anchor[name], name).toBe('number');
  });
});
