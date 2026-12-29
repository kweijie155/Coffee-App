import { describe, expect, it } from 'vitest';
import { BLEND, glossary, originAltitudes, OTHER } from '../parser/glossary';
import { bean } from '../storage/testData';
import { about, FRAME, grown, nearest, onMap, PLACES, placeOf, REGIONS, shortName, type RegionId } from './places';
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

describe('the map', () => {
  const regions = Object.keys(REGIONS) as RegionId[];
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
      const boxes = PLACES.filter((p) => p.region === region).map((p) => {
        const [x, y, anchor] = p.label;
        const width = shortName(p).length * 7.4;
        const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
        return { name: p.name, left, right: left + width, top: y - 11, bottom: y + 3 };
      });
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
