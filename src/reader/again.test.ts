import { describe, expect, it } from 'vitest';
import type { Piece } from './lines';
import { betterOf, turnNeeded, zoomTo } from './again';

const at = (x: number, y: number, w: number, h: number): Piece => ({ text: 'Kochere', score: 0.9, box: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] });

describe('where to look again', () => {
  it('is the part with the text, with room around it', () => {
    const area = zoomTo([at(400, 600, 200, 40), at(420, 900, 300, 16)], 1500, 2000, 2)!;
    expect(area.x).toBeLessThan(400 / 1500);
    expect(area.y).toBeLessThan(600 / 2000);
    expect(area.x + area.width).toBeGreaterThan(720 / 1500);
    expect(area.y + area.height).toBeGreaterThan(930 / 2000);
    expect(area.width * 1500).toBeLessThan(500);
  });
  it('stays inside the photo', () => {
    const area = zoomTo([at(0, 0, 300, 20), at(5, 500, 300, 18)], 1500, 2000, 2)!;
    expect([area.x, area.y]).toEqual([0, 0]);
  });
  it('is nowhere when the text fills the photo, there is none, or the file has no more detail', () => {
    expect(zoomTo([at(50, 60, 1300, 90), at(60, 1800, 900, 40)], 1500, 2000, 2)).toBeNull();
    expect(zoomTo([], 1500, 2000, 2)).toBeNull();
    expect(zoomTo([at(400, 600, 200, 16)], 1500, 2000, 1)).toBeNull();
  });
  it('is nowhere when the small print is large enough to read, so there is no wait for nothing', () => {
    expect(zoomTo([at(400, 600, 200, 60), at(400, 700, 200, 30), at(400, 740, 200, 28)], 1500, 2000, 2)).toBeNull();
    expect(zoomTo([at(400, 600, 200, 60), at(400, 700, 200, 17), at(400, 740, 200, 16)], 1500, 2000, 2)).not.toBeNull();
  });
});

// Scores as measured on trial photos turned by hand (see again.ts).
const piece = (text: string, w: number, h: number, score: number): Piece => ({ text, score, box: [[0, 0], [w, 0], [w, h], [0, h]] });
describe('which way up the photo is', () => {
  it('is upright when the lines are flat and well read, also with a poor photo', () => {
    expect(turnNeeded([piece('Process: Washed', 300, 40, 0.97), piece('Kochere', 500, 90, 0.92)])).toBe(0);
    expect(turnNeeded([])).toBe(0);
  });
  it('is upside down when flat lines are badly read', () => expect(turnNeeded([piece('6 0sZ', 200, 40, 0.6), piece('Isem 00l', 400, 40, 0.65)])).toBe(180));
  it('is on its side when the lines are tall', () => {
    expect(turnNeeded([piece('Process: Washed', 40, 300, 0.97), piece('Kochere', 90, 500, 0.97)])).toBe(270);
    expect(turnNeeded([piece('paysem', 40, 300, 0.62), piece('aJayooy', 90, 500, 0.7)])).toBe(90);
  });
  it('goes by most of the text, so one word printed upwards changes nothing', () => {
    expect(turnNeeded([piece('Process: Washed', 300, 40, 0.97), piece('SPECIALTY', 40, 260, 0.6), piece('Kochere', 500, 90, 0.96)])).toBe(0);
  });
  it('keeps the first reading when turning made it worse', () => {
    const [first, second] = [[piece('Kochere washed', 500, 90, 0.8)], [piece('6 0s', 100, 40, 0.6)]];
    expect(betterOf(first, second)).toBe(first);
    expect(betterOf(second, first)).toBe(first);
  });
  it('trusts larger letters, unless clearly less of the text was read', () => {
    const [first, closer, lost] = [[piece('Process: Washed x|', 300, 20, 0.95)], [piece('Process: Washed', 600, 40, 0.98)], [piece('Washed', 300, 40, 0.98)]];
    expect(betterOf(first, closer, 0.8)).toBe(closer);
    expect(betterOf(first, lost, 0.8)).toBe(first);
  });
});
