import { describe, expect, it } from 'vitest';
import { defaultRules, type FlushLevel } from '../engine';
import type { Bean, Roaster } from '../storage/types';
import { bagTitle, EXTRACTION_ENDS, flushBrief } from './words';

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
