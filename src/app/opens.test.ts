import 'fake-indexeddb/auto';
import { liveQuery } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SLOW_OPEN_MS } from '../config';
import { CoffeeDb } from '../storage/db';
import { watchOpening } from './opens';

const refused = () => new DOMException('Internal error opening backing store for indexedDB.open.', 'UnknownError');

describe('a phone that does not open what the app saved', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('is noticed at once when it says so, in its own words', async () => {
    const stuck = vi.fn();
    const why = refused();
    watchOpening({ open: () => Promise.reject(why) }, stuck);
    await vi.advanceTimersByTimeAsync(0);
    expect(stuck).toHaveBeenCalledWith(why);
    await vi.advanceTimersByTimeAsync(SLOW_OPEN_MS * 2);
    expect(stuck).toHaveBeenCalledTimes(1);
  });
  it('is noticed after a while when it says nothing at all', async () => {
    const stuck = vi.fn();
    watchOpening({ open: () => new Promise(() => {}) }, stuck);
    await vi.advanceTimersByTimeAsync(SLOW_OPEN_MS - 1);
    expect(stuck).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(stuck).toHaveBeenCalledTimes(1);
    expect(stuck.mock.calls[0][0].message).toMatch(/no answer/i);
  });
  // It opened, and then closed again before the first screen had its data
  it('is noticed too when it opens and the data still does not come', async () => {
    const stuck = vi.fn();
    watchOpening({ open: () => Promise.resolve() }, stuck);
    await vi.advanceTimersByTimeAsync(SLOW_OPEN_MS);
    expect(stuck).toHaveBeenCalledTimes(1);
  });
  it('is no matter any more once the data is there', async () => {
    const stuck = vi.fn();
    let refuse = (_: Error) => {};
    const stop = watchOpening({ open: () => new Promise((_, no) => { refuse = no; }) }, stuck);
    stop();
    refuse(refused());
    await vi.advanceTimersByTimeAsync(SLOW_OPEN_MS * 2);
    expect(stuck).not.toHaveBeenCalled();
  });
});

// The reason for all this. If Dexie ever hands the error on, this test says so, and the
// watch isn't needed any more.
describe('the live queries the screens get their data from', () => {
  it('keep quiet when the database cannot be opened, and the watch does not', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      const request = { error: refused(), onerror: (_: unknown) => {} };
      queueMicrotask(() => request.onerror({ type: 'error', target: request, preventDefault() {}, stopPropagation() {} }));
      return request as unknown as IDBOpenDBRequest;
    });
    const store = new CoffeeDb('never-opens');
    const heard = vi.fn();
    const query = liveQuery(() => store.settings.toArray()).subscribe({ next: heard, error: heard });
    const why = await new Promise<Error>((stuck) => { watchOpening(store, stuck); });
    await new Promise((done) => { setTimeout(done, 50); });
    expect(why.message).toContain('Internal error opening backing store');
    expect(heard).not.toHaveBeenCalled();
    query.unsubscribe();
    open.mockRestore();
    warned.mockRestore();
  });
});
