// The beans K took a photo of, from light to dark.
import { describe, expect, it } from 'vitest';
import type { Bean } from '../storage/types';
import { bean } from '../storage/testData';
import { aboutShade, apart, lightToDark, placeOf } from './lightToDark';

const at = '2026-12-28T00:00:00.000Z';
const shown = (id: string, light: number | null, more: Partial<Bean> = {}) => bean({ id, beans_photo: { at, light, part: null }, ...more });

describe('lightToDark', () => {
  it('has every coffee whose beans were measured, the lightest first', () => {
    const row = lightToDark([shown('dark', 18), shown('light', 41), bean({ id: 'none' }), shown('unclear', null), shown('middle', 33)]);
    expect(row.map((s) => [s.bean.id, s.roast])).toEqual([['light', 'light'], ['middle', 'medium'], ['dark', 'dark']]);
  });
  it('knows which levels are on the bag, and which are guesses', () => {
    const [a, b] = lightToDark([shown('a', 40, { roast_class_confidence: 0.95 }), shown('b', 30, { roast_class_confidence: 0.5 })]);
    expect([a.printed, b.printed]).toEqual([true, false]);
  });
});

describe('placeOf', () => {
  const rules = { ends: [46, 14] as [number, number], lightest_of: { dark: 26, medium_dark: 30, medium: 36 } };
  it('gives every level the same width on the scale', () => {
    expect([46, 36, 30, 26, 14].map((l) => placeOf(l, rules))).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(placeOf(41, rules)).toBeCloseTo(0.125);
    expect(placeOf(20, rules)).toBeCloseTo(0.875);
  });
  it('stays on the scale', () => {
    expect(placeOf(80, rules)).toBe(0);
    expect(placeOf(2, rules)).toBe(1);
  });
  it('agrees with the levels in the glossary', () => {
    const places = Array.from({ length: 60 }, (_, i) => placeOf(i + 1));
    expect(places).toEqual([...places].sort((a, b) => b - a));
  });
});

describe('aboutShade', () => {
  const named = (id: string, light: number | null, more: Partial<Bean> = {}) => shown(id, light, { coffee_name: id, roaster_id: null, ...more });
  const say = (mine: Bean, others: Bean[] = []) => aboutShade(mine, lightToDark([mine, ...others]), (b) => b.coffee_name);

  it('leaves the level on the bag alone', () => {
    const printed = { roast_class_confidence: 0.95 };
    expect(say(named('A', 22, { ...printed, roast_class_resolved: 'dark' }))).toMatchObject({ looks: 'They look dark, as the bag says.', use: null });
    expect(say(named('A', 22, { ...printed, roast_class_resolved: 'medium' }))).toMatchObject({ looks: 'They look dark. The bag says medium, and the recipe goes by the bag.', use: null });
  });
  it('offers another level when K was guessing', () => {
    const guessed = { roast_class_confidence: 0.5 };
    expect(say(named('A', 28, { ...guessed, roast_class_resolved: 'medium_dark' }))).toMatchObject({ looks: 'They look medium-dark, and the recipe goes by that.', use: null });
    expect(say(named('A', 28, { ...guessed, roast_class_resolved: 'light' }))).toMatchObject({ looks: 'They look medium-dark. You guessed light.', use: 'medium_dark' });
  });
  it('knows that a photo has fewer levels than the form', () => {
    for (const [level, light] of [['very_light', 44], ['light', 44], ['medium_light', 40], ['medium_light', 34]] as const) {
      expect(say(named('A', light, { roast_class_confidence: 0.5, roast_class_resolved: level })), level).toMatchObject({ use: null });
    }
    expect(say(named('A', 44, { roast_class_confidence: 0.5, roast_class_resolved: 'very_light' }))).toMatchObject({ looks: 'They look light, which fits your guess, very light.' });
  });
  it('compares them with the nearest others', () => {
    const others = [named('Light one', 44), named('Bit lighter', 34), named('Darkest', 17), named('Bit darker', 26), named('Unclear', null)];
    expect(say(named('A', 30), others)!.beside).toBe('Darker than Bit lighter, lighter than Bit darker.');
    expect(say(named('A', 46), others)!.beside).toBe('Lighter than Light one.');
    expect(say(named('A', 12), others)!.beside).toBe('Darker than Darkest.');
    expect(say(named('A', 34.4), others)!.beside).toBe('About as dark as Bit lighter.');
    expect(say(named('A', 30))!.beside).toBeNull();
  });
  it('has nothing to say when it could not see them', () => {
    expect(say(named('A', null), [named('B', 20)])).toBeNull();
  });
});

describe('apart', () => {
  it('leaves what has room where it is', () => {
    expect(apart([0.1, 0.5, 0.9], 0.2)).toEqual([0.1, 0.5, 0.9]);
  });
  it('moves the others just far enough, and keeps them on the scale and in order', () => {
    for (const places of [[0.5, 0.5, 0.5], [0, 0, 0.05], [0.95, 0.99, 1], [0, 0.01, 0.5, 0.51, 0.52, 1, 1]]) {
      const moved = apart(places, 0.12);
      moved.slice(1).forEach((p, i) => expect(p - moved[i]).toBeGreaterThan(0.12 - 1e-9));
      expect(moved[0]).toBeGreaterThan(-1e-9);
      expect(moved.at(-1)!).toBeLessThan(1 + 1e-9);
    }
    expect(apart([0.5, 0.5], 0.2)).toEqual([expect.closeTo(0.4), expect.closeTo(0.6)]);
  });
  it('shares the scale when there are too many of them', () => {
    const moved = apart(Array(30).fill(0.5), 0.12);
    expect(moved[0]).toBeCloseTo(0);
    expect(moved.at(-1)).toBeCloseTo(1);
  });
});
