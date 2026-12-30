// Light or dark: K's choice in Settings, and light until there is one (SPEC 4.8).
import { describe, expect, it } from 'vitest';
import { isDark, LOOKS } from './look';

describe('isDark', () => {
  it('is light until something else was chosen, whatever the phone does', () => {
    for (const phone of [true, false]) expect(isDark(null, phone)).toBe(false);
  });
  it('is what was chosen, whatever the phone does', () => {
    for (const phone of [true, false]) {
      expect(isDark('light', phone)).toBe(false);
      expect(isDark('dark', phone)).toBe(true);
    }
  });
  it('follows the phone when that was chosen', () => {
    expect(isDark('phone', true)).toBe(true);
    expect(isDark('phone', false)).toBe(false);
  });
  it('is light for something it does not know', () => {
    for (const odd of ['blue', 7, {}, [], true]) expect(isDark(odd, true)).toBe(false);
  });
  it('offers light first', () => {
    expect(LOOKS.map((l) => l.value)).toEqual(['light', 'dark', 'phone']);
  });
});
