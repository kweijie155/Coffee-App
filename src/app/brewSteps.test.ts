import { describe, expect, it } from 'vitest';
import { defaultRules, withRecipes } from '../engine';
import { hybridFound, pour, v60Found } from '../engine/testRecipes';
import { brewMoment, brewStart, brewSteps, type BrewMoment } from './brewSteps';

const steps = brewSteps('hoffmann_switch');
const at = (elapsed: number) => brewMoment(steps, [195, 255], elapsed);

describe('the steps of a recipe', () => {
  it('say what to do in plain words, with the water from the recipe', () => {
    expect(steps).toEqual([
      { at_s: 0, say: 'Pour 30-45\u00a0g, then swirl until it is all wet', valve: 'closed', g: '30-45\u00a0g', water: 0.18 },
      { at_s: 30, say: 'Pour the rest slowly, up to 250\u00a0g', valve: 'closed', g: '250\u00a0g', water: 1 },
      { at_s: 120, say: 'Stir gently, both ways', valve: 'closed', g: '', water: 1 },
      { at_s: 135, say: 'Open the valve and let it drain', valve: 'open', g: '', water: 1 },
    ]);
  });
  it('stir and open the valve later in a brew that steeps for longer', () => {
    const longer = brewSteps('hoffmann_switch', { steep_s: 165 });
    expect(longer.map((s) => s.at_s)).toEqual([0, 30, 150, 165]);
    expect(longer.map((s) => s.say)).toEqual(steps.map((s) => s.say));
  });
  it('pour up to the water in the plan', () => {
    expect(brewSteps('hoffmann_switch', { water_g: 240 })[1]).toMatchObject({ say: 'Pour the rest slowly, up to 240\u00a0g', g: '240\u00a0g', water: 1 });
  });
  it('start with the coffee when the water goes in first', () => {
    expect(brewSteps('hoffmann_switch', { technique: 'water_first' })).toEqual([
      { at_s: 0, say: 'Add the coffee and stir until it is all wet', valve: 'closed', g: '', water: 1 },
      steps[2],
      steps[3],
    ]);
  });
  it('are not there for a recipe without times', () => expect(brewSteps('rao_v60')).toEqual([]));
  it('start in order, from the first pour', () => {
    const times = defaultRules.fil.recipes.find((r) => r.id === 'hoffmann_switch')!.steps!.map((s) => s.at_s!);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBe(0);
  });
});

describe('getting ready', () => {
  it('says what to do before the clock starts, and when to start it', () => {
    const usual = brewStart('hoffmann_switch', { water_g: 250 });
    expect(usual.prepare).toMatch(/^Rinse the paper .* add the coffee, shake it level/);
    expect(usual.check).toBe('Paper rinsed, valve closed, coffee in, scale at zero.');
    expect(usual).toMatchObject({ ready: 'Tap as you start to pour', button: 'Start pouring', brewer: { coffee: true, water: 0 } });
    expect(usual.brewer.lines.map((l) => l.g)).toEqual(['30-45\u00a0g', '250\u00a0g']);
  });
  it('puts the water in first when the brew is made that way', () => {
    const first = brewStart('hoffmann_switch', { water_g: 240, technique: 'water_first' });
    expect(first.prepare).toMatch(/pour in 240\u00a0g of water/);
    expect(first.prepare).not.toMatch(/add the coffee/);
    expect(first.check).toBe('Paper rinsed, valve closed, 240\u00a0g of water in.');
    expect(first).toMatchObject({ ready: 'Tap as you add the coffee', button: 'Add the coffee', brewer: { coffee: false, water: 1, lines: [{ g: '240\u00a0g', water: 1 }] } });
  });
  it('has nothing to prepare for a recipe that says nothing about it', () => {
    expect(brewStart('hoffmann_1cup_v60', { water_g: 250 })).toMatchObject({ prepare: null, check: null });
  });
});

describe('a moment in the brew', () => {
  it.each<[number, Partial<BrewMoment>]>([
    [0, { step: steps[0], next: steps[1], next_in_s: 30, phase: 'steep' }],
    [29.9, { step: steps[0], next_in_s: 1 }],
    [30, { step: steps[1], next: steps[2], next_in_s: 90, phase: 'steep' }],
    [134, { step: steps[2], next: steps[3], next_in_s: 1, phase: 'steep' }],
    [135, { step: steps[3], next: null, next_in_s: null, phase: 'drain' }],
    [194.9, { phase: 'drain' }],
    [195, { step: steps[3], phase: 'inside' }],
    [255, { phase: 'inside' }],
    [255.1, { phase: 'late' }],
  ])('%s s in', (elapsed, want) => expect(at(elapsed)).toMatchObject(want));
  it('fills up to the line of each step, then drains', () => {
    expect([0, 29, 30, 134.99, 135, 195, 255, 300].map((t) => Math.round(at(t).water * 100))).toEqual([18, 18, 100, 100, 100, 50, 0, 0]);
  });
  it('collects in the server what has drained', () => {
    expect([0, 29, 30, 134.99, 135, 195, 255, 300].map((t) => Math.round(at(t).served * 100))).toEqual([0, 0, 0, 0, 0, 50, 100, 100]);
  });
  it('stirs before the valve opens, and for as long when the coffee goes in last', () => {
    const stirs = (list: typeof steps) => [0, 14, 15, 119, 120, 134, 135].map((t) => brewMoment(list, [195, 255], t).hand === 'stir');
    expect(stirs(steps)).toEqual([false, false, false, false, true, true, false]);
    expect(stirs(brewSteps('hoffmann_switch', { technique: 'water_first' }))).toEqual([true, true, false, false, true, true, false]);
  });
  it('swirls after a pour that asks for it, once the water is in', () => {
    expect([0, 5.9, 6, 20, 21, 30, 36].map((t) => brewMoment(steps, [195, 255], t, 6).hand)).toEqual([null, null, 'swirl', 'swirl', null, null, null]);
  });
  it('lets the coffee swell once the first water is in, until the next pour', () => {
    const swells = (list: typeof steps) => [0, 5.9, 6, 29.9, 30, 140].map((t) => brewMoment(list, [195, 255], t, 6).blooms);
    expect(swells(steps)).toEqual([false, false, true, true, false, false]);
    expect(swells(brewSteps('hoffmann_switch', { technique: 'water_first' }))).toEqual([false, false, false, false, false, false]);
    // A step without water in between, a swirl, does not end it.
    const cup = brewSteps('hoffmann_1cup_v60');
    expect([6, 10, 44, 45, 70].map((t) => brewMoment(cup, [165, 195], t, 6).blooms)).toEqual([true, true, true, false, false]);
  });
  it('leaves the paper wet as high as the water has stood', () => {
    expect([0, 29, 30, 135, 195, 300].map((t) => Math.round(at(t).wet * 100))).toEqual([18, 18, 100, 100, 100, 100]);
  });
  it('shows how much of the wait is over', () => {
    expect([0, 15, 30, 75, 127.5, 135, 165, 195, 255].map((t) => Math.round(at(t).waited * 100))).toEqual([0, 50, 0, 50, 50, 0, 50, 100, 100]);
  });
});

describe('a recipe from elsewhere on the timer', () => {
  const rules = withRecipes([v60Found, hybridFound, { ...v60Found, id: 'five', steps: [pour(0, 50, 'Pour to {g}'), pour(30, 100, 'Pour to {g}'), pour(60, 150, 'Pour to {g}'), pour(90, 200, 'Pour to {g}'), pour(120, 250, 'Pour to {g}')] }]);
  const v60 = brewSteps('f1', {}, rules);
  const moments = (list: typeof steps, times: number[], pours = 0) => times.map((t) => brewMoment(list, [165, 195], t, pours));
  const percent = (key: 'water' | 'served' | 'line' | 'wet', all: BrewMoment[]) => all.map((m) => Math.round(m[key] * 100));

  it('has its steps in its own words, with the valve open all along', () => {
    expect(v60).toEqual([
      { at_s: 0, say: 'Pour to 45\u00a0g and swirl', valve: 'open', g: '45\u00a0g', water: 0.18 },
      { at_s: 45, say: 'Pour to 150\u00a0g', valve: 'open', g: '150\u00a0g', water: 0.6 },
      { at_s: 80, say: 'Pour to 250\u00a0g', valve: 'open', g: '250\u00a0g', water: 1 },
      { at_s: 110, say: 'Swirl gently', valve: 'open', g: '', water: 1 },
    ]);
  });
  it('runs through between the pours, into the server', () => {
    const times = [0, 22.5, 44.99, 45, 62.5, 80, 110, 137.5, 195, 240];
    expect(percent('water', moments(v60, times))).toEqual([18, 9, 0, 42, 21, 40, 30, 20, 0, 0]);
    expect(percent('served', moments(v60, times))).toEqual([0, 9, 18, 18, 39, 60, 70, 80, 100, 100]);
  });
  it('rises while the water goes in', () => {
    // The second pour: 105 g in 5 s, while a seventh of it already runs through.
    const all = moments(v60, [45, 47.5, 50, 65], 5);
    expect(percent('water', all)).toEqual([0, 18, 36, 18]);
    expect(percent('served', all)).toEqual([18, 21, 24, 42]);
    expect(percent('line', all)).toEqual([36, 36, 36, 36]);
  });
  it('wets the paper on the way up, and it stays wet between the pours', () => {
    // The last pour is 100 g in 5 s, and has 115 s to run through: 40% - 2%.
    expect(percent('wet', moments(v60, [45, 47.5, 50, 65, 80, 195, 240], 5))).toEqual([16, 18, 36, 36, 36, 38, 38]);
  });
  it('drains after the last step, not after the first', () => {
    expect(moments(v60, [0, 109, 110, 164, 165, 195, 196]).map((m) => m.phase)).toEqual(['steep', 'steep', 'drain', 'drain', 'inside', 'inside', 'late']);
  });
  it('holds the water back once the valve closes', () => {
    const hybrid = brewSteps('h1', {}, rules);
    expect(hybrid.map((s) => s.valve)).toEqual(['open', 'open', 'closed', 'open']);
    // 60 and 120 of 280 g run through, 160 g waits behind the valve.
    const all = moments(hybrid, [0, 74.9, 75, 104, 105, 150, 195]);
    expect(percent('water', all)).toEqual([21, 0, 57, 57, 57, 29, 0]);
    expect(percent('served', all)).toEqual([0, 43, 43, 43, 43, 71, 100]);
    expect(all[2].line).toBeCloseTo(160 / 280);
  });
  it('marks only the first and the last pour before the start', () => {
    expect(brewStart('five', { water_g: 250 }, rules).brewer.lines.map((l) => l.g)).toEqual(['50\u00a0g', '250\u00a0g']);
    expect(brewStart('f1', { water_g: 250 }, rules)).toMatchObject({ check: 'Paper rinsed, valve open, coffee in, scale at zero.', button: 'Start pouring' });
  });
});
