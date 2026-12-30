// How dark coffee beans are, from a photo of a few of them on white paper.
import { beforeAll, describe, expect, it } from 'vitest';
import { BEANS_PIXELS, beansIn, roastFromBeans, type BeansSeen } from './beans';

const W = BEANS_PIXELS, H = Math.round(W * 0.75);
type Rgb = [number, number, number];
const toLinear = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const toScreen = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
// A brown with this CIE lightness, in light and not in screen values.
const brown = (light: number): Rgb => { const y = ((light + 16) / 116) ** 3; return [y * 1.55, y * 0.88, y * 0.56]; };
const noise = (x: number, y: number) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

interface Scene {
  light: number; // of the beans
  lamp?: Rgb; // the colour and strength of the light in the room
  beans?: number;
  spread?: number; // of the pile, as part of the height
  shine?: number; // oil on the beans
  falloff?: number; // how much darker the far corner is
  table?: Rgb; // the counter around the paper, else there is only paper
  colour?: Rgb; // something else than coffee
  smooth?: boolean; // one flat thing instead of beans
  large?: number; // the beans, seen from nearer
  middle?: [number, number]; // of the pile, as shares of the photo
  gloss?: Rgb; // the grey light that a window leaves on the top of every bean
}
// A pile of beans on paper: each one round, with a crease, a shadow and some shine.
function photo({ light, lamp = [0.8, 0.8, 0.8], beans = 60, spread = 0.36, shine = 0, falloff = 0, table, colour, smooth, large = 1, gloss, middle: [mx, my] = [0.5, 0.5] }: Scene): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  const pile = Array.from({ length: beans }, (_, i) => {
    const [far, round] = [Math.sqrt((i + 0.5) / beans) * spread * H, i * 2.39996];
    return { x: mx * W + far * Math.cos(round), y: my * H + far * Math.sin(round), turn: noise(i, 3) * Math.PI, own: 0.9 + 0.2 * noise(i, 7) };
  });
  const [long, short] = [(large * W) / 26, (large * W) / 36];
  const body = colour ? colour.map(toLinear) as Rgb : brown(light);
  const onTable = (x: number, y: number) => table && (x < W * 0.09 || x > W * 0.91 || y < H * 0.1 || y > H * 0.9);
  const scene: Rgb[] = Array.from({ length: W * H }, (_, i) => {
    const [x, y] = [i % W, Math.floor(i / W)];
    if (onTable(x, y)) return table!.map(toLinear) as Rgb;
    return smooth && Math.hypot(x - W / 2, y - H / 2) < spread * H ? body : [0.87, 0.87, 0.87];
  });
  if (!smooth) for (const { x: cx, y: cy, turn, own } of pile) {
    const far = Math.ceil(long * 1.25);
    for (let y = Math.max(0, Math.floor(cy) - far); y < Math.min(H, cy + far); y++) for (let x = Math.max(0, Math.floor(cx) - far); x < Math.min(W, cx + far); x++) {
      if (onTable(x, y)) continue;
      const [dx, dy] = [x - cx, y - cy];
      const [u, v] = [(dx * Math.cos(turn) + dy * Math.sin(turn)) / long, (dy * Math.cos(turn) - dx * Math.sin(turn)) / short];
      const r = Math.hypot(u, v);
      if (r < 1) {
        const crease = Math.abs(v) < 0.1 && Math.abs(u) < 0.8 ? 0.35 : 1;
        const oil = Math.hypot(u + 0.2, v + 0.4) < 0.3 ? shine : 0;
        if (gloss && r < 0.72 && crease === 1) scene[y * W + x] = gloss.map(toLinear) as Rgb;
        else scene[y * W + x] = body.map((c) => c * own * (0.72 + 0.4 * Math.sqrt(1 - r * r)) * (0.75 + 0.5 * noise(y, x)) * crease + oil) as Rgb; // as rough as in real photos
      } else if (r < 1.25 && scene[y * W + x][0] > 0.8) scene[y * W + x] = [0.4, 0.4, 0.4]; // its shadow on the paper
    }
  }
  scene.forEach((at, i) => {
    const [x, y] = [i % W, Math.floor(i / W)];
    const strength = (1 - falloff * ((x / W + y / H) / 2)) * (0.98 + 0.04 * noise(x, y));
    at.forEach((c, k) => { out[i * 4 + k] = toScreen(c * lamp[k] * strength); });
    out[i * 4 + 3] = 255;
  });
  return out;
}
const see = (scene: Scene): BeansSeen => beansIn(photo(scene), W, H);
const lightOf = (scene: Scene): number => { const seen = see(scene); if ('problem' in seen) throw new Error(seen.problem); return seen.light; };

describe('where the beans are', () => {
  const partOf = (scene: Scene) => { const seen = see(scene); if ('problem' in seen) throw new Error(seen.problem); return seen.part; };
  it('is a square around the pile, wherever it lies', () => {
    for (const [middle, spread] of [[[0.5, 0.5], 0.36], [[0.3, 0.42], 0.2], [[0.72, 0.66], 0.24]] as [[number, number], number][]) {
      const { x, y, w, h } = partOf({ light: 30, middle, spread, beans: 40 });
      expect(w * W).toBeCloseTo(h * H, 0); // the same in pixels
      expect(Math.abs(x + w / 2 - middle[0])).toBeLessThan(0.04);
      expect(Math.abs(y + h / 2 - middle[1])).toBeLessThan(0.04);
      expect(h).toBeGreaterThan(spread * 1.5);
      expect(h).toBeLessThan(spread * 2.3);
    }
  });
  it('is never outside the photo, and never a single bean', () => {
    const { x, y, w, h } = partOf({ light: 30, middle: [0.12, 0.85], spread: 0.2, beans: 30 });
    for (const [from, size] of [[x, w], [y, h]]) { expect(from).toBeGreaterThanOrEqual(0); expect(from + size).toBeLessThanOrEqual(1); }
    expect(partOf({ light: 30, spread: 0.06, beans: 5, large: 1.4 }).h).toBeGreaterThanOrEqual(0.3);
  });
});

describe('beansIn', () => {
  it('measures darker beans as darker', () => {
    const all = [48, 40, 32, 24, 16].map((light) => lightOf({ light }));
    all.slice(1).forEach((l, i) => expect(l).toBeLessThan(all[i] - 4));
  });

  // One test for each light: a photo takes a tenth of a second here, and there are many.
  const inDaylight = new Map([40, 30, 20].map((light) => [light, 0]));
  beforeAll(() => { for (const light of inDaylight.keys()) inDaylight.set(light, lightOf({ light })); });
  it.each<[string, Rgb]>([
    ['white', [0.95, 0.95, 0.95]], ['yellow', [0.8, 0.66, 0.46]], ['blue', [0.62, 0.7, 0.82]], ['dim', [0.3, 0.3, 0.3]], ['dim and yellow', [0.32, 0.27, 0.19]],
  ])('gives the same answer under %s light', (_, lamp) => {
    for (const [light, day] of inDaylight) expect(Math.abs(lightOf({ light, lamp }) - day)).toBeLessThan(1.5);
  });

  it('allows for a corner that is further from the window', () => {
    for (const light of [40, 25]) expect(Math.abs(lightOf({ light, falloff: 0.5 }) - lightOf({ light }))).toBeLessThan(1.5);
  });

  it('is hardly moved by shine, by gaps or by how many beans there are', () => {
    const plain = lightOf({ light: 26 });
    expect(Math.abs(lightOf({ light: 26, shine: 0.35 }) - plain)).toBeLessThan(2);
    expect(Math.abs(lightOf({ light: 26, beans: 14 }) - plain)).toBeLessThan(2);
    expect(Math.abs(lightOf({ light: 26, beans: 160, spread: 0.6 }) - plain)).toBeLessThan(2);
  });

  it('leaves out the counter around the paper, dark or light', () => {
    const plain = lightOf({ light: 34 });
    for (const table of [[96, 62, 40], [40, 28, 22], [120, 118, 116]] as Rgb[]) expect(Math.abs(lightOf({ light: 34, table }) - plain)).toBeLessThan(1.5);
  });

  it('says what to do differently instead of guessing', () => {
    expect(see({ light: 30, beans: 0 })).toEqual({ problem: 'no beans' });
    expect(see({ light: 30, beans: 2 })).toEqual({ problem: 'no beans' });
    expect(see({ light: 30, lamp: [0.03, 0.03, 0.03] })).toEqual({ problem: 'too dark' });
    expect(beansIn(new Uint8ClampedArray(W * H * 4).fill(0), W, H)).toEqual({ problem: 'too dark' });
    // Only beans (which a phone makes brighter), or beans on wood: nothing in it is white.
    expect(see({ light: 30, beans: 900, spread: 0.95, lamp: [4, 4, 4] })).toEqual({ problem: 'no paper' });
    expect(see({ light: 20, lamp: [0.8, 0.45, 0.2] })).toEqual({ problem: 'no paper' });
    expect(see({ light: 20, beans: 300, spread: 0.95, large: 1.6, gloss: [150, 146, 142] })).toEqual({ problem: 'no paper' }); // seen in a real photo: grey light on every bean
  });

  it('takes nothing else for roasted beans', () => {
    expect(see({ light: 0, colour: [172, 170, 128] })).toEqual({ problem: 'no beans' }); // not roasted yet
    expect(see({ light: 0, colour: [172, 170, 128], beans: 200 })).toEqual({ problem: 'no beans' }); // a pile of them, with dark gaps
    expect(see({ light: 0, colour: [40, 62, 120], smooth: true })).toEqual({ problem: 'no beans' }); // a blue bag
    expect(see({ light: 0, colour: [30, 18, 12], smooth: true })).toEqual({ problem: 'no beans' }); // a cup of coffee
  });
});

describe('roastFromBeans', () => {
  const rules = { lightest_of: { dark: 20, medium_dark: 26, medium: 32 } };
  it('has four levels, from the limits in the rules', () => {
    expect([10, 20, 20.1, 26, 26.1, 32, 32.1, 60].map((l) => roastFromBeans(l, rules))).toEqual(['dark', 'dark', 'medium_dark', 'medium_dark', 'medium', 'medium', 'light', 'light']);
  });
  it('has its limits in the glossary, in order', () => {
    expect(roastFromBeans(8)).toBe('dark');
    expect(roastFromBeans(60)).toBe('light');
    const levels = Array.from({ length: 55 }, (_, i) => ['dark', 'medium_dark', 'medium', 'light'].indexOf(roastFromBeans(i + 5)));
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(new Set(levels).size).toBe(4);
  });
});
