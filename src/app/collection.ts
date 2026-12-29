// The collection of beans: one entry per coffee, with all bags K bought of it and
// everything that was brewed from them. The Beans tab draws it.
import type { Bag, Bean, Brew, Roaster, Shot } from '../storage/types';
import type { Data } from './data';
import { isBalancedBrew } from './filterLearning';
import { flavours, type FlavourName } from './flavours';
import { freshness, type Freshness } from './freshness';
import { isBalancedShot, isSince } from './learning';
import { ms, newestFirst, type LogEntry } from './log';
import { isLow, supplyOf, type Supply } from './supply';
import { PROCESS, ROAST } from './words';

export interface Line {
  kind: 'espresso' | 'filter';
  entry: LogEntry | null; // the last balanced one, else the last one. null: not brewed yet
  dialed: boolean;
  since: number | null; // when the first balanced one was made, in milliseconds
}
export interface Coffee {
  bean: Bean;
  roaster: Roaster | null;
  bag: Bag; // the one to look at: open, else frozen, else the last one finished
  bags: Bag[]; // that one first
  state: Bag['status'];
  entries: LogEntry[]; // newest first
  lines: Line[]; // at least one
  fresh: Freshness; // how old the beans of that bag are
  left: Supply | null; // how many of them are left. null: finished, or its weight isn't known
  last: number; // when it was used last, in milliseconds. A new bag counts
}

const NEAR = { active: 0, frozen: 1, finished: 2 };
export const isShot = (e: LogEntry): e is Shot => 'yield_g' in e;

export function collection({ beans, roasters, bags, shots, brews, log }: Pick<Data, 'beans' | 'roasters' | 'bags' | 'shots' | 'brews' | 'log'>, now: Date): Coffee[] {
  const all = newestFirst(shots, brews);
  return [...beans.values()].flatMap((bean) => {
    const mine = bags.filter((b) => b.bean_id === bean.id).sort((a, b) => NEAR[a.status] - NEAR[b.status] || ms(b.created_at) - ms(a.created_at));
    if (!mine.length) return [];
    const [bag] = mine;
    const entries = all.filter((e) => e.bean_id === bean.id);
    const counts = entries.filter((e) => isSince(log, e));
    const line = (kind: Line['kind'], from: LogEntry[]): Line => {
      const ofBag = from.filter((e) => e.bag_id === bag.id);
      const tried = ofBag.length ? ofBag : from;
      const good = tried.filter((e) => (isShot(e) ? isBalancedShot(log, e) : isBalancedBrew(log.filter, e)));
      return { kind, entry: good[0] ?? tried[0] ?? null, dialed: good.length > 0, since: good.length ? ms(good.at(-1)!.timestamp) : null };
    };
    const [pulled, brewed] = [counts.filter(isShot), counts.filter((e): e is Brew => !isShot(e))];
    const lines = [...(pulled.length ? [line('espresso', pulled)] : []), ...(brewed.length ? [line('filter', brewed)] : [])];
    return [{
      bean, bag, bags: mine, state: bag.status, entries,
      roaster: roasters.find((r) => r.id === bean.roaster_id) ?? null,
      lines: lines.length ? lines : [line(bean.intended_use === 'filter' ? 'filter' : 'espresso', [])],
      fresh: freshness(bean, bag, now),
      left: supplyOf(bag, bean, all, now),
      last: Math.max(ms(bag.created_at), entries.length ? ms(entries[0].timestamp) : 0),
    }];
  });
}

// --- Finding one ------------------------------------------------------------------

export interface Chip { id: string; label: string; count: number }
export type Order = 'last' | 'fresh' | 'name';

const FLAVOUR: Record<FlavourName, string> = {
  flower: 'Floral', citrus: 'Citrus', berry: 'Red berries', blueberry: 'Dark berries', peach: 'Stone fruit', tropical: 'Tropical', apple: 'Apple and pear',
  grape: 'Grape and wine', chocolate: 'Chocolate', nut: 'Nutty', caramel: 'Caramel', spice: 'Spice', tea: 'Tea', wood: 'Wood and smoke',
};
const IN_GROUP = 2; // coffees that share a country or a flavour, before it is worth a chip

// What each chip keeps. The coffees decide which chips there are, so there is
// nothing for K to fill in.
const groupsOf = ({ bean, lines, entries, state, fresh, left }: Coffee): Record<string, string> => ({
  ...(bean.buy_again && { again: 'Buy again' }),
  ...(state === 'active' && fresh.state === 'best' && { best: 'At its best' }),
  ...(state === 'active' && fresh.state === 'resting' && { resting: 'Resting' }),
  ...(state === 'active' && left && isLow(left) && { low: 'Nearly empty' }),
  ...(lines.some((l) => l.dialed) && { dialed: 'Dialed in' }),
  ...(entries.some(isShot) && { espresso: 'Espresso' }),
  ...(entries.some((e) => !isShot(e)) && { filter: 'Filter' }),
  [`process ${bean.process_normalised}`]: PROCESS[bean.process_normalised],
  ...(bean.origin_country && { [`country ${bean.origin_country}`]: bean.origin_country }),
  ...Object.fromEntries(flavours(bean.tasting_notes).flatMap(({ picture }) => (picture ? [[`flavour ${picture}`, FLAVOUR[picture]]] : []))),
});
const RANK = ['again', 'best', 'resting', 'low', 'dialed', 'espresso', 'filter', 'process', 'country', 'flavour'];
const rank = (id: string) => RANK.indexOf(id.split(' ')[0]);

export function chips(coffees: Coffee[]): Chip[] {
  const found = new Map<string, Chip>();
  for (const coffee of coffees) for (const [id, label] of Object.entries(groupsOf(coffee))) found.set(id, { id, label, count: (found.get(id)?.count ?? 0) + 1 });
  return [...found.values()]
    .filter(({ id, count }) => count < coffees.length && count >= (rank(id) >= RANK.indexOf('country') ? IN_GROUP : 1))
    .sort((a, b) => rank(a.id) - rank(b.id) || b.count - a.count || a.label.localeCompare(b.label));
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const said = ({ bean, roaster }: Coffee) => plain([
  bean.coffee_name, roaster?.name, bean.origin_country, bean.region, bean.producer_or_farm, bean.variety, bean.tasting_notes, bean.notes, PROCESS[bean.process_normalised], ROAST[bean.roast_class_resolved], ...bean.species,
].filter(Boolean).join(' '));

const ORDER: Record<Order, (a: Coffee, b: Coffee) => number> = {
  last: (a, b) => b.last - a.last,
  fresh: (a, b) => a.fresh.day - b.fresh.day || b.last - a.last,
  name: (a, b) => a.bean.coffee_name.localeCompare(b.bean.coffee_name),
};

export function pick(coffees: Coffee[], { chip, text, order }: { chip: string | null; text: string; order: Order }): Coffee[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  const group = chips(coffees).some((c) => c.id === chip) ? chip : null;
  return coffees
    .filter((c) => (group === null || group in groupsOf(c)) && (!words.length || words.every((w) => said(c).includes(w))))
    .sort(ORDER[order]);
}
