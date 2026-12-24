import { describe, expect, it } from 'vitest';
import { pyRound, roundTo } from './round';

describe('pyRound matches Python round()', () => {
  it.each([
    [0.5, 0, 0],
    [1.5, 0, 2],
    [2.5, 0, 2],
    [3.5, 0, 4],
    [-2.5, 0, -2],
    [-0.5, 0, 0],
    [-1.5, 0, -2],
    [-95.25, 1, -95.2],
    [40.5, 0, 40],
    [52.2, 0, 52],
    [95.25, 1, 95.2],
    [18.725, 1, 18.7],
    [1.234, 2, 1.23],
    [0.125, 2, 0.12],
    [0.375, 2, 0.38],
    [0.0078125, 6, 0.007812],
    [18.25, 1, 18.2],
    [18.75, 1, 18.8],
    [1e15 + 0.5, 0, 1e15],
    [36, 6, 36],
    [0, 6, 0],
    // Not exact halves: the computer stores these slightly below or above.
    [2.675, 2, 2.67],
    [0.95, 1, 0.9],
    [-0.95, 1, -0.9],
    // A medium roast's ratio if the "experimental" nudge is edited from -0.2 to -0.15.
    [2.0 + -0.15 * 0.5, 2, 1.93],
  ])('round(%d, %d) == %d', (x, n, want) => {
    expect(pyRound(x, n)).toBe(want);
  });
});

describe('roundTo', () => {
  it('rounds to the 0.05 dial resolution', () => {
    expect(roundTo(1.8 - 0.25, 0.05)).toBe(1.55);
    expect(roundTo(1.8 + 0.1 * 1.5, 0.05)).toBe(1.95);
    expect(roundTo(1.62, 0.05)).toBe(1.6);
    expect(roundTo(1.8 - 0.35, 0.05)).toBe(1.45);
  });

  it('never returns negative zero', () => {
    expect(Object.is(roundTo(-0.02, 0.05), 0)).toBe(true);
    expect(Object.is(pyRound(-0.4), 0)).toBe(true);
  });
});
