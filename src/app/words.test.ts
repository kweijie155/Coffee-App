import { describe, expect, it } from 'vitest';
import { defaultRules, DRAWDOWNS, type FlushLevel } from '../engine';
import { PAPERS } from '../storage/db';
import type { Bean, Roaster } from '../storage/types';
import { bagTitle, clock, DRAWDOWN, EXTRACTION_ENDS, flushBrief, PAPER } from './words';

const roasters = [{ id: 'r', name: 'Test Roaster' }] as Roaster[];
const bean = (b: Partial<Bean>) => b as Bean;

describe('bag names', () => {
  it('put the coffee before the roaster', () => {
    expect(bagTitle(bean({ roaster_id: 'r', coffee_name: 'Santos' }), roasters)).toBe('Santos, Test Roaster');
  });
  it('fall back to the country, the roaster, then a plain name', () => {
    expect(bagTitle(bean({ roaster_id: 'r', origin_country: 'Kenya' }), roasters)).toBe('Kenya, Test Roaster');
    expect(bagTitle(bean({ roaster_id: 'r' }), roasters)).toBe('Test Roaster');
    expect(bagTitle(bean({}), roasters)).toBe('Unnamed coffee');
    expect(bagTitle(undefined, roasters)).toBe('Unknown coffee');
  });
});

describe('the short flush line', () => {
  const t = defaultRules.esp.tca_mapping;
  it('takes its seconds from the rules', () => {
    for (const [level, { extra_s }] of Object.entries(t.flush_levels)) {
      const line = flushBrief(level as FlushLevel, 'Full flush').replaceAll('\u00a0', ' ');
      expect(line).toMatch(/^Full flush/);
      expect(line).toContain(`Wait ${t.rebound_wait_s} s.`);
      expect(line.includes('s more')).toBe(extra_s > 0);
      if (extra_s > 0) expect(line).toContain(`then ${extra_s} s more`);
    }
  });
});

it('explains both ends of the sour to bitter row from the help table', () => {
  expect(EXTRACTION_ENDS.map((e) => e.label)).toEqual(['Sour', 'Bitter']);
  for (const e of EXTRACTION_ENDS) expect(e.cue.length).toBeGreaterThan(0);
});

it.each([[0, '0:00'], [5, '0:05'], [59.96, '0:59'], [60, '1:00'], [212, '3:32'], [615, '10:15']])('writes %s seconds as %s', (seconds, want) => expect(clock(seconds)).toBe(want));

it('has a name for every paper and every way a brew can drain', () => {
  for (const id of PAPERS) expect(PAPER[id], id).toBeTruthy();
  for (const d of DRAWDOWNS) expect(DRAWDOWN[d], d).toBeTruthy();
});
