// The collection of beans: one entry per coffee, whatever number of bags K bought.
import { describe, expect, it } from 'vitest';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { AppEvent, Bag, Bean, Brew, Shot } from '../storage/types';
import { chips, collection, pick, type Coffee } from './collection';
import { buildLog } from './learning';

const now = new Date(2026, 11, 22, 9);
const taste = (extraction: number) => ({ extraction, strength: 0, flags: [], tasted_in: 'straight' as const });
const of = (rows: { beans?: Bean[]; bags?: Bag[]; shots?: Shot[]; brews?: Brew[]; events?: AppEvent[] } = {}): Coffee[] => {
  const data = logData(rows);
  return collection({ ...data, log: buildLog(data) }, now);
};

describe('collection', () => {
  it('puts the bags of one coffee together, with all their shots', () => {
    const [coffee, ...others] = of({
      bags: [bag({ id: 'new', roast_date: '2026-12-15', created_at: '2026-12-20T02:00:00.000Z' }), bag({ id: 'old', status: 'finished' })],
      shots: [shot({ id: 's1', bag_id: 'old' }), shot({ id: 's2', bag_id: 'new', timestamp: '2026-12-21T01:00:00.000Z' })],
      brews: [brew({ bag_id: 'old' })],
    });
    expect(others).toEqual([]);
    expect(coffee).toMatchObject({ bean: { id: 'b1' }, roaster: { name: 'Test Roaster' }, bag: { id: 'new' }, state: 'active' });
    expect(coffee.bags.map((b) => b.id)).toEqual(['new', 'old']);
    expect(coffee.entries.map((e) => e.id)).toEqual(['s2', 'w1', 's1']);
  });
  it('shows the open bag before the frozen one, and that before a finished one, however old', () => {
    const three = [bag({ id: 'f', status: 'finished', created_at: '2026-12-21T00:00:00Z' }), bag({ id: 'z', status: 'frozen', created_at: '2026-12-20T00:00:00Z' }), bag({ id: 'a', created_at: '2026-12-01T00:00:00Z' })];
    expect(of({ bags: three })[0].bag.id).toBe('a');
    expect(of({ bags: three.slice(0, 2) })[0].bag.id).toBe('z');
    expect(of({ bags: [bag({ id: 'x', created_at: '2026-12-01T00:00:00Z' }), bag({ id: 'y', created_at: '2026-12-05T00:00:00Z' })] })[0].bag.id).toBe('y');
  });
  it('is not broken by a coffee without a bag', () => {
    expect(of({ beans: [bean(), bean({ id: 'b2' })] }).map((c) => c.bean.id)).toEqual(['b1']);
  });

  it('has a line for what worked: the last balanced shot, not the last one', () => {
    const [{ lines }] = of({ shots: [
      shot({ id: 's1', grind_setting: 1.55 }),
      shot({ id: 's2', grind_setting: 1.35, taste: taste(2), timestamp: '2026-12-21T01:00:00.000Z' }),
    ] });
    expect(lines).toMatchObject([{ kind: 'espresso', entry: { id: 's1' }, dialed: true }]);
  });
  it('has the last shot while nothing was balanced yet', () => {
    const [{ lines }] = of({ shots: [shot({ id: 's1', taste: taste(-2) }), shot({ id: 's2', taste: taste(-1), timestamp: '2026-12-21T01:00:00.000Z' })] });
    expect(lines).toMatchObject([{ kind: 'espresso', entry: { id: 's2' }, dialed: false }]);
  });
  it('knows since when a coffee is dialed in: its first balanced shot', () => {
    const [{ lines }] = of({ shots: [
      shot({ id: 's1', taste: taste(-1), timestamp: '2026-12-19T01:00:00.000Z' }),
      shot({ id: 's2', timestamp: '2026-12-20T01:00:00.000Z' }),
      shot({ id: 's3', timestamp: '2026-12-21T01:00:00.000Z' }),
    ] });
    expect(lines).toMatchObject([{ entry: { id: 's3' }, dialed: true, since: Date.parse('2026-12-20T01:00:00.000Z') }]);
  });
  it('has both lines when K makes both', () => {
    const [{ lines }] = of({ shots: [shot()], brews: [brew({ taste: { extraction: -1, strength: 0, flags: [] } })] });
    expect(lines).toMatchObject([{ kind: 'espresso', dialed: true }, { kind: 'filter', entry: { id: 'w1' }, dialed: false }]);
  });
  it('looks at an earlier bag when the new one is untouched', () => {
    const [{ lines }] = of({ bags: [bag({ id: 'new', created_at: '2026-12-20T02:00:00.000Z' }), bag({ id: 'old', status: 'finished' })], shots: [shot({ bag_id: 'old' })] });
    expect(lines).toMatchObject([{ entry: { id: 's1' }, dialed: true }]);
  });
  it('has one empty line for a coffee nobody brewed, by what it is meant for', () => {
    expect(of()[0].lines).toEqual([{ kind: 'espresso', entry: null, dialed: false, since: null }]);
    expect(of({ beans: [bean({ intended_use: 'filter' })] })[0].lines).toEqual([{ kind: 'filter', entry: null, dialed: false, since: null }]);
  });
  it('shows no grind from before the burrs were moved', () => {
    const [{ lines, entries }] = of({ shots: [shot()], events: [{ id: 'e', type: 're_anchor', at: '2026-12-21T00:00:00.000Z' }] });
    expect(lines).toEqual([{ kind: 'espresso', entry: null, dialed: false, since: null }]);
    expect(entries).toHaveLength(1);
  });
});

const many = () => of({
  beans: [
    bean({ id: 'a', coffee_name: 'Kochere', tasting_notes: 'Jasmine, lemon', buy_again: true }),
    bean({ id: 'b', coffee_name: 'Finca El Árbol', origin_country: 'Colombia', process_normalised: 'natural', tasting_notes: 'Strawberry, cocoa' }),
    bean({ id: 'c', coffee_name: 'Guji', process_normalised: 'natural', tasting_notes: 'Blueberry jam, raspberry' }),
  ],
  bags: [
    bag({ id: 'ga', bean_id: 'a', roast_date: '2026-12-01', created_at: '2026-12-05T00:00:00Z' }),
    bag({ id: 'gb', bean_id: 'b', roast_date: '2026-12-15', created_at: '2026-12-18T00:00:00Z' }),
    bag({ id: 'gc', bean_id: 'c', roast_date: '2026-12-10', created_at: '2026-12-12T00:00:00Z' }),
  ],
  shots: [shot({ bean_id: 'a', bag_id: 'ga', timestamp: '2026-12-21T01:00:00.000Z' })],
});
const ids = (coffees: Coffee[]) => coffees.map((c) => c.bean.id).join('');
const by = { chip: null, text: '', order: 'last' as const };

describe('order, search and chips', () => {
  it('puts the coffee used last first; a new bag counts as used', () => {
    expect(ids(pick(many(), by))).toBe('abc');
    expect(ids(pick(many(), { ...by, order: 'fresh' }))).toBe('bca');
    expect(ids(pick(many(), { ...by, order: 'name' }))).toBe('bca');
  });
  it('finds words in any field, without capitals or accents', () => {
    expect(ids(pick(many(), { ...by, text: 'arbol' }))).toBe('b');
    expect(ids(pick(many(), { ...by, text: '  ETHIOPIA natural ' }))).toBe('c');
    expect(ids(pick(many(), { ...by, text: 'test roaster' }))).toBe('abc');
    expect(ids(pick(many(), { ...by, text: 'jasm' }))).toBe('a');
    expect(ids(pick(many(), { ...by, text: 'robusta' }))).toBe('');
  });
  it('has chips only for what some have and others don\'t', () => {
    const labels = chips(many()).map((c) => `${c.label} ${c.count}`);
    expect(labels).toEqual(['Buy again 1', 'At its best 2', 'Dialed in 1', 'Espresso 1', 'Natural 2', 'Washed 1', 'Ethiopia 2', 'Red berries 2']);
    expect(chips(of())).toEqual([]);
  });
  it('keeps what a chip says it keeps', () => {
    for (const chip of chips(many())) expect(pick(many(), { ...by, chip: chip.id }), chip.label).toHaveLength(chip.count);
    expect(ids(pick(many(), { ...by, chip: 'process natural' }))).toBe('bc');
  });
  it('has chips for how the beans are now, but not for a finished bag', () => {
    const one = (id: string, roast_date: string, c: Partial<Bag> = {}) => bag({ id: `g${id}`, bean_id: id, roast_date, ...c });
    const coffees = of({
      beans: ['a', 'b', 'c', 'd'].map((id) => bean({ id, coffee_name: id })),
      bags: [one('a', '2026-12-10'), one('b', '2026-12-20'), one('c', '2026-11-01', { net_weight_g: 60 }), one('d', '2026-12-10', { status: 'finished', net_weight_g: 20 })],
      shots: [shot({ bean_id: 'c', bag_id: 'gc' })],
    });
    const chipOf = (id: string) => chips(coffees).filter((c) => ids(pick(coffees, { ...by, chip: c.id })).includes(id)).map((c) => c.label);
    expect(chipOf('a')).toEqual(['At its best']);
    expect(chipOf('b')).toEqual(['Resting']);
    expect(chipOf('c')).toContain('Nearly empty'); // 42 g, 18 g a cup
    expect(chipOf('d')).toEqual([]);
  });
  it('ignores a chip that is gone', () => {
    expect(ids(pick(many(), { ...by, chip: 'country Kenya' }))).toBe('abc');
  });
});
