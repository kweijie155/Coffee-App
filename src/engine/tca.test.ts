import { describe, expect, it } from 'vitest';
import { flushPlan, stepTemperature, tcaSetting } from './tca';

describe('tcaSetting', () => {
  it('light roast target picks preset 3, hot level', () => {
    expect(tcaSetting(95.25)).toEqual({ preset: 3, level: 'hot', extra_s: 0 });
  });
  it('natural medium target picks preset 2, cool level', () => {
    expect(tcaSetting(92.5)).toEqual({ preset: 2, level: 'cool', extra_s: 6 });
  });
  it('a target on a preset uses the standard flush', () => {
    expect(tcaSetting(93.3)).toEqual({ preset: 2, level: 'standard', extra_s: 3 });
  });
  it('never auto-picks preset 4, even for a very hot target', () => {
    expect(tcaSetting(99).preset).toBe(3);
  });
});

describe('flushPlan (flush by idle time)', () => {
  const plan = (minutesSinceShot: number | null, lastWasMilkDrink = false) =>
    flushPlan('standard', { minutesSinceShot, lastWasMilkDrink });
  it('asks for the full flush on the first shot and after 10 minutes idle', () => {
    expect(plan(null).kind).toBe('full');
    expect(plan(10).kind).toBe('full');
    expect(plan(45).instruction).toBe('Flush until the stream runs steady, then 3 s more, then wait 30 s.');
  });
  it('asks for about a quarter of it within 5 minutes of a shot', () => {
    expect(plan(4)).toMatchObject({ kind: 'short', instruction: 'Flush for about a quarter of the idle flush, then 3 s more, then wait 30 s.' });
    expect(plan(5).kind).toBe('short');
  });
  it('keeps the full flush between 5 and 10 minutes, and says it may settle sooner', () => {
    expect(plan(7).kind).toBe('full');
    expect(plan(7).why).toMatch(/7 min ago.*sooner/);
  });
  it('treats the shot after a milk drink as idle', () => {
    expect(plan(2, true).kind).toBe('full');
    expect(plan(2, true).why).toMatch(/steamed milk/);
  });
  it('never says "0 s more" on the hot level', () => {
    expect(flushPlan('hot', { minutesSinceShot: 2, lastWasMilkDrink: false }).instruction).not.toMatch(/0 s more/);
    expect(flushPlan('hot', { minutesSinceShot: null, lastWasMilkDrink: false }).instruction).toMatch(/nothing extra/);
  });
});

describe('stepTemperature', () => {
  const step = (s: string, d: 1 | -1, roast: 'light' | 'very_light' = 'light', warmup_minutes: number | null = null) => {
    const [preset, level] = s.split('-');
    const to = stepTemperature({ preset: Number(preset), level: level as 'hot' }, d, { roast_class: roast, warmup_minutes });
    return to && `${to.preset}-${to.level}`;
  };
  it('moves one state at a time, across presets', () => {
    expect(step('2-standard', 1)).toBe('2-hot');
    expect(step('2-hot', 1)).toBe('3-cool');
    expect(step('2-cool', -1)).toBe('1-hot');
  });
  it('stops at both ends', () => {
    expect(step('1-cool', -1)).toBeNull();
    expect(step('3-hot', 1)).toBeNull();
  });
  it('reaches preset 4 only for a very light roast after a 40 minute warm-up', () => {
    expect(step('3-hot', 1, 'very_light', 40)).toBe('4-cool');
    expect(step('3-hot', 1, 'very_light', 39)).toBeNull();
    expect(step('3-hot', 1, 'very_light', null)).toBeNull();
    expect(step('3-hot', 1, 'light', 60)).toBeNull();
    expect(step('4-cool', 1, 'very_light', 60)).toBeNull();
    expect(step('4-cool', -1, 'very_light', 60)).toBe('3-hot');
  });
});
