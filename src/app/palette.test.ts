// The colours of the app (src/styles.css): everything can be read in both looks, the
// page has one ground colour wherever it is named, and turquoise stays out (SPEC 4.8).
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { toOklab } from '../lib/oklab';

const read = (path: string) => readFileSync(path, 'utf8');
const css = read('src/styles.css');

// The variables of one look. The dark one only names what is different in it.
const block = (start: string) => {
  const from = css.indexOf(start);
  return Object.fromEntries([...css.slice(from, css.indexOf('\n}', from)).matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]));
};
const light = block('\n:root {');
const looks = { light, dark: { ...light, ...block("\n:root[data-look='dark'] {") } };

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const bright = (rgb: number[]) => {
  const [r, g, b] = rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [x, y] = [bright(a), bright(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

// On which grounds each kind of text is used
const TEXT: Record<string, string[]> = {
  ink: ['bg', 'surface', 'sunken', 'accent-soft', 'good-soft', 'coffee', 'sour', 'a-bit-sour', 'a-bit-bitter', 'bitter'],
  muted: ['bg', 'surface', 'sunken', 'accent-soft'],
  accent: ['bg', 'surface', 'accent-soft'],
  'on-accent': ['accent'],
  'on-main': ['main'],
  good: ['bg', 'surface', 'good-soft'],
  'warn-ink': ['warn-soft'],
  error: ['bg', 'surface', 'error-soft'],
  'on-go': ['go', 'go-deep'],
  'on-over': ['over'],
  'ring-ink': ['ring'],
  'ring-quiet': ['ring'],
  'ring-now': ['ring'],
  'ring-good': ['ring'],
};

describe.each(Object.entries(looks))('the %s look', (_, look) => {
  it('has text that can be read on every ground it is used on', () => {
    for (const [text, grounds] of Object.entries(TEXT)) for (const ground of grounds) {
      expect(contrast(channels(look[text]), channels(look[ground])), `${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('has fields whose edge can be seen, and picked chips that stand out', () => {
    for (const mark of ['control', 'main']) for (const ground of ['bg', 'surface']) {
      expect(contrast(channels(look[mark]), channels(look[ground])), `${mark} on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  // Between two of its colours it only gets lighter, so the ends are the worst places.
  // The gold comes after the words: that is measured on the screens.
  it('has main buttons that run from brown to gold, with words that can be read', () => {
    const steps = ['from', 'mid', 'late', 'gold'].map((name) => channels(look[`ombre-${name}`]));
    steps.slice(0, 3).forEach((step, i) => {
      expect(contrast(channels(look['on-main']), step), `step ${i + 1}`).toBeGreaterThanOrEqual(4.5);
      step.forEach((c, k) => expect(steps[i + 1][k]).toBeGreaterThan(c));
    });
    expect(bright(steps[3])).toBeGreaterThan(3 * bright(steps[1]));
    const [, a, b] = toOklab(...(steps[3] as [number, number, number]));
    expect((Math.atan2(b, a) * 180) / Math.PI, 'gold').toBeGreaterThan(65);
  });

  // While the shot is in its window the whole screen changes, and again when it is late.
  it('has two timer colours that differ without colour', () => {
    expect(contrast(channels(look.go), channels(look.over))).toBeGreaterThan(3);
  });
});

describe('the ground colour', () => {
  it('is the same on the page, behind the phone\'s clock, and before the app is there', () => {
    const page = read('index.html');
    expect(page).toContain(`<meta name="theme-color" content="${looks.light.bg}" />`);
    expect(page).toContain(`.content = '${looks.dark.bg}'`);
    const manifest = read('vite.config.ts');
    for (const name of ['background_color', 'theme_color']) expect(manifest).toContain(`${name}: '${looks.light.bg}'`);
  });
  // K: "When starting the app, the top part doesn't match the color of the below." The phone
  // paints the strip behind its clock in the page's colour, so the opening has that colour too.
  it('is what the opening of the app is drawn on, in both looks', () => {
    const page = read('index.html');
    const ground = (opening: string) => page.match(new RegExp(`\\n\\s*${opening} \\{ --ground: (#[0-9a-f]{6});`))?.[1];
    expect(ground('#opening')).toBe(looks.light.bg);
    expect(ground("\\[data-look='dark'\\] #opening")).toBe(looks.dark.bg);
    expect(page).toMatch(/#opening \.door \{[^}]*fill: var\(--ground\); stroke: var\(--ground\);/);
  });
});

describe('the style files', () => {
  // A variable that is registered with @property takes only one kind of value. The browser
  // drops any other without a word: once no card had a shadow, because the shadows' colour
  // had the name of a number.
  it('give every registered variable a value of its own kind', () => {
    const all = readdirSync('src').filter((f) => f.endsWith('.css')).map((f) => read(`src/${f}`)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const taken = '^(?:var|calc|min|max|clamp|color-mix|inherit|initial)\\b|';
    const kinds: Record<string, RegExp> = {
      '<number>': new RegExp(`${taken}^-?[\\d.]+$`),
      '<length>': new RegExp(`${taken}^-?[\\d.]+[a-z]+$|^0$`),
      '<length-percentage>': new RegExp(`${taken}^-?[\\d.]+(?:[a-z]+|%)$|^0$`),
      '<color>': new RegExp(`${taken}^#|^(?:rgb|hsl|oklch|oklab)\\(|^transparent$`),
    };
    const registered = [...all.matchAll(/@property (--[\w-]+) \{ syntax: '([^']+)'/g)];
    expect(registered.length).toBeGreaterThan(5);
    for (const [, name, kind] of registered) {
      expect(kinds, `${name} is a ${kind}`).toHaveProperty([kind]);
      for (const [, value] of all.matchAll(new RegExp(`[\\s;{]${name}:\\s*([^;}]+)`, 'g'))) expect(value.replace('!important', '').trim(), `${name}, a ${kind}`).toMatch(kinds[kind]);
    }
  });
  // K: "The turquoise background is throwing me off." Water is a quiet slate blue now.
  it('have no turquoise and no greenish grey', () => {
    for (const file of readdirSync('src').filter((f) => f.endsWith('.css'))) {
      for (const [hex] of read(`src/${file}`).matchAll(/#[0-9a-f]{6}\b/gi)) {
        const [, a, b] = toOklab(...(channels(hex) as [number, number, number]));
        const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
        expect(Math.hypot(a, b) > 0.004 && hue > 145 && hue < 236, `${file} ${hex}, hue ${Math.round(hue)}`).toBe(false);
      }
    }
  });
});
