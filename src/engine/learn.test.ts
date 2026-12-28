import { describe, expect, it } from 'vitest';
import { prepareBean } from './bean';
import { bagShift, coinTest, fitAging, fitSensitivity, logFlow, onlyGrindChanged, pauseUnrepeatable, repeatGap, stepsToTarget, timeAt, timeFromLeverUp, usableTimes, type AgedShot, type TimedShot } from './learn';
import { defaultRules } from './rules';
import type { BeanInput } from './types';
import { timeWindow } from './window';

const shot = (c: Partial<TimedShot> = {}): TimedShot => ({
  dose_g: 18, yield_g: 36, time_s: 27, first_drip_s: 7, grind_setting: 1.8, grind_rpm: 1000, tca_preset: 2, flush_level: 'standard',
  frozen: false, timestamp: '2026-12-20T01:00:00Z', taste: { extraction: 0 }, ...c,
});
const PRIOR = defaultRules.esp.sensitivity_model.b_prior_per_step;

describe('sensitivity model: ln(flow time) = a - b x steps', () => {
  it('uses the prior until a pair of shots shows something else', () => {
    expect(PRIOR).toBe(0.13);
    expect(fitSensitivity([], 1000)).toEqual({ b: PRIOR, pairs: 0 });
    expect(fitSensitivity([shot()], 1000)).toEqual({ b: PRIOR, pairs: 0 });
  });
  it('fits the slope of a pair and trusts it n / (n + 3)', () => {
    // 2 steps finer took the flow from 20 s to 40 s: b = ln(2) / 2 = 0.3466.
    // One pair: 1/4 of that and 3/4 of the prior.
    const fit = fitSensitivity([shot(), shot({ grind_setting: 1.6, time_s: 47 })], 1000);
    expect(fit.pairs).toBe(1);
    expect(fit.b).toBeCloseTo(0.25 * (Math.log(2) / 2) + 0.75 * 0.13, 10);
  });
  it('takes the median, so one odd shot does not decide', () => {
    // True b is 0.1 for three shots; the fourth ran far too fast.
    const at = (steps: number, flow: number) => shot({ grind_setting: 1.8 - steps / 10, time_s: 7 + flow });
    const good = [at(0, 20), at(1, 20 * Math.exp(0.1)), at(2, 20 * Math.exp(0.2))];
    const fit = fitSensitivity([...good, at(3, 6)], 1000);
    expect(fit.pairs).toBe(6); // slopes 0.1, 0.1, 0.1 and three far below zero
    const alone = fitSensitivity(good, 1000);
    expect(alone.b).toBeCloseTo(0.5 * 0.1 + 0.5 * 0.13, 10); // 3 pairs: trust 1/2
    expect(fit.b).toBeGreaterThan(defaultRules.esp.sensitivity_model.b_limits_per_step[0] - 1e-9);
  });
  it('stays inside its limits', () => {
    const backwards = [shot(), shot({ grind_setting: 1.7, time_s: 20 }), shot({ grind_setting: 1.6, time_s: 14 })];
    expect(fitSensitivity(backwards, 1000).b).toBe(0.05);
    const steep = [shot({ time_s: 12.5 }), shot({ grind_setting: 1.7, time_s: 25 }), shot({ grind_setting: 1.6, time_s: 59 }), shot({ grind_setting: 1.5, time_s: 60 })];
    expect(fitSensitivity(steep, 1000).b).toBeLessThanOrEqual(0.35);
  });
  const finer = { grind_setting: 1.6, time_s: 47 };
  it.each<[string, Partial<TimedShot>]>([
    ['another yield', { yield_g: 39 }],
    ['another dose', { dose_g: 18.5 }],
    ['another preset', { tca_preset: 3 }],
    ['another flush level', { flush_level: 'hot' }],
    ['another RPM', { grind_rpm: 900 }],
    ['frozen beans', { frozen: true }],
    ['more than 3 days between them', { timestamp: '2026-12-24T01:00:00Z' }],
    ['less than one step between them', { grind_setting: 1.75 }],
    ['a shot under 12 s', { time_s: 11.9 }],
    ['a shot over 60 s', { time_s: 60.1 }],
    ['a choked shot', { taste: null }],
    ['a shot a guardrail leaves out', { weight: { time: 0, taste: 1 } }],
  ])('learns nothing from a pair with %s', (_name, change) => {
    expect(fitSensitivity([shot(), shot({ ...finer, ...change })], 1000)).toEqual({ b: PRIOR, pairs: 0 });
  });
  it('still uses 12 s and 60 s themselves, and small misses on the scale', () => {
    expect(fitSensitivity([shot({ time_s: 12 }), shot({ ...finer, time_s: 60, yield_g: 38, dose_g: 18.3 })], 1000).pairs).toBe(1);
  });
  it('counts the first shot of a session half', () => {
    const fit = fitSensitivity([shot({ weight: { time: 0.5, taste: 0.5 } }), shot(finer)], 1000);
    const trust = 0.5 / 3.5;
    expect(fit.b).toBeCloseTo(trust * (Math.log(2) / 2) + (1 - trust) * 0.13, 10);
  });
  it('uses 7 s when the first drip was missed, and adds it for a scale that started there', () => {
    const missed = fitSensitivity([shot({ first_drip_s: null }), shot({ ...finer, first_drip_s: null })], 1000);
    expect(missed.b).toBeCloseTo(fitSensitivity([shot(), shot(finer)], 1000).b, 10);
    expect(timeFromLeverUp(shot({ timer_source: 'first_drip', time_s: 20, first_drip_s: null }))).toBe(27);
    expect(timeFromLeverUp(shot({ timer_source: 'first_drip', time_s: 20, first_drip_s: 8 }))).toBe(28);
  });
});

describe('repeatability guardrail: same inputs, more than 4 s apart', () => {
  it('spots two shots that should have matched', () => {
    expect(repeatGap([shot(), shot({ time_s: 31.1 })], 1)).toBe(4.1);
    expect(repeatGap([shot(), shot({ time_s: 31 })], 1)).toBeNull();
    expect(repeatGap([shot(), shot({ time_s: 35, grind_setting: 1.75 })], 1)).toBeNull();
  });
  it('leaves both out of learning until a repeat agrees', () => {
    const weights = (times: number[]) => pauseUnrepeatable(times.map((time_s) => shot({ time_s }))).map((s) => s.weight?.taste ?? 1);
    expect(weights([27, 33])).toEqual([0, 0]);
    expect(weights([27, 33, 28])).toEqual([1, 0, 1]);
    expect(weights([27, 28])).toEqual([1, 1]);
  });
  it('compares only shots pulled the same way', () => {
    expect(onlyGrindChanged(shot(), shot({ grind_setting: 1.2 }))).toBe(true);
    expect(onlyGrindChanged(shot(), shot({ yield_g: 38.1 }))).toBe(false);
  });
});

describe('aging fit: 3+ balanced shots over 7+ days', () => {
  const aged = (day: number, setting: number, weight = 1): AgedShot => ({ room_days: day, effective_age_days: day * 2, setting, weight });
  it('needs enough shots and enough days', () => {
    expect(fitAging([aged(10, 1.8), aged(20, 1.6)])).toBeNull();
    expect(fitAging([aged(10, 1.8), aged(13, 1.75), aged(16.9, 1.7)])).toBeNull();
    expect(fitAging([aged(10, 1.8), aged(13, 1.75), aged(17, 1.7)])).not.toBeNull();
    expect(fitAging([aged(10, 1.8), aged(13, 1.75), aged(17, 1.7, 0)])).toBeNull();
  });
  it('is the slope of the settings, in steps per effective day', () => {
    // 1 step finer for every 5 real days, which is 10 effective days.
    const fit = fitAging([aged(10, 1.8), aged(15, 1.7), aged(20, 1.6)])!;
    expect(fit.steps_per_day).toBeCloseTo(-0.1, 10);
    expect(fit.shots).toBe(3);
  });
  it('has no answer when the beans did not age', () => {
    const frozen = [0, 5, 10].map((room_days) => ({ room_days, effective_age_days: 12, setting: 1.8, weight: 1 }));
    expect(fitAging(frozen)).toBeNull();
  });
});

describe('bagShift: the same recipe later in a bag', () => {
  const at = (days_room: number, c: Partial<BeanInput> = {}) =>
    prepareBean({ roast_class: 'medium', roast_confidence: 0.9, process: 'washed', altitude_min: 1400, days_off_roast: days_room, days_room, storage_temp_c: 21, ...c });
  it('follows the aging model: none until day 21, then 1 step per 14 days', () => {
    expect(bagShift(at(5), at(21), null)).toEqual({ aging_steps: 0, state_steps: 0, dose_g: 0 });
    expect(bagShift(at(21), at(35), null)).toEqual({ aging_steps: -1, state_steps: 0, dose_g: 0 });
  });
  it('stops at 4 steps, and adds 0.5 g after day 42', () => {
    expect(bagShift(at(10), at(200), null)).toMatchObject({ aging_steps: -4, dose_g: 0.5 });
    expect(bagShift(at(42), at(43), null).dose_g).toBe(0.5);
    expect(bagShift(at(43), at(44), null).dose_g).toBe(0);
  });
  it('uses the bag\'s own slope instead, once there is one', () => {
    const slope = { steps_per_day: -0.2, shots: 4 };
    expect(bagShift(at(5), at(10), slope).aging_steps).toBeCloseTo(-1, 10);
    expect(bagShift(at(5), at(100), slope).aging_steps).toBe(-4);
  });
  it('goes 2 steps coarser for frozen beans, and back', () => {
    expect(bagShift(at(10), at(10, { frozen: true }), null)).toEqual({ aging_steps: 0, state_steps: 2, dose_g: 0 });
    expect(bagShift(at(10, { frozen: true }), at(10), null).state_steps).toBe(-2);
  });
});

describe('coin test', () => {
  const doses = defaultRules.gear.machine.baskets.coin_test.doses_g;
  it('goes up until a dose leaves a deep mark', () => {
    expect(doses).toEqual([16, 17, 18]);
    expect(coinTest([], doses)).toEqual({ next: 16, largest: null });
    expect(coinTest([{ dose_g: 16, mark: 'none' }], doses)).toEqual({ next: 17, largest: 16 });
    expect(coinTest([{ dose_g: 16, mark: 'slight' }, { dose_g: 17, mark: 'deep' }], doses)).toEqual({ next: null, largest: 16 });
    expect(coinTest(doses.map((dose_g) => ({ dose_g, mark: 'slight' as const })), doses)).toEqual({ next: null, largest: 18 });
  });
  it('goes down when even the first dose is too much', () => {
    const first = { dose_g: 16, mark: 'deep' as const };
    expect(coinTest([first], doses)).toEqual({ next: 15, largest: null });
    expect(coinTest([first, { dose_g: 15, mark: 'slight' }], doses)).toEqual({ next: null, largest: 15 });
  });
});

describe('how long a shot would take with other settings', () => {
  const B = 0.13;
  it('is the same for the same settings', () => {
    expect(timeAt(shot(), 1.8, 36, B)).toBeCloseTo(27, 10);
  });
  it('is longer for each step finer, by as much as the grinder does it', () => {
    expect(timeAt(shot(), 1.6, 36, B)).toBeCloseTo(7 + 20 * Math.exp(0.26), 10);
    expect(timeAt(shot(), 2.1, 36, 0.2)).toBeCloseTo(7 + 20 * Math.exp(-0.6), 10);
  });
  it('is longer for more in the cup, by as much as the time window', () => {
    const middle = (y: number) => (timeWindow(18, y)[0] + timeWindow(18, y)[1]) / 2;
    expect(timeAt(shot(), 1.8, 40, B) - 27).toBeCloseTo(middle(40) - middle(36), 10);
  });
  it('counts from lever up, also after a scale that starts at the first drip', () => {
    expect(timeAt(shot({ timer_source: 'first_drip', time_s: 20, first_drip_s: null }), 1.8, 36, B)).toBeCloseTo(27, 10);
  });
  it('is never shorter than the first drip takes', () => {
    expect(timeAt(shot(), 6, 10, B)).toBe(7);
  });
  it('agrees with the steps the app suggests: they lead to the middle of the window', () => {
    const [low, high] = timeWindow(18, 36);
    const target = logFlow((low + high) / 2, 7);
    for (const time_s of [16, 19, 22, 34, 41, 50]) {
      const actual = shot({ time_s });
      const steps = stepsToTarget(logFlow(time_s, 7), target, B); // whole steps, so at most half a step away
      expect(Math.abs(logFlow(timeAt(actual, 1.8 + steps / 10, 36, B), 7) - target)).toBeLessThanOrEqual(B / 2 + 1e-9);
    }
  });
});

describe('the shots whose time says something about the grind', () => {
  it('leaves out choked ones, another RPM, times out of range and shots that don\'t count', () => {
    const good = shot();
    expect(usableTimes([good, shot({ taste: null }), shot({ grind_rpm: 800 }), shot({ time_s: 8, grind_setting: 2.4 }), shot({ time_s: 75, grind_setting: 1.2 }), shot({ weight: { time: 0, taste: 0 } })], 1000)).toEqual([good]);
  });
});
