import { describe, expect, it } from 'vitest';
import { brew, shot } from '../storage/testData';
import { lastDays, nearest } from './lastDays';

const now = new Date('2026-12-22T09:30:00');
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString();
const taste = (extraction: number) => ({ extraction, strength: 0, flags: [], tasted_in: 'straight' as const });

describe('the last two weeks', () => {
  it('are fourteen days, and today is the last', () => {
    const days = lastDays([shot({ id: 'today', timestamp: at(22, 8) }), shot({ id: 'first', timestamp: at(9, 0) }), shot({ id: 'before', timestamp: at(8, 23) })], now);
    expect(days!.beads.map((b) => [b.entry.id, b.day])).toEqual([['first', 0], ['today', 13]]);
    expect(days!.first).toBe('2026-12-09');
  });
  it('go by the phone\'s own calendar, not by 24 hours', () => {
    expect(lastDays([shot({ timestamp: new Date(2026, 11, 21, 23, 59).toISOString() })], now)!.beads[0].day).toBe(12);
  });
  it('keep the order of a day: the earliest is the first of its cups', () => {
    const days = lastDays([shot({ id: 'b', timestamp: at(20, 9) }), brew({ id: 'c', timestamp: at(20, 15) }), shot({ id: 'a', timestamp: at(20, 8) }), shot({ id: 'd', timestamp: at(21) })], now)!;
    expect(days.beads.map((b) => [b.entry.id, b.day, b.nth, b.of])).toEqual([['a', 11, 0, 3], ['b', 11, 1, 3], ['c', 11, 2, 3], ['d', 12, 0, 1]]);
  });
  it('say how each one tasted, and nothing for one that choked', () => {
    const days = lastDays([shot({ timestamp: at(18), taste: taste(-2) }), shot({ timestamp: at(19), taste: taste(1) }), shot({ timestamp: at(20), taste: null })], now)!;
    expect(days.beads.map((b) => [b.taste, b.feel])).toEqual([[-2, 'sour'], [1, 'bitter'], [null, '']]);
  });
  it('add up what was made and what was balanced', () => {
    const days = lastDays([shot({ timestamp: at(18), taste: taste(-1) }), shot({ timestamp: at(19), taste: taste(0) }), brew({ timestamp: at(20), taste: { extraction: 0, strength: 0, flags: [] } }), shot({ timestamp: at(1), taste: taste(0) })], now)!;
    expect(days.words).toBe('2 shots and 1 brew, 2 balanced');
  });
  it('leave out what there is none of', () => {
    const words = (...entries: Parameters<typeof lastDays>[0]) => lastDays(entries, now)!.words;
    expect(words(shot({ timestamp: at(20), taste: taste(1) }))).toBe('1 shot, none balanced');
    expect(words(brew({ timestamp: at(20), taste: { extraction: 0, strength: 0, flags: [] } }))).toBe('1 brew, balanced');
    expect(words(...[18, 19].map((d) => brew({ id: `${d}`, timestamp: at(d), taste: { extraction: 0, strength: 0, flags: [] } })))).toBe('2 brews, all balanced');
  });
  it('are nothing without a shot or a brew in them, or with one from after today', () => {
    expect(lastDays([], now)).toBeNull();
    expect(lastDays([shot({ timestamp: at(3) })], now)).toBeNull();
    expect(lastDays([shot({ timestamp: at(24) })], now)).toBeNull();
  });
});
it('finds the cup nearest to the finger, and none when that is far away', () => {
  const beads = [{ x: 100, y: 50 }, { x: 106, y: 50 }, { x: 106, y: 70 }];
  expect(nearest(beads, 101, 52)).toBe(0);
  expect(nearest(beads, 104, 52)).toBe(1); // over the tap area of the first one too
  expect(nearest(beads, 108, 88)).toBe(2);
  expect(nearest(beads, 160, 50)).toBe(-1);
  expect(nearest([], 100, 50)).toBe(-1);
});
