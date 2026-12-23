// When a photo should be read again: the other way up, or a part of it larger.
import type { Piece } from './lines';

export interface Area { x: number; y: number; width: number; height: number } // shares of the photo, 0 to 1

const WORTH_IT = 1.3; // how much larger the letters must get for a second look
// Lines lower than this many pixels get misread. In trial photos 19 to 32 pixels
// went as well as 40, and from 15 the first facts were missed.
const SMALL_PRINT = 24;

const height = ({ box: [tl, tr, br, bl] }: Piece) => (Math.hypot(bl[0] - tl[0], bl[1] - tl[1]) + Math.hypot(br[0] - tr[0], br[1] - tr[1])) / 2;

export type Turn = 0 | 90 | 180 | 270; // degrees, clockwise

// Trial photos the right way up scored 0.92 or more, and upside down 0.60 to 0.78.
const LEGIBLE = 0.85;
const width = ({ box: [tl, tr] }: Piece) => Math.hypot(tr[0] - tl[0], tr[1] - tl[1]);
const share = (pieces: Piece[], of: (p: Piece) => number) => pieces.reduce((n, p) => n + of(p) * p.text.length, 0) / pieces.reduce((n, p) => n + p.text.length, 0);

// How far to turn the photo to get the text upright. A phone held flat over a
// counter doesn't know which way is up. Lines that run downwards are read well,
// lines that run upwards are upside down for the reader.
export function turnNeeded(pieces: Piece[]): Turn {
  if (pieces.length === 0) return 0;
  const upsideDown = share(pieces, (p) => p.score) < LEGIBLE;
  const onItsSide = share(pieces, (p) => (height(p) > 1.3 * width(p) ? 1 : 0)) > 0.5;
  return onItsSide ? (upsideDown ? 90 : 270) : upsideDown ? 180 : 0;
}

// Of two readings of the same photo, the one with more text the reader was sure
// of. least: how much of the first one's text is enough for the second to win.
export function betterOf(a: Piece[], b: Piece[], least = 1): Piece[] {
  const sure = (pieces: Piece[]) => pieces.reduce((n, p) => n + p.score * p.text.length, 0);
  return sure(b) > least * sure(a) ? b : a;
}

// detail: how many times larger the original file is than the photo that was read.
export function zoomTo(pieces: Piece[], photoWidth: number, photoHeight: number, detail: number): Area | null {
  const heights = pieces.map(height).sort((a, b) => a - b);
  if (pieces.length === 0 || heights[Math.floor((heights.length - 1) / 3)] >= SMALL_PRINT) return null;
  const points = pieces.flatMap((p) => p.box);
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  // Room around it for a line the first look missed.
  const room = 0.12 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 20;
  const [left, top] = [Math.max(0, Math.min(...xs) - room), Math.max(0, Math.min(...ys) - room)];
  const [right, bottom] = [Math.min(photoWidth, Math.max(...xs) + room), Math.min(photoHeight, Math.max(...ys) + room)];
  const larger = Math.min(detail, Math.max(photoWidth, photoHeight) / Math.max(right - left, bottom - top));
  return larger < WORTH_IT ? null : { x: left / photoWidth, y: top / photoHeight, width: (right - left) / photoWidth, height: (bottom - top) / photoHeight };
}
