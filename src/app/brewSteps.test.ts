import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { brewMoment, brewSteps, type BrewMoment } from './brewSteps';

const steps = brewSteps('hoffmann_switch');
const at = (elapsed: number) => brewMoment(steps, [195, 255], elapsed);

describe('the steps of a recipe', () => {
  it('say what to do in plain words, with the water from the recipe', () => {
    expect(steps).toEqual([
      { at_s: 0, say: 'Pour 30-45\u00a0g, then swirl', valve: 'closed' },
      { at_s: 30, say: 'Pour the rest, up to 250\u00a0g', valve: 'closed' },
      { at_s: 120, say: 'Stir both ways', valve: 'closed' },
      { at_s: 135, say: 'Open the valve and let it drain', valve: 'open' },
    ]);
  });
  it('are not there for a recipe without times', () => expect(brewSteps('hoffmann_1cup_v60')).toEqual([]));
  it('start in order, from the first pour', () => {
    const times = defaultRules.fil.recipes.find((r) => r.id === 'hoffmann_switch')!.steps!.map((s) => s.at_s!);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBe(0);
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
  it('fills the screen until the valve opens, then drains it', () => {
    expect([0, 67.5, 134.99, 135, 195, 255, 300].map((t) => Math.round(at(t).level * 100))).toEqual([0, 50, 100, 100, 50, 0, 0]);
  });
});
