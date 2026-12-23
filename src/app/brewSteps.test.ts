import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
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
  it('are not there for a recipe without times', () => expect(brewSteps('hoffmann_1cup_v60')).toEqual([]));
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
  it('stirs before the valve opens, and for as long when the coffee goes in last', () => {
    const stirs = (list: typeof steps) => [0, 14, 15, 119, 120, 134, 135].map((t) => brewMoment(list, [195, 255], t).stir);
    expect(stirs(steps)).toEqual([false, false, false, false, true, true, false]);
    expect(stirs(brewSteps('hoffmann_switch', { technique: 'water_first' }))).toEqual([true, true, false, false, true, true, false]);
  });
  it('shows how much of the wait is over', () => {
    expect([0, 15, 30, 75, 127.5, 135, 165, 195, 255].map((t) => Math.round(at(t).waited * 100))).toEqual([0, 50, 0, 50, 50, 0, 50, 100, 100]);
  });
});
