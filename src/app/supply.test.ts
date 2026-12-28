import { describe, expect, it } from 'vitest';
import { bag, bean, brew, shot } from '../storage/testData';
import type { Bag, Brew, Shot } from '../storage/types';
import { isLow, leftWords, shelfSupply, supplyOf } from './supply';

const now = new Date(2026, 11, 22, 9);
const at = (day: number, hour = 8) => new Date(2026, 11, day, hour).toISOString();
let n = 0;
const shots = (...days: number[]): Shot[] => days.map((d) => shot({ id: `s${n++}`, timestamp: at(d), dose_g: 18 }));
const brewed = (day: number, c: Partial<Brew> = {}) => brew({ id: `w${n++}`, timestamp: at(day), dose_g: 15, ...c });
const of = (entries: (Shot | Brew)[], b: Partial<Bag> = {}, roast = bean()) => supplyOf(bag(b), roast, entries, now);

describe('what is left in a bag', () => {
  it('takes off what each shot and brew of the bag used', () => {
    const s = of([...shots(12, 13, 14, 15), brewed(16), shot({ id: 'other', bag_id: 'g2' })])!;
    expect(s.g).toBe(250 - 4 * 18 - 15);
    expect(s.share).toBeCloseTo(163 / 250, 10);
    expect(s.cups).toBe(9); // at 17.4 g each, as in this bag so far
  });
  it('counts the cups of a new bag by what K used lately', () => {
    expect(of([])).toMatchObject({ g: 250, share: 1, cups: null, until: null, roast_by: null, late: 0 });
    expect(of(shots(20).map((s) => ({ ...s, bag_id: 'g2' })))).toMatchObject({ g: 250, cups: 13 });
  });
  it('says nothing about a bag without a weight, or one that is finished', () => {
    expect(of(shots(12), { net_weight_g: null })).toBeNull();
    expect(of(shots(12), { status: 'finished' })).toBeNull();
  });
  it('is never less than nothing', () => {
    expect(of(shots(12, 13, 14), { net_weight_g: 40 })).toMatchObject({ g: 0, share: 0, cups: 0, until: null });
  });
  it('goes on from what K weighed, also without a weight on the bag', () => {
    const weighed = { g: 100, at: at(15, 12) };
    expect(of(shots(12, 13, 14, 15, 16), { weighed })).toMatchObject({ g: 82, share: 82 / 250 });
    expect(of(shots(12, 16), { weighed, net_weight_g: null })).toMatchObject({ g: 82, share: 0.82 });
  });
});

describe('how long it lasts', () => {
  const six = () => shots(15, 15, 18, 18, 21, 21);
  it('goes by what K used since the first cup, up to two weeks', () => {
    // 108 g in the 8 days from 15 to 22 December: 13.5 g a day. 142 g last 10 more days.
    expect(of(six())).toMatchObject({ g: 142, until: '2027-01-01' });
    // The ones of the 1st are more than two weeks ago: 108 g in 14 days.
    expect(of([...shots(1, 1), ...six()], { net_weight_g: 286 })).toMatchObject({ g: 142, until: '2027-01-09' });
  });
  it('needs cups on three days', () => {
    expect(of(shots(20, 20, 21, 21))).toMatchObject({ until: null, roast_by: null });
  });
  it('says when the next one has to be roasted, so that it has rested on the first day without', () => {
    expect(of(six())!.roast_by).toBe('2026-12-26'); // light: 7 days before 2 January
    expect(of(six(), {}, bean({ roast_class_resolved: 'dark' }))!.roast_by).toBe('2026-12-31');
  });
  it('does not run out in the freezer', () => {
    expect(of(six(), { status: 'frozen', freezer: [{ in: '2026-12-21', out: null }] })).toMatchObject({ g: 142, until: null, roast_by: null, late: 0 });
  });
  it('says how many cups come after the best days', () => {
    // Day 21 today is the last good one for a light roast. 13.5 g go today, 128.5 g later.
    expect(of(six())!.late).toBe(7);
    expect(of(six(), { roast_date: '2026-12-14' })!.late).toBe(0);
    expect(of(six(), { roast_date: '2026-11-20' })!.late).toBe(0); // past it already, so there is nothing to save
  });
});

describe('words', () => {
  const words = (g: number, dose: number | null) => leftWords({ g, share: 0, cups: dose && Math.floor(g / dose) });
  it('says it in cups, or in grams while the app does not know the dose', () => {
    expect(words(163, 17.4)).toBe('About 9 cups left');
    expect(words(20, 18)).toBe('About 1 cup left');
    expect(words(12, 18)).toBe('Less than a cup left');
    expect(words(0, 18)).toBe('Should be empty');
    expect(words(250, null)).toBe('250\u00a0g left');
  });
  it('is low at three cups', () => {
    expect([0, 3, 4, null].map((cups) => isLow({ g: 50, share: 0.2, cups }))).toEqual([true, true, false, false]);
  });
});

describe('the whole shelf', () => {
  const light = bean({ id: 'b1' });
  const dark = bean({ id: 'b2', roast_class_resolved: 'dark' });
  const beans = new Map([light, dark].map((b) => [b.id, b]));
  const a = bag({ id: 'g1', bean_id: 'b1' });
  const b = bag({ id: 'g2', bean_id: 'b2' });
  const used = [...shots(15, 15, 18, 18, 21, 21), ...shots(16, 19).map((s) => ({ ...s, bag_id: 'g2', bean_id: 'b2' }))];
  const shelf = (bags: Bag[], s = used) => shelfSupply({ bags, beans, shots: s, brews: [] }, now);
  it('adds up the open bags, and goes by everything K used', () => {
    // 142 + 214 = 356 g, at 144 g in 8 days: 18 g a day.
    expect(shelf([a, b])).toMatchObject({ g: 356, share: 356 / 500, days: 19, until: '2027-01-10', frozen_g: 0 });
  });
  it('asks for the rest of the roast K drinks most', () => {
    expect(shelf([a, b])).toMatchObject({ roast: 'light', rest: 7, roast_by: '2027-01-04', soon: false });
  });
  it('is time to buy once that day is there', () => {
    expect(shelf([{ ...a, net_weight_g: 200 }])).toMatchObject({ g: 92, until: '2026-12-27', roast_by: '2026-12-21', soon: true });
  });
  it('keeps the freezer apart', () => {
    expect(shelf([a, { ...b, status: 'frozen' }])).toMatchObject({ g: 142, frozen_g: 214 });
  });
  it('says nothing when it does not know enough', () => {
    expect(shelf([a, { ...b, net_weight_g: null }])).toBeNull();
    expect(shelf([])).toBeNull();
    expect(shelf([a], shots(21, 22))).toBeNull();
    expect(shelf([{ ...a, status: 'finished' }])).toBeNull();
  });
});
