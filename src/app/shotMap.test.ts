import { describe, expect, it } from 'vitest';
import { MAP_SHOTS } from '../config';
import { brew, shot } from '../storage/testData';
import { seenBefore, shotMap } from './shotMap';

const taste = (extraction: number, strength = 0) => ({ extraction, strength, flags: [], tasted_in: 'straight' as const });
const pulled = (id: string, grind_setting: number, t: ReturnType<typeof taste> | null) => shot({ id, grind_setting, taste: t });

describe('the map of the shots', () => {
  it('puts each at its grind, sour below and bitter above', () => {
    expect(shotMap([pulled('a', 1.7, taste(-2)), pulled('b', 1.3, taste(1)), pulled('c', 1.5, taste(0))])).toEqual([
      { id: 'a', grind: 1.7, taste: -2, feel: 'sour', under: 0 },
      { id: 'b', grind: 1.3, taste: 1, feel: 'bitter', under: 0 },
      { id: 'c', grind: 1.5, taste: 0, feel: 'balanced', under: 0 },
    ]);
  });
  it('stacks the ones on the same spot', () => {
    const beads = shotMap([pulled('a', 1.5, taste(0)), pulled('b', 1.5, taste(-1)), pulled('c', 1.5, taste(0, 1)), pulled('d', 1.5, taste(0))]);
    expect(beads.map((b) => b.under)).toEqual([0, 0, 1, 2]);
    expect(beads[2].feel).toBe(''); // neither sour nor bitter, but too strong
  });
  it('gives one without a taste no height', () => {
    expect(shotMap([pulled('choked', 0.9, null)])).toEqual([{ id: 'choked', grind: 0.9, taste: null, feel: '', under: 0 }]);
  });
  it('shows brews too', () => {
    expect(shotMap([brew({ id: 'w', grind_setting: 8.6, taste: { extraction: 2, strength: 0, flags: [] } })])).toEqual([{ id: 'w', grind: 8.6, taste: 2, feel: 'bitter', under: 0 }]);
  });
  it('keeps the last ones, and is empty for a new bag', () => {
    const many = Array.from({ length: MAP_SHOTS + 3 }, (_, i) => pulled(`s${i}`, 1.5, taste(0)));
    expect(shotMap(many)).toHaveLength(MAP_SHOTS);
    expect(shotMap(many)[0]).toMatchObject({ id: 's3', under: 0 });
    expect(shotMap([])).toEqual([]);
  });
  it('knows which ones K has seen on it before', () => {
    expect(seenBefore(['a', 'b'], ['a', 'b', 'c'])).toBe(2);
    expect(seenBefore(['a', 'b', 'c'], ['b', 'c', 'd'])).toBe(2); // the oldest one made room
    expect(seenBefore(['a', 'b', 'c'], ['a', 'c'])).toBe(2); // one was deleted, and nothing is new
    expect(seenBefore(['a', 'b'], ['x', 'y'])).toBe(0); // another bag
    expect(seenBefore([], ['a'])).toBe(0);
  });
});
