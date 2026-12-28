// The colour of a coffee bag, from the pixels of its photo.
import { describe, expect, it } from 'vitest';
import { colourOf } from './colour';

const W = 60, H = 80;
type Rgb = [number, number, number];
const WOOD: Rgb = [138, 92, 62], WHITE: Rgb = [244, 243, 240], NAVY: Rgb = [28, 34, 51], ORANGE: Rgb = [226, 78, 45], KRAFT: Rgb = [214, 178, 118], GREEN: Rgb = [40, 98, 66], PINK: Rgb = [250, 222, 216], CREAM: Rgb = [246, 239, 224];

// A counter with a bag on it, both a little uneven, as light makes them.
function photo(counter: Rgb, bag: Rgb, { from = 0.18, to = 0.82, logo, logoSize = 0 }: { from?: number; to?: number; logo?: Rgb; logoSize?: number } = {}): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = [x / W, y / H];
    const onBag = u >= from && u < to && v >= from * 0.6 && v < 1 - from * 0.6;
    const onLogo = logo && Math.abs(u - 0.5) < logoSize / 2 && Math.abs(v - 0.4) < logoSize / 2;
    const light = 0.94 + 0.12 * (((x * 7 + y * 13) % 10) / 10);
    (onLogo ? logo : onBag ? bag : counter).forEach((c, i) => { out[(y * W + x) * 4 + i] = c * light; });
    out[(y * W + x) * 4 + 3] = 255;
  }
  return out;
}
const of = (...a: Parameters<typeof photo>) => colourOf(photo(...a), W, H);

describe('colourOf', () => {
  it('takes the bag, not the counter under it', () => {
    expect(of(WOOD, ORANGE)!.hue).toBeGreaterThan(20);
    expect(of(WOOD, ORANGE)!.hue).toBeLessThan(45);
    expect(of(WOOD, GREEN)!.hue).toBeGreaterThan(140);
    expect(of(WOOD, GREEN)!.hue).toBeLessThan(170);
  });
  it('sees that a bag is dark, and what colour a nearly black one is', () => {
    const navy = of(WOOD, NAVY)!;
    expect(navy.light).toBeLessThan(0.35);
    expect(navy.hue).toBeGreaterThan(255);
    expect(navy.hue).toBeLessThan(285);
    expect(of(WOOD, ORANGE)!.light).toBeGreaterThan(0.55);
  });
  it('sees navy in poor light, and a black bag as black', () => {
    const faded = of(WOOD, [44, 47, 56])!;
    expect(faded.hue).toBeGreaterThan(245);
    expect(faded.hue).toBeLessThan(290);
    expect(of(WOOD, [26, 26, 27])).toMatchObject({ light: expect.closeTo(0.22, 1) });
    expect(of(WOOD, [26, 26, 27])!.chroma).toBeLessThan(0.02);
  });
  it('sees a pastel bag, but not the yellow light on a white one', () => {
    const pink = of(WOOD, PINK)!;
    expect(pink.hue).toBeLessThan(45);
    expect(pink.light).toBeGreaterThan(0.85);
    expect(of(WOOD, CREAM)).toBeNull();
  });
  it('sees kraft paper on a white counter, and on wood', () => {
    for (const counter of [WHITE, WOOD]) {
      const kraft = of(counter, KRAFT)!;
      expect(kraft.hue).toBeGreaterThan(65);
      expect(kraft.hue).toBeLessThan(95);
    }
  });
  it('has nothing to take from a white bag, whatever it stands on', () => {
    for (const counter of [WOOD, [70, 72, 75], WHITE] as Rgb[]) expect(of(counter, WHITE)).toBeNull();
  });
  it('takes the large logo of a white bag', () => {
    expect(of(WOOD, WHITE, { logo: ORANGE, logoSize: 0.34 })!.hue).toBeLessThan(45);
    expect(of(WOOD, WHITE, { logo: ORANGE, logoSize: 0.06 })).toBeNull();
  });
  it('works when the bag fills the whole photo', () => {
    expect(of(GREEN, GREEN)!.hue).toBeGreaterThan(140);
    expect(of(WOOD, ORANGE, { from: -1, to: 2 })!.hue).toBeLessThan(45);
  });
  it('stays within what a screen can show', () => {
    const neon = of(WOOD, [255, 0, 180])!;
    expect(neon.chroma).toBeLessThanOrEqual(0.2);
    expect(neon.chroma).toBeGreaterThan(0.1);
  });
  it('has nothing for an empty photo', () => {
    expect(colourOf([], 0, 0)).toBeNull();
  });
});
