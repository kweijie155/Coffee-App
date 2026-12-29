import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { tasteLook } from './tasteLook';

const { extraction, strength } = defaultRules.tasting;

describe('the cup beside the taste questions', () => {
  it('is only coffee until K has tasted it', () => {
    expect(tasteLook(null, null)).toEqual({ on: null, much: false, dark: 0.5 });
  });

  it('has lemon on it when it was sour, chocolate when it was bitter, and a heart when it was right', () => {
    expect(extraction.map((o) => tasteLook(o.value, null).on)).toEqual(['lemon', 'lemon', 'heart', 'chocolate', 'chocolate']);
  });

  it('has more on it the further off it was', () => {
    expect(extraction.map((o) => tasteLook(o.value, null).much)).toEqual([true, false, false, false, true]);
  });

  it('is darker the stronger it was, in even steps from the first answer to the last', () => {
    expect(strength.map((o) => tasteLook(null, o.value).dark)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it('shows both answers at once', () => {
    expect(tasteLook(-2, 2)).toEqual({ on: 'lemon', much: true, dark: 1 });
  });
});
