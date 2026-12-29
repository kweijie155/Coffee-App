import { describe, expect, it } from 'vitest';
import type { Bag, Bean, Shot } from '../storage/types';
import { bag, bean, logData, shot } from '../storage/testData';
import { insights } from './insights';
import { buildLog } from './learning';

const now = new Date(2026, 11, 30, 9);
const at = (day: number, minute = 0) => new Date(2026, 11, day, 8, minute).toISOString();
const taste = (extraction: number) => ({ extraction, strength: 0, flags: [], tasted_in: 'straight' as const });
let n = 0;
const pull = (day: number, minute: number, changes: Partial<Shot> = {}) => shot({ id: `s${n++}`, timestamp: at(day, minute), session_shot_index: minute === 0 ? 1 : 2, ...changes });
const find = (shots: Shot[], more: { bags?: Bag[]; beans?: Bean[] } = {}) => {
  const data = logData({ shots, ...more });
  return insights({ ...data, log: buildLog(data) }, now);
};
const only = (id: string, shots: Shot[], more = {}) => find(shots, more).find((f) => f.id === id);

describe('what the log says', () => {
  it('says nothing about an empty log', () => {
    expect(find([])).toEqual([]);
  });

  describe('how many shots a new bag takes', () => {
    const bags = [bag(), bag({ id: 'g2', created_at: '2026-12-12T02:00:00.000Z' }), bag({ id: 'g3', created_at: '2026-12-14T02:00:00.000Z' })];
    const bagOf = (id: string, day: number, tastes: number[]) => tastes.map((t, i) => pull(day + i, 0, { bag_id: id, taste: taste(t), grind_setting: 1.4 + (day + i) / 100 }));
    it('counts up to the first balanced one, bag by bag', () => {
      const f = only('dialing', [...bagOf('g1', 1, [-2, -1, 1, 0, 0]), ...bagOf('g2', 10, [-1, 0]), ...bagOf('g3', 15, [1, 0])], { bags })!;
      expect(f.picture).toEqual({ what: 'bags', bags: [4, 2, 2] });
      expect(f.says).toBe('A new bag takes you 2 shots until one is balanced. The first one took 4.');
      expect(f.from).toBe('From 3 bags');
    });
    it('leaves out a bag that isn\'t dialed in yet, and needs two that are', () => {
      expect(only('dialing', [...bagOf('g1', 1, [-1, 0]), ...bagOf('g2', 10, [-1, 1])], { bags })).toBeUndefined();
    });
    it('is glad about a bag that was right at once', () => {
      const f = only('dialing', [...bagOf('g1', 1, [0]), ...bagOf('g2', 10, [0])], { bags })!;
      expect(f.says).toBe('With a new bag your first shot is balanced already.');
    });
  });

  describe('the first shot of a session', () => {
    const sessions = (gap: number, days = [1, 2, 3, 4]) => days.flatMap((d) => [pull(d, 0, { time_s: 30 + gap }), pull(d, 5, { time_s: 30 })]);
    it('is compared with the next one, when the settings were the same', () => {
      const f = only('first', sessions(3))!;
      expect(f.says).toBe('Your first shot of a session runs 3 s slower than the next one with the same settings.');
      expect(f.from).toBe('From 4 sessions');
      expect(f.picture).toEqual({ what: 'first', next: 30, gap: 3 });
      expect(only('first', sessions(-2.5))!.says).toMatch(/runs 2\.5 s faster/);
    });
    it('takes out what more in the cup adds to the time', () => {
      const shots = [1, 2, 3].flatMap((d) => [pull(d, 0, { time_s: 32, yield_g: 45 }), pull(d, 5, { time_s: 31, yield_g: 43 })]);
      expect(only('first', shots)!.says).toMatch(/as long as the next one/);
    });
    it('says so when there is no difference', () => {
      expect(only('first', sessions(0.5))!.says).toBe('Your first shot of a session takes as long as the next one with the same settings.');
    });
    it('needs three sessions, and leaves out other settings, other bags and shots that choked', () => {
      expect(only('first', sessions(3, [1, 2]))).toBeUndefined();
      const others = [1, 2, 3].flatMap((d) => [pull(d, 0, { time_s: 33 }), pull(d, 5, d === 1 ? { grind_setting: 1.6 } : d === 2 ? { bag_id: 'g2' } : { taste: null })]);
      expect(only('first', others, { bags: [bag(), bag({ id: 'g2' })] })).toBeUndefined();
    });
  });

  describe('what a step on the dial is worth', () => {
    // Shots of one bag, each day a step finer: 10 % more flow time each
    const flow = (steps: number) => 7.5 + 23 * Math.exp(0.1 * steps);
    const ladder = (days: number[]) => days.map((d, i) => pull(d, 0, { grind_setting: 1.8 - i / 10, time_s: Math.round(flow(i) * 10) / 10, session_shot_index: 2, taste: taste(i % 2) }));
    it('is in seconds at the shot K pulled last, from pairs where only the grind changed', () => {
      const f = only('step', ladder([1, 2, 3, 4]))!;
      expect(f.says).toMatch(/^One step finer makes a shot run about [34](\.5)? s longer\.$/);
      expect(f.from).toBe('From 6 pairs of shots');
      expect(f.picture).toMatchObject({ what: 'step', time: Math.round(flow(3) * 10) / 10 });
    });
    it('needs three pairs', () => {
      expect(only('step', ladder([1, 2]))).toBeUndefined();
    });
  });

  describe('the days after roasting', () => {
    const roasted = '2026-12-01';
    const aged = (days: number[], more: Partial<Shot> = {}) => days.map((d) => pull(1 + d, 0, { grind_setting: 1.2 + d / 100, ...more }));
    it('are those of the balanced espressos, with all of them in the picture', () => {
      const f = only('days', [...aged([8, 10, 12, 13, 20]), ...aged([5, 6], { taste: taste(-1) })], { bags: [bag({ roast_date: roasted })] })!;
      expect(f.says).toBe('Your balanced espressos came 8 to 20 days after roasting, the middle one on day 12.');
      expect(f.from).toBe('From 5 balanced shots');
      expect(f.picture).toMatchObject({ what: 'days', last: 20 });
      expect((f.picture as { shots: { day: number; feel: string }[] }).shots.map((s) => [s.day, s.feel]).slice(0, 3)).toEqual([[5, 'sour'], [6, 'sour'], [8, 'balanced']]);
    });
    it('don\'t count days in the freezer', () => {
      const frozen = [bag({ roast_date: roasted, freezer: [{ in: '2026-12-05', out: '2026-12-10' }] })];
      expect(only('days', aged([12, 13, 14, 15, 16]), { bags: frozen })!.says).toMatch(/came 7 to 11 days/);
    });
    it('need five shots', () => {
      expect(only('days', aged([8, 9, 10, 11]))).toBeUndefined();
    });
  });

  describe('the ratio K likes', () => {
    const liked = (yields: number[], more: Partial<Shot> = {}) => yields.map((g, i) => pull(i + 1, 0, { yield_g: g, grind_setting: 1.2 + i / 100, ...more }));
    it('is there for each roast level with three balanced straight shots, next to the app\'s own', () => {
      const f = only('ratio', liked([45, 47, 46]))!;
      expect(f.says).toBe('You like light roasts at about 1:2.6. The app starts them at 1:2.5.');
      expect(f.from).toBe('From 3 balanced shots');
      expect(f.picture).toEqual({ what: 'ratio', roasts: [{ roast: 'light', ratio: 2.6, app: 2.5, shots: 3 }] });
    });
    it('says so when it is the app\'s own', () => {
      expect(only('ratio', liked([45, 45, 45]))!.says).toBe('You like light roasts at about 1:2.5, where the app starts them.');
    });
    it('puts more than one roast level in the picture', () => {
      const beans = [bean(), bean({ id: 'b2', roast_class_resolved: 'medium' })];
      const f = only('ratio', [...liked([45, 45, 45]), ...liked([36, 36, 36], { bean_id: 'b2', bag_id: 'g2' })], { beans, bags: [bag(), bag({ id: 'g2', bean_id: 'b2' })] })!;
      expect(f.says).toBe('The ratios you like, by roast level, and where the app starts.');
      expect((f.picture as { roasts: { roast: string }[] }).roasts.map((r) => r.roast)).toEqual(['light', 'medium']);
      expect(f.from).toBe('From 6 balanced shots');
    });
    it('leaves out milk drinks and too few', () => {
      expect(only('ratio', liked([45, 45, 45], { drink_type: 'milk' as Shot['drink_type'] }))).toBeUndefined();
      expect(only('ratio', liked([45, 45]))).toBeUndefined();
    });
  });
});
