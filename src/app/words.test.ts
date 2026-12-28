import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultRules, DRAWDOWNS, type FlushLevel, type Taste, type TasteFlag } from '../engine';
import { PAPERS } from '../storage/db';
import type { Bean, Roaster } from '../storage/types';
import { bagTitle, clock, dayCount, daysAgo, DRAWDOWN, EXTRACTION_ENDS, feel, flushBrief, PAPER, range, sentence, tasteBrief } from './words';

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

describe('numbers in words', () => {
  it('keeps a range on the same line as its unit', () => {
    expect(range([25, 30], 's')).toBe('25-30\u00a0s');
  });
  it('never ends a line after the hyphen of a range, so "1-6 steps" is not read as "grind 1"', () => {
    const shown = (text: string) => renderToStaticMarkup(sentence(text)).replaceAll('\u00a0', '_');
    expect(shown('Slower than 34.5 s and bitter: grind 1-6 steps coarser.')).toBe('Slower than 34.5_s and bitter: grind <span class="nowrap">1-6_steps</span> coarser.');
    expect(shown('It takes 3:15-4:15. Dose 15-17 g.')).toBe('It takes <span class="nowrap">3:15-4:15.</span> Dose <span class="nowrap">15-17_g.</span>');
    expect(shown('Keep the grind as it is')).toBe('Keep the grind as it is');
  });
  it('counts one day as one day', () => {
    expect([0, 1, 14.4].map(dayCount)).toEqual(['0\u00a0days', '1\u00a0day', '14.4\u00a0days']);
    expect([0, 1, 12].map(daysAgo)).toEqual(['today', '1\u00a0day ago', '12\u00a0days ago']);
  });
});

describe('a taste at a glance', () => {
  const taste = (extraction: number, strength = 0, flags: TasteFlag[] = []) => ({ extraction, strength, flags, tasted_in: 'straight', calibrated_user: false }) as Taste;
  it('leans to one side, is balanced, or neither', () => {
    expect([taste(-2), taste(-1), taste(1), taste(0), taste(0, -1), taste(0, 0, ['drying']), null].map(feel)).toEqual(['sour', 'sour', 'bitter', 'balanced', '', '', '']);
  });
  it('is one short word, the one that matters most', () => {
    expect([taste(-1, 2), taste(0), taste(0, -2), taste(0, 1), taste(0, 0, ['drying']), null].map(tasteBrief)).toEqual(['A bit sour', 'Balanced', 'Weak', 'A bit intense', 'Drying', 'Choked']);
  });
});
