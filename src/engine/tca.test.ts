import { describe, expect, it } from 'vitest';
import { tcaSetting } from './tca';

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
