import { expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { warmth } from './session';

const needed = defaultRules.esp.tca_mapping.warmup_warning_below_min;

it('warms up evenly over the minutes the rules ask for', () => {
  expect(warmth(null)).toBe(0); // off
  expect(warmth(0)).toBe(0);
  expect(warmth(needed / 2)).toBe(0.5);
  expect(warmth(needed)).toBe(1);
  expect(warmth(needed * 3)).toBe(1); // not more than warm
});
