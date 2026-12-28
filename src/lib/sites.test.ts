import { describe, expect, it } from 'vitest';
import { siteOf, webSearch } from './sites';

describe('siteOf', () => {
  it('is the short name of a page, for a link', () => {
    expect(siteOf('https://www.paper-boat.test/recipes/7?x=1')).toBe('paper-boat.test');
    expect(siteOf('not an address')).toBe('not an address');
  });
});

describe('webSearch', () => {
  const words = (about: Parameters<typeof webSearch>[0]) => new URL(webSearch(about)).searchParams.get('q');
  const coffee = { kind: 'espresso', roaster: 'Paper Boat', coffee: 'Tiny Bird', country: 'Kenya', typed: '' } as const;

  it('looks for this coffee and the way K brews it', () => {
    expect(words(coffee)).toBe('Paper Boat Tiny Bird espresso recipe');
    expect(words({ ...coffee, kind: 'filter' })).toBe('Paper Boat Tiny Bird V60 recipe');
    expect(webSearch(coffee)).toMatch(/^https:\/\//);
  });
  it('goes by the country when the coffee has no name', () => {
    expect(words({ ...coffee, coffee: '' })).toBe('Paper Boat Kenya espresso recipe');
    expect(words({ ...coffee, coffee: '', roaster: '', country: null })).toBe('espresso recipe');
  });
  it('looks for what K typed instead, without saying anything twice', () => {
    expect(words({ ...coffee, typed: ' lance hedrick ' })).toBe('lance hedrick espresso recipe');
    expect(words({ ...coffee, typed: 'turbo Espresso' })).toBe('turbo Espresso recipe');
    expect(words({ ...coffee, kind: 'filter', typed: 'aeropress recipe' })).toBe('aeropress recipe V60');
  });
  it('keeps signs in a name out of the address', () => {
    expect(words({ ...coffee, coffee: 'Peach & Tea #2', roaster: 'Caf\u00e9 Uno' })).toBe('Caf\u00e9 Uno Peach & Tea #2 espresso recipe');
  });
});
