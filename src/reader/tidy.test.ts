import { describe, expect, it } from 'vitest';
import { tidy } from './tidy';

describe('look-alike letters', () => {
  it.each([
    ['R0AST DATE 09/12/2026', 'ROAST DATE 09/12/2026'],
    ['Roost level:medium 1ight', 'Roast level:medium light'],
    ['1750 m.a.5.1.', '1750 m.a.s.l.'],
    ['1750 m.a.s.1', '1750 m.a.s.l.'],
    ['Varlety: Pink Bourbon', 'Variety: Pink Bourbon'],
    ['Tastlng n0tes: jasmine', 'Tasting notes: jasmine'],
    ['熔煎日：2026年12月10日', '焙煎日：2026年12月10日'],
    ['味期限：2027年6月10日', '賞味期限：2027年6月10日'],
    ['250 9g', '250 g'],
    ['港町珈啡', '港町珈琲'],
    ['09 DEC2O26', '09 DEC2026'],
  ])('%s', (read, right) => expect(tidy(read)).toBe(right));
  it.each(['SL28, SL34, 74110', 'Net weight 1 kg', '15 g : 250 g, 94 C', 'Toast, hazelnut', 'Finca El Mirador: washed', '18.5 g in, 42 g out', 'AA', 'https://example.com/a1', 'Lot 105', '1l bottle'])('leaves "%s" alone', (text) => expect(tidy(text)).toBe(text));
});
