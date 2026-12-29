import { describe, expect, it } from 'vitest';
import { flight, FRAME_MS, grit, handful, lob, type Grain } from './grains';

const still: Grain = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, turn: 0, size: 10, ms: 600 };
const top = (g: Grain, floor?: number) => Math.min(...flight(g, { floor }).map((p) => p.y));
const last = (g: Grain, air?: number) => flight(g, { air }).at(-1)!;

describe('how a grain flies', () => {
  it('starts where it is thrown, and has a place for each moment until its end', () => {
    const way = flight({ ...still, x: 40, y: 90, vx: 200, vy: -300, turn: 20 });
    expect(way[0]).toEqual({ x: 40, y: 90, turn: 20 });
    expect(way).toHaveLength(Math.round(still.ms / FRAME_MS) + 1);
  });

  it('falls, faster and faster', () => {
    const way = flight(still);
    const steps = way.slice(1).map((p, i) => p.y - way[i].y);
    expect(steps.every((s, i) => s > 0 && (i === 0 || s > steps[i - 1]))).toBe(true);
  });

  it('goes up first when it is thrown up, higher with a harder throw', () => {
    const soft = top({ ...still, vy: -300 });
    const hard = top({ ...still, vy: -600 });
    expect(soft).toBeLessThan(-10);
    expect(hard).toBeLessThan(soft * 2);
    expect(last({ ...still, vy: -300 }).y).toBeGreaterThan(0);
  });

  it('is slowed down by the air', () => {
    const thrown = { ...still, vx: 500 };
    expect(last(thrown, 0).x).toBeCloseTo(300, 0);
    expect(last(thrown, 4).x).toBeLessThan(last(thrown, 1).x);
  });

  it('rises when it is lighter than air, soon no faster than the air lets it', () => {
    const way = flight({ ...still, ms: 1200 }, { weight: -0.2, air: 6 });
    const steps = way.slice(1).map((p, i) => way[i].y - p.y);
    expect(steps.every((s) => s > 0)).toBe(true);
    expect(steps[10]).toBeGreaterThan(steps[1] * 2);
    expect(steps.at(-1)! / steps[40]).toBeCloseTo(1, 1);
  });

  it('bounces on a floor, lower each time, and never goes through it', () => {
    const way = flight({ ...still, ms: 1500 }, { floor: 120 });
    expect(Math.max(...way.map((p) => p.y))).toBeLessThanOrEqual(120);
    const tops = way.filter((p, i) => i > 0 && i < way.length - 1 && p.y < way[i - 1].y && p.y <= way[i + 1].y).map((p) => p.y);
    expect(tops.length).toBeGreaterThan(1);
    expect(tops.every((y, i) => i === 0 || y > tops[i - 1])).toBe(true);
    expect(way.at(-1)!.y).toBeGreaterThan(115); // and it lies there
  });

  it('stops turning when it lies still', () => {
    const way = flight({ ...still, spin: 720, ms: 3000 }, { floor: 60 });
    expect(way.at(-1)!.turn - way.at(-8)!.turn).toBeLessThan(2);
    expect(way.at(-1)!.turn).toBeGreaterThan(40);
  });
});

describe('a handful', () => {
  const beans = { n: 14, x: 100, y: 200, way: -90, spread: 60, speed: [300, 600], size: [12, 18], ms: [700, 1000] } as const;

  it('is the same each time for the same seed, and another one for another', () => {
    expect(handful(beans, 7)).toEqual(handful(beans, 7));
    expect(handful(beans, 8)).not.toEqual(handful(beans, 7));
  });

  it('keeps to what was asked for', () => {
    const all = handful(beans, 3);
    expect(all).toHaveLength(14);
    for (const g of all) {
      const speed = Math.hypot(g.vx, g.vy);
      const way = (Math.atan2(g.vy, g.vx) * 180) / Math.PI;
      expect(speed).toBeGreaterThanOrEqual(300);
      expect(speed).toBeLessThanOrEqual(600);
      expect(Math.abs(way + 90)).toBeLessThanOrEqual(30.001);
      expect(g.size).toBeGreaterThanOrEqual(12);
      expect(g.size).toBeLessThanOrEqual(18);
      expect(g.ms).toBeGreaterThanOrEqual(700);
      expect(g.ms).toBeLessThanOrEqual(1000);
    }
  });

  it('spreads evenly, so there is no hole in the fan', () => {
    const ways = handful(beans, 5).map((g) => (Math.atan2(g.vy, g.vx) * 180) / Math.PI).sort((a, b) => a - b);
    const gaps = ways.slice(1).map((w, i) => w - ways[i]);
    expect(Math.max(...gaps)).toBeLessThan((2 * beans.spread) / beans.n + 0.001);
  });

  it('can come from a line instead of a point', () => {
    const wide = handful({ ...beans, wide: 80 }, 5).map((g) => g.x);
    expect(Math.min(...wide)).toBeGreaterThanOrEqual(60);
    expect(Math.max(...wide)).toBeLessThanOrEqual(140);
    expect(Math.max(...wide) - Math.min(...wide)).toBeGreaterThan(40);
  });
});

describe('grit', () => {
  const dial = [0, 16] as const;
  it('is dust at the finest end and gravel at the coarsest', () => {
    const fine = grit(0, dial);
    const coarse = grit(16, dial);
    expect(fine.size).toBeLessThan(2);
    expect(coarse.size).toBeGreaterThan(4);
    expect(fine.n).toBeGreaterThan(coarse.n);
  });

  it('changes without a jump, and stays within the ends', () => {
    let before = grit(0, dial);
    for (let v = 0.1; v <= 16; v += 0.1) {
      const now = grit(v, dial);
      expect(now.size - before.size).toBeGreaterThan(0);
      expect(now.size - before.size).toBeLessThan(0.1);
      before = now;
    }
    expect(grit(-3, dial)).toEqual(grit(0, dial));
    expect(grit(40, dial)).toEqual(grit(16, dial));
  });
});

describe('something thrown so that it lands on a spot', () => {
  const steps = 40;
  const highest = (way: { y: number }[]) => Math.min(...way.map((p) => p.y));

  it('starts where it is and ends on the spot', () => {
    const way = lob(120, -200, 30, steps);
    expect(way).toHaveLength(steps + 1);
    expect(way[0]).toEqual({ x: 0, y: 0 });
    expect(way.at(-1)!.x).toBeCloseTo(120);
    expect(way.at(-1)!.y).toBeCloseTo(-200);
  });

  it('goes over a top that is a bit above the higher of the two', () => {
    expect(highest(lob(120, -200, 30, steps))).toBeCloseTo(-230, 0);
    expect(highest(lob(-50, 90, 30, steps))).toBeCloseTo(-30, 0);
    expect(highest(lob(80, 0, 30, steps))).toBeCloseTo(-30, 0);
  });

  it('falls onto the spot from above', () => {
    const way = lob(120, -200, 30, steps);
    expect(way.at(-1)!.y).toBeGreaterThan(way.at(-3)!.y);
  });
});
