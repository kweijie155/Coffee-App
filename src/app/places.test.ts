import { describe, expect, it } from 'vitest';
import { BLEND, glossary, originAltitudes, OTHER } from '../parser/glossary';
import { bean } from '../storage/testData';
import { about, FRAME, grown, HOME, LIGHT, nearest, onMap, PIN, pinOn, PLACES, placeOf, REGIONS, shortName, wayHome, type RegionId } from './places';
import { dotsOf, LAND, WORLD } from './worldDots';

const from = (id: string, origin_country: string | null) => ({ bean: bean({ id, origin_country }) });

describe('the places on the map', () => {
  it('has one for every origin K can choose', () => {
    for (const origin of Object.keys(originAltitudes(glossary))) expect(placeOf(origin), origin).toBeTruthy();
  });
  it('gives each of them dots of its own, around where most of its coffee grows', () => {
    for (const p of PLACES) {
      const near = Math.min(...dotsOf(p.dots).map(([x, y]) => Math.hypot(x - p.at[0], y - p.at[1])));
      expect(near, p.name).toBeLessThan(2.5);
    }
    expect(new Set(PLACES.map((p) => p.dots)).size).toBe(PLACES.length);
  });
  it('draws no country it does not know', () => {
    const known = new Set([LAND, ' ', ...PLACES.map((p) => p.dots)]);
    expect([...new Set(WORLD.join(''))].filter((c) => !known.has(c))).toEqual([]);
  });
  it('finds the place of a name without its island or province, from older data', () => {
    expect(placeOf('Indonesia')?.name).toBe('Indonesia (Sumatra)');
    expect(placeOf('China')?.name).toBe('China (Yunnan)');
    expect(placeOf('Vietnam (robusta)')?.name).toBe('Vietnam');
    expect(placeOf('Atlantis')).toBeUndefined();
  });
  it('writes a short name on the map', () => {
    expect(shortName(placeOf('Indonesia (Java)')!)).toBe('Java');
    expect(shortName(placeOf('Kenya')!)).toBe('Kenya');
  });
});

describe('where the coffees grew', () => {
  const g = grown([from('a', 'Ethiopia'), from('b', 'Kenya'), from('c', 'Ethiopia'), from('d', BLEND), from('e', OTHER), from('f', null), from('g', 'Atlantis')]);
  it('counts the coffees of each place', () => {
    expect([...g.lit].map(([name, coffees]) => [name, coffees.map((c) => c.bean.id)])).toEqual([['Ethiopia', ['a', 'c']], ['Kenya', ['b']]]);
  });
  it('keeps blends, other countries and coffees without an origin apart', () => {
    expect(g.blends.map((c) => c.bean.id)).toEqual(['d']);
    expect(g.elsewhere.map((c) => c.bean.id)).toEqual(['e', 'g']);
    expect(g.unknown.map((c) => c.bean.id)).toEqual(['f']);
  });
});

describe('a place K had no coffee from yet', () => {
  it('has the regions that can stand on a bag, and how high it grows', () => {
    expect(about(placeOf('Kenya')!)).toEqual({ regions: ['Nyeri', 'Kirinyaga', 'Embu', 'Kiambu'], metres: [1500, 2100] });
  });
  it('leaves out other spellings and other scripts', () => {
    expect(about(placeOf('Vietnam')!).regions).toEqual(['Cau Dat', 'Son La', 'Da Lat', 'Dak Lak']);
    expect(about(placeOf('Yemen')!).regions).toEqual(['Haraz', 'Bani Matar']);
    expect(about(placeOf('India')!).regions).toEqual(['Chikmagalur', 'Coorg', 'Baba Budangiri', 'Karnataka']);
    expect(about(placeOf('Ethiopia')!).regions).toEqual(['Yirgacheffe', 'Guji', 'Sidama', 'Gedeo']);
    expect(about(placeOf('China (Yunnan)')!).regions).toEqual(['Baoshan', 'Pu\'er', 'Lincang', 'Menglian']);
  });
  it('takes in both kinds of Vietnam', () => {
    expect(about(placeOf('Vietnam')!).metres).toEqual([400, 1600]);
  });
});

const regions = Object.keys(REGIONS).filter((id) => id !== 'world') as RegionId[];
// Where each name of a region stands on its map
const namesOf = (region: RegionId) => [
  ...PLACES.filter((p) => p.region === region).map((p) => ({ name: p.name, words: shortName(p), label: p.label })),
  ...(region === HOME.region ? [{ name: 'home', words: 'home', label: HOME.label }] : []),
].map(({ name, words, label: [x, y, anchor] }) => {
  const width = words.length * 7.4;
  const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  return { name, left, right: left + width, top: y - 11, bottom: y + 3 };
});

describe('the map', () => {
  it('shows each place of a region inside the frame', () => {
    for (const p of PLACES) {
      const [x, y] = onMap(p.at, REGIONS[p.region].view);
      expect(x, p.name).toBeGreaterThan(12);
      expect(x, p.name).toBeLessThan(FRAME.width - 12);
      expect(y, p.name).toBeGreaterThan(12);
      expect(y, p.name).toBeLessThan(FRAME.height - 12);
    }
  });
  it('writes the names of a region beside each other, not over each other', () => {
    for (const region of regions) {
      const boxes = namesOf(region);
      for (const a of boxes) {
        expect(a.left, a.name).toBeGreaterThanOrEqual(4);
        expect(a.right, a.name).toBeLessThanOrEqual(FRAME.width - 4);
        expect(a.top, a.name).toBeGreaterThanOrEqual(4);
        expect(a.bottom, a.name).toBeLessThanOrEqual(FRAME.height - 4);
        expect(a.left < 104 && a.bottom > 178, `${a.name} and the button for the world`).toBe(false);
        for (const b of boxes) if (a.name < b.name) expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, `${a.name} and ${b.name}`).toBe(false);
      }
    }
  });
  it('finds the place nearest to a tap, and none far away from all', () => {
    const { view } = REGIONS.africa;
    const [x, y] = onMap(placeOf('Kenya')!.at, view);
    expect(nearest([x + 6, y - 5], view, 'africa')?.name).toBe('Kenya');
    expect(nearest([4, 226], view, 'africa')).toBeUndefined();
  });
  it('finds the region under a tap on the whole world', () => {
    expect(nearest(onMap([-55, 10], REGIONS.world.view), REGIONS.world.view)?.region).toBe('south');
    expect(nearest(onMap([100, -20], REGIONS.world.view), REGIONS.world.view)?.region).toBe('asia');
  });
});

describe('the way home', () => {
  const { view } = REGIONS.world;
  const [homeX, homeY] = onMap(HOME.at, view);
  it('ends in Singapore: east of Sumatra, north of Java, south of Thailand', () => {
    const at = (origin: string) => placeOf(origin)!.at;
    expect(HOME.at[0]).toBeGreaterThan(at('Indonesia (Sumatra)')[0]);
    expect(HOME.at[1]).toBeLessThan(at('Indonesia (Java)')[1]);
    expect(HOME.at[1]).toBeGreaterThan(at('Thailand')[1]);
  });
  it('leads from each place to there, up and over, and stays on the map', () => {
    for (const p of PLACES) {
      const { points } = wayHome(p);
      const [x, y] = onMap(p.at, view);
      expect(points[0], p.name).toEqual([x, y]);
      expect(points.at(-1)![0], p.name).toBeCloseTo(homeX);
      expect(points.at(-1)![1], p.name).toBeCloseTo(homeY);
      const top = Math.min(...points.map(([, up]) => up));
      expect(top, p.name).toBeLessThan(Math.min(y, homeY) - 5);
      expect(top, p.name).toBeGreaterThan(8);
    }
  });
  it('is longer the further away a place is, so the light gets to the nearest first', () => {
    const far = (origin: string) => wayHome(placeOf(origin)!).far;
    const order = ['Indonesia (Sumatra)', 'Vietnam', 'India', 'Ethiopia', 'Brazil', 'Mexico'];
    expect([...order].sort((a, b) => far(a) - far(b))).toEqual(order);
  });
  it('is part of how far the light runs, and the light covers the whole map', () => {
    for (const p of PLACES) expect(wayHome(p).far, p.name).toBeLessThan(1);
    for (const x of [0, FRAME.width]) for (const y of [0, FRAME.height]) expect(Math.hypot(x - homeX, y - homeY)).toBeLessThan(LIGHT);
  });
});

describe('the pin on the place K picked', () => {
  const away = ([x, y]: readonly number[], b: { left: number; right: number; top: number; bottom: number }) =>
    Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
  it('stands on its place', () => {
    for (const p of PLACES) {
      const [x, y] = onMap(p.at, REGIONS[p.region].view);
      const { tip } = pinOn(p);
      expect(Math.hypot(tip[0] - x, tip[1] - y), p.name).toBeLessThan(9);
    }
  });
  it('hides no number and no name, and is all on the map', () => {
    for (const p of PLACES) {
      const { head } = pinOn(p);
      for (const other of PLACES.filter((o) => o.region === p.region)) {
        const [x, y] = onMap(other.at, REGIONS[p.region].view);
        expect(Math.hypot(head[0] - x, head[1] - y), `${p.name} over the number of ${other.name}`).toBeGreaterThan(6 + PIN.head);
      }
      for (const name of namesOf(p.region)) expect(away(head, name), `${p.name} over ${name.name}`).toBeGreaterThan(PIN.head);
      expect(head[1], p.name).toBeGreaterThan(PIN.head + 2);
    }
  });
});
