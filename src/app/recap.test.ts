import { describe, expect, it } from 'vitest';
import type { Shot } from '../storage/types';
import { bean, brew, logData, shot } from '../storage/testData';
import { around, inWords, monthsWith, recap, stats } from './recap';

const now = new Date(2026, 11, 22, 9, 30);
const at = (day: number, hour = 8, month = 11) => new Date(2026, month, day, hour, 10).toISOString();
const taste = (extraction: number) => ({ extraction, strength: 0, flags: [], tasted_in: 'straight' as const });
let n = 0;
const pull = (day: number, changes: Partial<Shot> = {}, hour = 8) => shot({ id: `s${n++}`, timestamp: at(day, hour), ...changes });
const pour = (day: number, changes = {}, hour = 15) => brew({ id: `w${n++}`, timestamp: at(day, hour), ...changes });
const of = (entries: { shots?: Shot[]; brews?: ReturnType<typeof brew>[] }, month = '2026-12', beans = [bean()]) => recap(logData({ beans, ...entries }), month, now);

describe('the month', () => {
  it('counts cups, days and grams, and leaves the other months out', () => {
    const r = of({ shots: [pull(1), pull(1, {}, 9), pull(5), pull(30, { timestamp: at(30, 8, 10) })], brews: [pour(5), pour(1, { timestamp: at(1, 8, 0) })] });
    expect(r).toMatchObject({ month: '2026-12', running: true, cups: 4, shots: 3, brews: 1, used: 2, grams: 3 * 18 + 15, coffees: 1 });
    expect(r.days).toHaveLength(31);
    expect(r.days.map((d) => d.cups).slice(0, 6)).toEqual([2, 0, 0, 0, 2, 0]);
  });
  it('has nothing for the days that are still to come', () => {
    const { days } = of({ shots: [pull(3)] });
    expect(days[21]).toMatchObject({ date: '2026-12-22', cups: 0 });
    expect(days[22]).toMatchObject({ date: '2026-12-23', cups: null });
    const past = of({ shots: [pull(3, { timestamp: at(3, 8, 10) })] }, '2026-11');
    expect(past.running).toBe(false);
    expect(past.days.every((d) => d.cups !== null)).toBe(true);
    expect(past.days).toHaveLength(30);
  });
  it('knows its first and its last day, by the phone\'s own clock', () => {
    const r = of({ shots: [pull(1, { timestamp: new Date(2026, 10, 1, 0, 1).toISOString() }), pull(30, { timestamp: new Date(2026, 10, 30, 23, 59).toISOString() }), pull(31, { timestamp: new Date(2026, 9, 31, 23, 59).toISOString() }), pull(1, { timestamp: new Date(2026, 11, 1, 0, 0).toISOString() })] }, '2026-11');
    expect(r.cups).toBe(2);
    expect([r.days[0].cups, r.days[29].cups]).toEqual([1, 1]);
  });
  it('doesn\'t call a shot that choked a cup, but counts its coffee', () => {
    const r = of({ shots: [pull(2), pull(4, { taste: null, yield_g: 3 })] });
    expect(r).toMatchObject({ cups: 1, shots: 1, used: 1, grams: 36 });
    expect(r.ratio).toBe(2.5);
  });
  it('finds the longest run of days, and of two the later one', () => {
    expect(of({ shots: [2, 3, 5, 6, 7, 9].map((d) => pull(d)) }).run).toEqual({ days: 3, from: '2026-12-05', to: '2026-12-07' });
    expect(of({ shots: [2, 3, 6, 7].map((d) => pull(d)) }).run).toEqual({ days: 2, from: '2026-12-06', to: '2026-12-07' });
    expect(of({ shots: [2, 4, 6].map((d) => pull(d)) }).run).toBeNull();
  });
  it('takes an evening and the morning after as two days', () => {
    const late = [new Date(2026, 11, 2, 23, 50), new Date(2026, 11, 3, 0, 10)].map((t, i) => shot({ id: `l${i}`, timestamp: t.toISOString() }));
    expect(of({ shots: late })).toMatchObject({ used: 2, run: { days: 2 } });
  });
  it('counts the balanced ones the way the last two weeks do', () => {
    const r = of({ shots: [pull(1), pull(2, { taste: taste(-1) })], brews: [pour(3), pour(4, { taste: { extraction: 0, strength: -1, flags: [] } })] });
    expect(r.balanced).toBe(2);
  });
  it('has the middle ratio of the espressos, or of the filters when there is no espresso', () => {
    expect(of({ shots: [36, 45, 54].map((g, i) => pull(i + 1, { yield_g: g })) }).ratio).toBe(2.5);
    expect(of({ shots: [36, 45].map((g, i) => pull(i + 1, { yield_g: g })) }).ratio).toBe(2.3);
    expect(of({ brews: [pour(2)] }).ratio).toBe(16.7);
  });
  it('names the hour of most cups, once there are three in it', () => {
    expect(of({ shots: [pull(1), pull(2), pull(3), pull(4, {}, 15)] }).hour).toBe(8);
    expect(of({ shots: [pull(1), pull(2), pull(4, {}, 15)] }).hour).toBeNull();
  });
  it('names the coffee of the month: most cups, then most balanced, then the last one', () => {
    const beans = [bean(), bean({ id: 'b2', coffee_name: 'Guji' })];
    const two = { bean_id: 'b2' };
    expect(of({ shots: [pull(1), pull(2, two), pull(3, two)] }, undefined, beans).coffee).toMatchObject({ bean: { id: 'b2' }, cups: 2, balanced: 2 });
    expect(of({ shots: [pull(1), pull(2, { ...two, taste: taste(1) })] }, undefined, beans).coffee).toMatchObject({ bean: { id: 'b1' }, cups: 1 });
    expect(of({ shots: [pull(1), pull(2, two)] }, undefined, beans).coffee).toMatchObject({ bean: { id: 'b2' } });
    expect(of({ shots: [pull(1), pull(2, two), pull(3, two)] }, undefined, beans).all.map((c) => [c.bean.id, c.cups])).toEqual([['b2', 2], ['b1', 1]]);
  });
  it('gives every day the coffee K had most of', () => {
    const beans = [bean(), bean({ id: 'b2', roast_class_resolved: 'dark' })];
    const { days } = of({ shots: [pull(1), pull(1, { bean_id: 'b2' }, 9), pull(1, { bean_id: 'b2' }, 10), pull(3)] }, undefined, beans);
    expect(days.map((d) => d.bean?.id).slice(0, 3)).toEqual(['b2', undefined, 'b1']);
  });
  it('can be empty', () => {
    const r = of({}, '2026-10');
    expect(r).toMatchObject({ cups: 0, used: 0, run: null, grams: 0, ratio: null, hour: null, coffee: null, coffees: 0, all: [] });
    expect(stats(r)).toEqual([]);
  });
});

describe('the months to look at', () => {
  const entries = [pull(1), pull(3, { timestamp: at(3, 8, 9) }), pull(4, { timestamp: at(4, 8, 9) })];
  it('are the ones with a cup, the newest first, and always the running one', () => {
    expect(monthsWith(entries, now)).toEqual(['2026-12', '2026-10']);
    expect(monthsWith(entries.slice(1), now)).toEqual(['2026-12', '2026-10']);
  });
  it('know the one before and the one after', () => {
    expect(around(['2026-12', '2026-10', '2026-09'], '2026-10')).toEqual({ before: '2026-09', after: '2026-12' });
    expect(around(['2026-12', '2026-10'], '2026-12')).toEqual({ before: '2026-10', after: null });
  });
});

describe('the month in words', () => {
  it('has short facts for the picture', () => {
    const r = of({ shots: [1, 2, 3, 4].map((d) => pull(d)), brews: [pour(9)] });
    expect(stats(r)).toEqual([['5', 'balanced'], ['4 days', 'in a row'], ['87 g', 'of coffee'], ['1:2.5', 'usual ratio'], ['8 am', 'coffee time'], ['1', 'coffee']]);
  });
  it('says 12 pm at noon and 12 am at midnight', () => {
    const hour = (h: number) => stats(of({ shots: [1, 2, 3].map((d) => pull(d, {}, h)) })).find(([, what]) => what === 'coffee time')![0];
    expect([hour(12), hour(0), hour(13)]).toEqual(['12 pm', '12 am', '1 pm']);
  });
  it('writes a kilogram as one', () => {
    expect(stats(of({ shots: Array.from({ length: 60 }, (_, i) => pull(1 + (i % 20))) })).find(([, what]) => what === 'of coffee')![0]).toBe('1.1 kg');
  });
  it('says all of it in one sentence for VoiceOver', () => {
    const r = of({ shots: [1, 2, 3, 4].map((d) => pull(d)), brews: [pour(9)] });
    expect(inWords(r, 'Kochere')).toBe('December 2026 so far: 5 cups on 5 days. 5 balanced. 4 days in a row. 87 g of coffee. 1:2.5 usual ratio. 8 am coffee time. 1 coffee. Coffee of the month: Kochere, 5 cups.');
    expect(inWords(of({ shots: [pull(3, { timestamp: at(3, 8, 10) })] }, '2026-11'), 'Kochere')).toMatch(/^November 2026: 1 cup on 1 day\. 1 balanced\./);
  });
});
