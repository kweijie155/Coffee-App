import { describe, expect, it } from 'vitest';
import { espressoFound, v60Found } from '../engine/testRecipes';
import { parseRecipes } from '../parser/recipe';
import { recipeText } from '../parser/recipeText';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import { buildLog, recipeFor } from './learning';
import { shareEntry, shareRecipe } from './share';

const names = { bean: bean(), roasters: logData().roasters };
const back = (text: string) => parseRecipes(text);

describe('a shot as text', () => {
  it('is plain enough to read', () => {
    expect(shareEntry(shot({ time_s: 28.5, grind_rpm: 1000 }), names)).toBe(`Kochere, Test Roaster
Light, washed, Ethiopia

Recipe: Espresso
For: this coffee
Why: Tasted balanced, 19 days after roasting.
Machine: Rocket Appartamento TCA, preset 3, hot flush
Coffee: 18 g
Out: 45 g
Temperature: 96 C
Grinder: Timemore Sculptor 064S
Grind: 1.55 at 1000 RPM
Time: 29 s`);
  });
  it('reads back as the same recipe', () => {
    expect(back(shareEntry(shot({ time_s: 28.5, grind_rpm: 1000 }), names))).toEqual([expect.objectContaining({
      kind: 'espresso', fit: 'this_coffee', dose_g: 18, out_g: 45, temp_c: 96, time_s: [29, 29], from_first_drip: false, grinder: 'Timemore Sculptor 064S', grind: '1.55 at 1000 RPM',
    })]);
    expect(back(shareEntry(shot({ timer_source: 'first_drip', time_s: 24 }), names))[0]).toMatchObject({ from_first_drip: true, time_s: [24, 24] });
  });
  it('has K\'s own notes, on one line', () => {
    const text = shareEntry(shot({ notes: 'Sweet and round.\nBest one so far.' }), names);
    expect(text).toMatch(/\nNotes: Sweet and round\. Best one so far\.$/);
    expect(back(text)[0].notes).toBe('Sweet and round. Best one so far.');
  });
  it('needs neither a roaster nor a name', () => {
    const text = shareEntry(shot(), { ...names, bean: bean({ coffee_name: '', roaster_id: null, origin_country: '' }) });
    expect(text.split('\n')[0]).toBe('Light, washed');
    expect(back(text)).toHaveLength(1);
  });
});

describe('a brew as text', () => {
  it('has the pours, and reads back', () => {
    const text = shareEntry(brew(), names);
    expect(text).toContain('Recipe: Filter\nFor: this coffee\nWhy: Tasted balanced, 19 days after roasting.\nBrewer: Hario V60 Switch 02\nCoffee: 15 g\nWater: 250 g\nTemperature: 96 C\nGrinder: Timemore Sculptor 064S\nGrind: 9.10 at 1100 RPM\nTime: 3:45');
    expect(text).toContain('\n2:15 Open the valve and let it drain');
    expect(text).not.toContain('\u00a0');
    const [read, ...more] = back(text);
    expect(more).toEqual([]);
    expect(read).toMatchObject({ kind: 'filter', dose_g: 15, out_g: 250, temp_c: 96, time_s: [225, 225], grind: '9.10 at 1100 RPM' });
    expect(read.steps.map((s) => s.at_s)).toEqual([0, 30, 120, 135]);
  });
  it('has K\'s own time for the valve, and no time when it wasn\'t timed', () => {
    const text = shareEntry(brew({ total_time_s: null, plan: { ...brew().plan, steep_s: 165 } }), names);
    expect(text).toContain('\n2:45 Open the valve');
    expect(text).not.toContain('Time:');
    expect(back(text)).toHaveLength(1);
  });
});

describe('a recipe card as text', () => {
  const log = buildLog(logData());
  const rec = recipeFor(log, bag(), bean(), new Date('2026-12-22T09:30:00')).rec;
  it('is what they wrote, for a recipe from elsewhere', () => {
    expect(shareRecipe(v60Found, 'filter', rec, names)).toBe(`Kochere, Test Roaster\nLight, washed, Ethiopia\n\n${recipeText(v60Found)}`);
    const any = { ...espressoFound, fit: 'method' as const };
    expect(shareRecipe(any, 'espresso', rec, names)).toBe(recipeText(any)); // it isn't about this coffee
  });
  it('is the app\'s own one with its numbers, both ways of brewing', () => {
    const [espresso] = back(shareRecipe(null, 'espresso', rec, names));
    expect(espresso).toMatchObject({ kind: 'espresso', dose_g: rec.espresso.dose_g, out_g: rec.espresso.yield_g, time_s: rec.espresso.time_window_s.map(Math.round), why: 'A starting point, worked out for this coffee.' });
    const [filter] = back(shareRecipe(null, 'filter', rec, names));
    expect(filter).toMatchObject({ kind: 'filter', dose_g: rec.filter.dose_g, out_g: rec.filter.water_g, temp_c: rec.filter.water_temp_c });
    expect(filter.steps.length).toBeGreaterThan(2);
  });
});
