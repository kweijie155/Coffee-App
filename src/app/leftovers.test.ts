import { describe, expect, it, vi } from 'vitest';
import { clearLeftovers } from './leftovers';

const phone = (kept: Record<string, string>) => {
  const store = new Map(Object.entries(kept));
  return { store, removeItem: (key: string) => { store.delete(key); } };
};

describe('what an earlier version left on the phone', () => {
  it('is cleared: the address and the passcode of the helper for Claude', () => {
    const { store, removeItem } = phone({ 'coffee-helper': '{"address":"https://example.com","passcode":"abcd"}', 'coffee-helper-draft': '{}', 'coffee-picks': '{}', 'coffee-bag': '"b1"' });
    clearLeftovers({ removeItem });
    expect([...store.keys()]).toEqual(['coffee-picks', 'coffee-bag']);
  });
  it('does not stop the app where the browser refuses its store', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => clearLeftovers({ removeItem: () => { throw new Error('refused'); } })).not.toThrow();
    expect(() => clearLeftovers()).not.toThrow(); // here there is no store at all
    said.mockRestore();
  });
});
