import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { grindAdvice, grindChange, grindLimits, notch, ownGrind, snapGrind, withOwnGrind } from './grind';

const { dial } = defaultRules.gear.grinder;
const all = grindLimits(null);

describe('sliding the grinder dial', () => {
  it('settles on the marks the recipes use', () => {
    expect(snapGrind(1.3712, all)).toBe(1.35);
    expect(snapGrind(1.3801, all)).toBe(1.4);
  });
  it('stops at both ends of the dial', () => {
    expect(snapGrind(-0.4, all)).toBe(dial.min);
    expect(snapGrind(99, all)).toBe(dial.max);
  });
  it('stops before the burrs touch, when K knows where that is', () => {
    const limits = grindLimits(0.6);
    expect(limits[0]).toBeCloseTo(0.6 + defaultRules.esp.guardrails.chirp_margin, 6);
    expect(snapGrind(0.2, limits)).toBe(limits[0]);
  });
});

it('always says what to do with the grind', () => {
  expect(grindAdvice(null, 1.35)).toBe('start here');
  expect(grindAdvice(1.55, 1.35)).toBe('2 steps finer');
  expect(grindAdvice(9, 9.5)).toBe('5 steps coarser');
  expect(grindAdvice(1.35, 1.35)).toBe('keep it');
});

describe('one small notch', () => {
  it('moves by one mark, and not past the end', () => {
    expect(notch(1.35, 1, all)).toBe(1.4);
    expect(notch(1.35, -1, all)).toBe(1.3);
    expect(notch(dial.max, 1, all)).toBe(dial.max);
  });
  it('goes to the nearest mark on that side from a setting between two', () => {
    expect([notch(1.32, 1, all), notch(1.32, -1, all), notch(1.33, 1, all), notch(1.33, -1, all)]).toEqual([1.35, 1.3, 1.35, 1.3]);
  });
});

describe('how far from the recipe', () => {
  it('counts in steps, finer below and coarser above', () => {
    expect([grindChange(1.35, 1.55), grindChange(1.35, 1.25), grindChange(1.35, 1.4), grindChange(1.35, 1.35)]).toEqual(['2 steps coarser', '1 step finer', '0.5 steps coarser', null]);
  });
});

describe('K\'s own setting', () => {
  it('is kept per bag, and apart for espresso and filter', () => {
    let kept = withOwnGrind({}, 'bag-1 espresso', 1.5, 1.35, 'shot-1');
    kept = withOwnGrind(kept, 'bag-1 filter', 8.5, 9, null);
    expect([ownGrind(kept, 'bag-1 espresso', 'shot-1'), ownGrind(kept, 'bag-1 filter', null), ownGrind(kept, 'bag-2 espresso', null)]).toEqual([1.5, 8.5, null]);
  });
  it('ends when a shot is logged, because the next suggestion starts from that shot', () => {
    const kept = withOwnGrind({}, 'bag-1 espresso', 1.5, 1.35, 'shot-1');
    expect(ownGrind(kept, 'bag-1 espresso', 'shot-2')).toBeNull();
  });
  it('is dropped when K slides back to the recipe', () => {
    const kept = withOwnGrind({}, 'bag-1 espresso', 1.5, 1.35, null);
    expect(withOwnGrind(kept, 'bag-1 espresso', 1.35, 1.35, null)).toEqual({});
  });
});
