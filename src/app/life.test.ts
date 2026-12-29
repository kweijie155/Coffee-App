import { describe, expect, it } from 'vitest';
import { nextTurn, pause } from './life';

const quiet = { since_touch_ms: 5000, hidden: false };
const pictures = ['bag', 'cup', 'jar'];

describe('which picture does something small', () => {
  it('is any of those on the screen', () => {
    expect([0, 0.4, 0.99].map((chance) => nextTurn(pictures, null, quiet, chance))).toEqual(['bag', 'cup', 'jar']);
  });
  it('is never the same twice in a row when there is another one', () => {
    for (let chance = 0; chance < 1; chance += 0.05) expect(nextTurn(pictures, 'cup', quiet, chance)).not.toBe('cup');
    expect([0, 0.5, 0.99].map((chance) => nextTurn(pictures, 'cup', quiet, chance))).toEqual(['bag', 'jar', 'jar']);
  });
  it('is the only one every other time, or it would look like a tic', () => {
    expect(nextTurn(['bag'], 'bag', quiet, 0.5)).toBeNull();
    expect(nextTurn(['bag'], null, quiet, 0.5)).toBe('bag');
  });
  it('is none when there is no picture', () => expect(nextTurn([], 'bag', quiet, 0.5)).toBeNull());
  it('is none just after a touch, or while the page still scrolls', () => {
    const at = (since_touch_ms: number) => nextTurn(pictures, null, { ...quiet, since_touch_ms }, 0);
    expect([0, 1000, 2499].map(at)).toEqual([null, null, null]);
    expect(at(2500)).toBe('bag');
  });
  it('is none after a minute without a touch, or in the background', () => {
    expect(nextTurn(pictures, null, { ...quiet, since_touch_ms: 60_000 }, 0)).toBeNull();
    expect(nextTurn(pictures, null, { ...quiet, hidden: true }, 0)).toBeNull();
  });
});

describe('the time in between', () => {
  it('is a few seconds, and never the same', () => {
    expect([0, 0.5, 1].map(pause)).toEqual([4000, 5500, 7000]);
  });
});
