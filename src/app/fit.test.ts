// How large the name of a coffee can be before its longest word breaks in two.
import { expect, it } from 'vitest';
import { widest } from './fit';

it('is a little more than what the word measures in the font of the app', () => {
  const measured = { Yirgacheffe: 4.63, Highland: 3.46, Kochere: 3.29, Winterhammer: 5.93, Mammamia: 4.54, WUSHWUSH: 4.79, EXPERIMENTAL: 6.1, Huehuetenango: 6.24, illimitable: 3.89 };
  for (const [word, ems] of Object.entries(measured)) {
    expect(widest(word), word).toBeGreaterThan(ems);
    expect(widest(word), word).toBeLessThan(ems * 1.2);
  }
});
it('goes by the widest word, wherever it stands', () => {
  expect(widest('Guji Highland')).toBe(widest('Highland'));
  expect(widest('Yirgacheffe Aricha 3')).toBe(widest('Yirgacheffe'));
});
it('breaks where a line can break', () => {
  expect(widest('Finca El-Mirador')).toBe(widest('Mirador'));
  expect(widest('\u30a8\u30c1\u30aa\u30d4\u30a2')).toBeLessThan(1.2); // Japanese breaks between any two letters
});
it('is never nothing', () => expect(widest('')).toBeGreaterThan(0));
