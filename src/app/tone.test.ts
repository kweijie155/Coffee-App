// The colours of a coffee's card. Whatever K's bag looks like, the text on it can
// be read, in light and dark mode.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bean } from '../storage/testData';
import type { BagColour } from '../storage/types';
import { toOklab } from '../lib/oklab';
import { paint, shades, toneOf, toneStyle } from './tone';

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe('the shades of a card', () => {
  it('can be read on every hue, weak or strong, for a light or a dark bag', () => {
    for (let hue = 0; hue < 360; hue += 6) for (const chroma of [0, 0.08, 0.2]) for (let n = 0; n <= 10; n++) {
      const colour: BagColour = { hue, chroma, light: n / 10 };
      for (const s of Object.values(shades(colour))) {
        const at = JSON.stringify(colour);
        for (const back of [s.card, s.lit]) {
          expect(contrast(s.ink, back), `ink ${at}`).toBeGreaterThan(7);
          expect(contrast(s.soft, back), `soft ${at}`).toBeGreaterThan(4.5);
        }
      }
    }
  });
  it('a dark bag gives a darker card than a light one', () => {
    const [pale, dark] = [0.9, 0.25].map((l) => shades({ hue: 260, chroma: 0.06, light: l }));
    expect(light(dark.light.card)).toBeLessThan(light(pale.light.card) / 2);
    expect(light(dark.dark.card)).toBeLessThan(light(pale.dark.card));
  });
  it('sand and honey stay brown in the dark, not olive', () => {
    for (const process_normalised of ['washed', 'honey'] as const) {
      const [, a, b] = toOklab(...([1, 3, 5].map((i) => parseInt(shades(toneOf(bean({ process_normalised }))).dark.card.slice(i, i + 2), 16)) as [number, number, number]));
      expect((Math.atan2(b, a) * 180) / Math.PI, process_normalised).toBeLessThan(66);
    }
  });
  it('a vivid bag gives a card in its colour, but matte', () => {
    const strength = (chroma: number) => {
      const { card } = shades({ hue: 33, chroma, light: 0.63 }).light;
      const [, a, b] = toOklab(...([1, 3, 5].map((i) => parseInt(card.slice(i, i + 2), 16)) as [number, number, number]));
      return Math.hypot(a, b);
    };
    expect(strength(0.25)).toBeCloseTo(0.1, 2);
    expect(strength(0.07)).toBeCloseTo(0.07, 2);
  });
});

describe('the drawn bag of a coffee with a photo', () => {
  // The cards it lies on, as they are in the stylesheet now
  const [card, nightCard] = [...readFileSync('src/styles.css', 'utf8').matchAll(/^\s*--surface:\s*(#\w{6});/gm)].map((m) => m[1]);
  it('stands out from the page and from its own label, whatever its colour', () => {
    for (let hue = 0; hue < 360; hue += 12) for (const chroma of [0, 0.08, 0.2]) for (let n = 0; n <= 10; n++) {
      const colour: BagColour = { hue, chroma, light: n / 10 };
      const p = paint(colour);
      const at = JSON.stringify(colour);
      expect(contrast(p.light.bag, card), `by day ${at}`).toBeGreaterThan(2);
      expect(contrast(p.dark.bag, nightCard), `at night ${at}`).toBeGreaterThan(2);
      for (const s of Object.values(p)) expect(contrast(s.bag, s.label), `label ${at}`).toBeGreaterThan(1.8);
    }
  });
  it('is dark for a dark bag and pale for a pale one', () => {
    const [pale, dark] = [0.9, 0.2].map((l) => paint({ hue: 260, chroma: 0.05, light: l }));
    expect(light(dark.light.bag)).toBeLessThan(light(pale.light.bag) / 3);
    expect(light(dark.dark.bag)).toBeLessThan(light(pale.dark.bag) / 1.5);
  });
});

describe('the tone of a coffee', () => {
  const colour = { hue: 32, chroma: 0.15, light: 0.65 };
  it('is that of its photo', () => {
    expect(toneOf(bean({ photo: { at: '', colour } }))).toEqual(colour);
  });
  it('is that of its process without a photo, or when the bag has no colour', () => {
    expect(toneOf(bean({ photo: { at: '', colour: null } }))).toEqual(toneOf(bean()));
    const hues = (['washed', 'natural', 'honey', 'experimental', 'wet_hulled'] as const).map((process_normalised) => toneOf(bean({ process_normalised })).hue);
    expect(new Set(hues).size).toBe(5);
    // Earth colours: K found the turquoise of a washed coffee distracting.
    for (const hue of hues) expect(hue > 150 && hue < 300, `hue ${hue}`).toBe(false);
  });
  it('is handed to CSS as colours for light and dark mode', () => {
    expect(toneStyle(colour)).toMatchObject({ '--card-light': shades(colour).light.card, '--ink-dark': shades(colour).dark.ink });
  });
});
