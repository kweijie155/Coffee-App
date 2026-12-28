// How fresh a coffee is: still resting, ready, at its best, or past its peak.
import { describe, expect, it } from 'vitest';
import { defaultRules, type RoastClass } from '../engine';
import { bag, bean } from '../storage/testData';
import type { Bag } from '../storage/types';
import { curve, freshness, track } from './freshness';

// A light roast: at least 7 days of rest, at its best from day 10 to 21.
const on = (day: number, changes: Partial<Bag> = {}) => freshness(bean(), bag({ roast_date: '2026-12-01', ...changes }), new Date(2026, 11, 1 + day, 9));

describe('freshness', () => {
  it('goes from resting to ready, at its best, and past its peak', () => {
    expect([0, 6, 7, 9, 10, 21, 22, 90].map((d) => on(d).state)).toEqual(['resting', 'resting', 'ready', 'ready', 'best', 'best', 'past', 'past']);
    expect(on(9)).toMatchObject({ day: 9, ready: 7, best: [10, 21], frozen: false });
  });
  it('says it in a few words', () => {
    const words = (d: number) => on(d).words.replaceAll('\u00a0', ' ');
    expect(words(4)).toBe('Let it rest 3 more days');
    expect(words(6)).toBe('Let it rest 1 more day');
    expect(words(8)).toBe('Best in 2 days');
    expect(words(10)).toBe('At its best, 12 days left');
    expect(words(20)).toBe('At its best, 2 days left');
    expect(words(21)).toBe('At its best, last day');
    expect(words(22)).toBe('Past its peak');
  });
  it('explains it for this roast', () => {
    expect(on(3).why).toContain('at least 7');
    expect(on(12).why).toContain('light roasts');
    expect(on(12).why).toContain('day 10 to 21');
    expect(on(40).why).toContain('Still good to drink');
  });
  it('stands still in the freezer, and leaves those days out afterwards', () => {
    const inside = on(20, { status: 'frozen', freezer: [{ in: '2026-12-06', out: null }] });
    expect(inside).toMatchObject({ day: 5, state: 'resting', frozen: true });
    expect(inside.words.replaceAll('\u00a0', ' ')).toBe('Frozen on day 5');
    expect(on(20, { freezer: [{ in: '2026-12-06', out: '2026-12-16' }] })).toMatchObject({ day: 10, state: 'best', frozen: false });
  });
  it('knows no day before the roast', () => {
    expect(on(-3)).toMatchObject({ day: 0, state: 'resting' });
  });
});

describe('the best days in the rules', () => {
  const { min_rest_days, peak_days } = defaultRules.esp;
  const roasts: RoastClass[] = ['very_light', 'light', 'medium_light', 'medium', 'medium_dark', 'dark'];
  it('never start before the shortest rest, and a lighter roast is never earlier', () => {
    for (const r of roasts) {
      expect(peak_days[r][0], r).toBeGreaterThanOrEqual(min_rest_days[r]);
      expect(peak_days[r][1], r).toBeGreaterThan(peak_days[r][0]);
    }
    for (const end of [0, 1]) expect(roasts.map((r) => peak_days[r][end])).toEqual(roasts.map((r) => peak_days[r][end]).sort((a, b) => b - a));
  });
  it('have a tag', () => {
    expect(peak_days.tag).toMatch(/consensus/);
  });
});

describe('the track of all its days', () => {
  it('has every part in proportion, with room after the best days', () => {
    const t = track({ ...freshness(bean({ roast_class_resolved: 'medium' }), bag({ roast_date: '2026-12-01' }), new Date('2026-12-08T08:00:00+08:00')) });
    const [first, last] = defaultRules.esp.peak_days.medium;
    expect(t.last).toBeCloseTo(0.8);
    expect(t.first / t.last).toBeCloseTo(first / last);
    expect(t.ready / t.last).toBeCloseTo(defaultRules.esp.min_rest_days.medium / last);
    expect(t.now / t.last).toBeCloseTo(7 / last);
  });
  it('keeps an old coffee at its end', () => {
    expect(track({ ...freshness(bean({}), bag({ roast_date: '2026-01-01' }), new Date('2026-12-08T08:00:00+08:00')) }).now).toBe(1);
  });
});

describe('the curve of how it tastes over its days', () => {
  const t = { ready: 0.27, first: 0.4, last: 0.8, now: 0.5 };
  const height = (x: number) => curve(t).at(x);
  it('climbs until the best days, is flat through them, and falls slowly after', () => {
    expect(height(0)).toBeLessThan(height(0.27));
    expect(height(0.27)).toBeLessThan(height(0.4));
    expect(height(0.4)).toBe(1);
    expect(height(0.6)).toBe(1);
    expect(height(0.8)).toBe(1);
    expect(height(1)).toBeLessThan(1);
    expect(height(1)).toBeGreaterThan(height(0));
  });
  it('has no jumps', () => {
    for (let x = 0.01; x <= 1; x += 0.01) expect(Math.abs(height(x) - height(x - 0.01)), String(x)).toBeLessThan(0.05);
  });
  it('gives the same points to the line that is drawn', () => {
    const { points } = curve(t);
    expect(points[0]).toEqual([0, height(0)]);
    expect(points.at(-1)).toEqual([1, height(1)]);
    for (const [x, y] of points) expect(y).toBeCloseTo(height(x), 10);
  });
});
