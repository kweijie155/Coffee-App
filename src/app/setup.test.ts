import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { defaultSettings } from '../storage/db';
import { doneAfter, monthsSince, scoreCups, setupLeft } from './setup';

const call = (sour: string, bitter: string, drying: string) => [{ cup: 'sour', called: sour }, { cup: 'bitter', called: bitter }, { cup: 'drying', called: drying }];

describe('setup', () => {
  it('asks everything on a new phone, in order', () => {
    expect(setupLeft(defaultSettings)).toEqual(['gear', 'basket', 'storage', 'taste']);
  });
  it('skips what was entered before setup existed', () => {
    expect(setupLeft({ ...defaultSettings, espresso_rpm: 1000, basket_rated_g: 18 })).toEqual(['storage', 'taste']);
    expect(setupLeft({ ...defaultSettings, max_dose_passing_coin_test_g: 17 })).toEqual(['gear', 'storage', 'taste']);
  });
  it('is over once every step is answered or skipped, whatever K clears later', () => {
    const old = { ...defaultSettings, espresso_rpm: 1000, basket_rated_g: 18 };
    const setup_done = doneAfter({ ...old, setup_done: doneAfter(old, 'storage') }, 'taste');
    expect(setup_done).toEqual(['gear', 'basket', 'storage', 'taste']);
    expect(setupLeft({ ...old, setup_done, espresso_rpm: null, basket_rated_g: null })).toEqual([]);
  });
});

describe('reference cups', () => {
  it('covers the three cups in tasting.json', () => {
    expect(defaultRules.tasting.reference_cups.cups.map((c) => c.id)).toEqual(['sour', 'bitter', 'drying']);
  });
  it('scores the cups named right', () => {
    expect(scoreCups(call('sour', 'bitter', 'drying'))).toEqual({ score: 3, swapped: false });
    expect(scoreCups(call('sour', 'drying', 'bitter'))).toEqual({ score: 1, swapped: false });
  });
  it('spots sour and bitter swapped, either way round', () => {
    expect(scoreCups(call('bitter', 'sour', 'drying'))).toEqual({ score: 1, swapped: true });
    expect(scoreCups(call('bitter', 'drying', 'sour')).swapped).toBe(true);
    expect(scoreCups(call('drying', 'sour', 'sour')).swapped).toBe(true);
  });
  it('counts whole months since the last check', () => {
    expect(monthsSince('2026-09-22T09:00:00', new Date('2026-12-22T09:00:00'))).toBe(3);
    expect(monthsSince('2026-09-23T09:00:00', new Date('2026-12-22T09:00:00'))).toBe(2);
  });
});
