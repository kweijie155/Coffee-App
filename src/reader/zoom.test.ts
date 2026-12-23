import { describe, expect, it } from 'vitest';
import type { Piece } from './lines';
import { zoomTo } from './zoom';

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
