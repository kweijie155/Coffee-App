// The beans K took a photo of, from light to dark.
import { describe, expect, it } from 'vitest';
import type { Bean } from '../storage/types';
import { bean } from '../storage/testData';
import { lightToDark, placeOf } from './lightToDark';

const at = '2026-12-28T00:00:00.000Z';
const shown = (id: string, light: number | null, more: Partial<Bean> = {}) => bean({ id, beans_photo: { at, light }, ...more });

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
