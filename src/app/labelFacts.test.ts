import { describe, expect, it } from 'vitest';
import { parseLabel } from '../parser/label';
import { applyLabel, emptyForm, typeField } from './bagDraft';
import { closeUp, labelFacts } from './labelFacts';

const read = (text: string, form = emptyForm) => labelFacts(applyLabel(form, parseLabel(text, { today: '2026-12-22' })));
const words = (text: string) => read(text).map((f) => f.text);

describe('what the label said, in short', () => {
  it('names each fact once, the most telling first', () => {
    expect(words('PAPER BOAT ROASTERS\nCoffee: Kochere\nEthiopia\nRegion: Yirgacheffe\n1,900-2,100 masl\nProcess: Washed\nRoast level: light\nRoasted on 12 Dec 2026\nVariety: Heirloom\nTasting notes: jasmine, lemon\n250 g')).toEqual([
      'Paper Boat Roasters', 'Kochere', 'Light', 'Washed', '12 Dec', 'Ethiopia', 'Yirgacheffe', '1900-2100 masl', 'Heirloom', 'jasmine, lemon', '250 g',
    ]);
  });
  it('gives one altitude as one number', () => expect(words('1800 masl')).toEqual(['1800 masl']));
  it('leaves out what K typed', () => expect(read('Ethiopia\nProcess: Washed', typeField(emptyForm, 'process', 'natural')).map((f) => f.field)).toEqual(['origin']));
  it('says which ones to check', () => {
    expect(read('Coffee: Kochere (?)\nProcess: Washed').map((f) => [f.field, f.check])).toEqual([['coffee_name', true], ['process', false]]);
  });
  it('gives a recipe on the bag in one line', () => {
    expect(read('Washed\nEspresso: 18 g in, 42 g out, 93 °C\nFilter: 15 g, 250 g').map((f) => [f.field, f.text])).toEqual([['process', 'Washed'], ['roaster_recipe', 'Espresso and filter recipe']]);
    expect(read('Filter: 15 g, 250 g').map((f) => f.text)).toEqual(['Filter recipe']);
  });
  it('is empty for a form without a label', () => expect(labelFacts(emptyForm)).toEqual([]));
});

describe('zooming in on the label', () => {
  const box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as [[number, number], [number, number], [number, number], [number, number]];
  it('shows the whole photo when there is nothing to zoom in on', () => {
    expect(closeUp([], 1500, 2000)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(closeUp([box(100, 100, 1300, 1800)], 1500, 2000).scale).toBeLessThan(1.05);
  });
  it('puts the text in the middle', () => {
    const { scale, x, y } = closeUp([box(600, 800, 300, 60), box(600, 1100, 300, 60)], 1500, 2000);
    expect(scale).toBeGreaterThan(2);
    expect(x + scale * (750 / 1500)).toBeCloseTo(0.5, 5);
    expect(y + scale * (980 / 2000)).toBeCloseTo(0.5, 5);
  });
  it('never shows what is beside the photo', () => {
    const { scale, x, y } = closeUp([box(0, 0, 400, 300)], 1500, 2000);
    expect([x, y]).toEqual([0, 0]);
    const far = closeUp([box(1100, 1700, 400, 300)], 1500, 2000);
    expect(far.x).toBeCloseTo(1 - scale, 5);
    expect(far.y).toBeCloseTo(1 - scale, 5);
  });
});
