// OKLab and OKLCH: colours measured the way eyes see them. The same lightness
// looks equally light in every hue, so text that can be read on one card can be
// read on all of them. Formulas: Björn Ottosson, 2020 (public domain).
export type Lab = [l: number, a: number, b: number];

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

// r, g and b from 0 to 255.
export function toOklab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function toRgb(l: number, chroma: number, hue: number): number[] {
  const [a, b] = [chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)];
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}

// As a hex colour. A strength no screen can show at this lightness is made weaker,
// and never lighter or darker, so contrast stays what it was meant to be.
export function oklchHex(l: number, chroma: number, hue: number): string {
  const shows = (c: number) => toRgb(l, c, hue).every((v) => v >= -0.0005 && v <= 1.0005);
  let [low, high] = [0, chroma];
  if (!shows(chroma)) for (let i = 0; i < 20; i++) { const mid = (low + high) / 2; if (shows(mid)) low = mid; else high = mid; }
  else low = chroma;
  return `#${toRgb(l, low, hue).map((v) => Math.round(fromLinear(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')}`;
}
