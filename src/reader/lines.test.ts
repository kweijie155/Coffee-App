import { describe, expect, it } from 'vitest';
import { parseLabel } from '../parser/label';
import { labelText, toLines, type Piece } from './lines';

type Corner = [number, number];

// A piece of text as the reader finds it: its four corners, clockwise from the
// top left. Letters are about half as wide as they are high.
function piece(text: string, x: number, y: number, height = 30, score = 0.95): Piece {
  const width = text.length * height * 0.5;
  return { text, score, box: [[x, y], [x + width, y], [x + width, y + height], [x, y + height]] };
}
function turned(pieces: Piece[], degrees: number): Piece[] {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return pieces.map((p) => ({ ...p, box: p.box.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos] as Corner) as Piece['box'] }));
}
const texts = (pieces: Piece[]) => toLines(pieces).map((l) => l.text);

const table = [piece('ORIGIN', 0, 0), piece('Kenya', 400, 4), piece('VARIETY', 0, 60), piece('SL28, SL34', 400, 57), piece('PROCESS', 0, 120), piece('Washed', 400, 121)];

describe('pieces of text to lines', () => {
  it('joins a label and its value on one row', () => expect(texts(table)).toEqual(['ORIGIN: Kenya', 'VARIETY: SL28, SL34', 'PROCESS: Washed']));
  it('in whatever order they were found', () => expect(texts([5, 0, 3, 2, 1, 4].map((i) => table[i]))).toEqual(['ORIGIN: Kenya', 'VARIETY: SL28, SL34', 'PROCESS: Washed']));
  it.each([4, -7])('straightens a photo tilted by %s degrees first', (degrees) => {
    expect(texts(turned(table, degrees))).toEqual(['ORIGIN: Kenya', 'VARIETY: SL28, SL34', 'PROCESS: Washed']);
  });
  it('reads two columns one after the other', () => {
    const recipes = [
      piece('Notes: milk chocolate, orange', 0, 0),
      piece('ESPRESSO', 0, 100), piece('FILTER', 500, 100),
      piece('18 g in, 42 g out', 0, 150), piece('15 g coffee, 250 g water', 500, 152),
      piece('28-32 s, 93 C', 0, 200), piece('94 C, 2:45-3:15', 500, 201),
      piece('ROAST DATE: 13 DEC 2026', 0, 320), piece('250 g', 500, 322),
    ];
    expect(texts(recipes)).toEqual([
      'Notes: milk chocolate, orange', 'ESPRESSO', '18 g in, 42 g out', '28-32 s, 93 C', 'FILTER', '15 g coffee, 250 g water', '94 C, 2:45-3:15', 'ROAST DATE: 13 DEC 2026    250 g',
    ]);
  });
  it('keeps a word that was split in one line', () => expect(texts([piece('Tasting notes:', 0, 0), piece('jasmine, lemon', 225, 1)])).toEqual(['Tasting notes: jasmine, lemon']));
  it('says nothing about no pieces', () => expect(texts([])).toEqual([]));
});

describe('the text for the form', () => {
  const read = (pieces: Piece[]) => parseLabel(labelText(pieces), { today: '2026-12-23' }).fields;
  it('takes the biggest letters for the name, and says that is a guess', () => {
    const bag = [piece('PAPER BOAT ROASTERS', 0, 0, 40), piece('Kochere', 0, 150, 130), piece('Yirgacheffe, Ethiopia', 0, 320, 50), piece('Process: Washed', 0, 500, 40)];
    expect(labelText(bag)).toBe('Coffee: Kochere (?)\nPAPER BOAT ROASTERS\nKochere\nYirgacheffe, Ethiopia\nProcess: Washed');
    expect(read(bag)).toMatchObject({ coffee_name: { value: 'Kochere', confidence: 0.4 }, roaster: { value: 'Paper Boat Roasters' }, region: { value: 'Yirgacheffe' }, origin: { value: 'Ethiopia' } });
  });
  it('joins a name on two lines, and one beside it', () => {
    expect(labelText([piece('LOW TIDE COFFEE', 0, 0, 40), piece('FINCA EL', 0, 100, 120), piece('MIRADOR', 0, 240, 122), piece('Huila, Colombia', 0, 420, 44)])).toMatch(/^Coffee: Finca El Mirador \(\?\)\n/);
    expect(labelText([piece('GATHAITHI', 0, 0, 100), piece('AA', 500, 3, 98), piece('ORIGIN', 0, 200, 30)])).toMatch(/^Coffee: Gathaithi AA \(\?\)\n/);
  });
  it('does not call the roaster, the weight or a roast level the name', () => {
    expect(labelText([piece('PAPER BOAT ROASTERS', 0, 0, 100), piece('Kochere', 0, 150, 60), piece('Washed', 0, 250, 30)])).toMatch(/^Coffee: Kochere \(\?\)/);
    expect(labelText([piece('250 g', 0, 0, 100), piece('Kochere', 0, 150, 60), piece('Washed', 0, 250, 30)])).toMatch(/^Coffee: Kochere \(\?\)/);
    expect(labelText([piece('LIGHT ROAST', 0, 0, 100), piece('Kochere', 0, 150, 60), piece('Washed', 0, 250, 30)])).toMatch(/^Coffee: Kochere \(\?\)/);
  });
  it('does not guess when everything is the same size, or the label says it', () => {
    expect(labelText([piece('Kochere', 0, 0), piece('Washed', 0, 50), piece('Ethiopia', 0, 100)])).toBe('Kochere\nWashed\nEthiopia');
    expect(labelText([piece('ETHIOPIA', 0, 0, 120), piece('Coffee: Kochere', 0, 200), piece('Washed', 0, 250)])).toBe('ETHIOPIA\nCoffee: Kochere\nWashed');
  });
  it('puts the two sides of a bag one after the other, and names it once', () => {
    const front = labelText([piece('Kochere', 0, 0, 130), piece('Ethiopia', 0, 200, 40), piece('Washed', 0, 260, 40)]);
    const back = labelText([piece('Brewing guide', 0, 0, 100), piece('Altitude: 1900 m', 0, 200, 40), piece('250 g', 0, 260, 40)], front);
    expect(back).toBe(`${front}\nBrewing guide\nAltitude: 1900 m\n250 g`);
  });
});
