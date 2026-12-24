import { describe, expect, it } from 'vitest';
import type { DialView } from './recipeCards';
import { onRing, onTheirs, scalesLook, WIDE } from './scalesLook';

const view = (c: Partial<DialView> = {}): DialView => ({ grinder: 'Comandante C40', theirs: '24 clicks', ends: ['15', '25'], place: 0.9, mine: [3.3, 9.3], theirs_here: 8.7, own: 9, own_name: 'The app\'s own', start: 8.85, ...c });

describe('the picture of the two scales', () => {
  it('has the start in the middle, and the other two either side of it', () => {
    const look = scalesLook(view());
    expect(onRing(look, 8.85)).toBeCloseTo(WIDE / 2);
    expect(onRing(look, 9) - WIDE / 2).toBeCloseTo(WIDE / 2 - onRing(look, 8.7));
    expect(onRing(look, 9) - onRing(look, 8.7)).toBeGreaterThan(60); // apart enough to tell
  });
  it('zooms out until both fit, for a setting far from the app\'s own', () => {
    const look = scalesLook(view({ place: 0.46, theirs_here: 6.1, start: 7.55 }));
    for (const v of [6.1, 9]) {
      expect(onRing(look, v)).toBeGreaterThan(WIDE * 0.1);
      expect(onRing(look, v)).toBeLessThan(WIDE * 0.9);
    }
  });
  it('shows on their scale which part the ring is', () => {
    const look = scalesLook(view());
    // The ends of the ring, at the same places on their scale
    expect(look.lens[0]).toBeCloseTo((look.window[0] - 3.3) / 6);
    expect(look.lens[1]).toBeCloseTo((look.window[1] - 3.3) / 6);
    const [left, there, right] = [look.lens[0], 0.9, look.lens[1]].map((p) => onTheirs(look, p));
    // As far along between them as on the ring
    expect((there - left) / (right - left)).toBeCloseTo(onRing(look, 8.7) / WIDE);
  });
  it.each([[-0.25, 1.8], [2, 15.3], [0, 3.3], [1, 9.3]])('keeps everything in the picture for a place of %s', (place, theirs_here) => {
    const look = scalesLook(view({ place, theirs_here, start: (theirs_here + 9) / 2 }));
    for (const p of [0, 1, place, ...look.lens]) {
      expect(onTheirs(look, p)).toBeGreaterThanOrEqual(0);
      expect(onTheirs(look, p)).toBeLessThanOrEqual(WIDE);
    }
  });
  it('moves with K\'s own anchor', () => {
    const moved = scalesLook(view({ mine: [2.8, 8.8], theirs_here: 8.2, own: 8.5, start: 8.35 }));
    const usual = scalesLook(view());
    expect(moved.lens.map((p) => p.toFixed(4))).toEqual(usual.lens.map((p) => p.toFixed(4)));
  });
  it('writes a number beside the lines only where there is room', () => {
    expect(scalesLook(view())).toMatchObject({ number_every: 0.5, line_every: 0.1 });
    expect(scalesLook(view({ theirs_here: 1.8, start: 5.4 }))).toMatchObject({ number_every: 1, line_every: 0.5 });
  });
});
