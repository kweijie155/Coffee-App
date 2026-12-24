import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClaudeProblem } from './problem';
import { dropSearch, recipesIn, searchFor, startSearch } from './search';
import { RECIPE, recipeSearch, streamOf } from './testStream';

const helper = { address: 'https://helper.example', passcode: 'quiet-otter-29-lamp' };
const sse = (text: string) => new Response(streamOf(text), { headers: { 'content-type': 'text/event-stream' } });
let awake = 0; // how many times the screen is being kept on
vi.mock('../app/device', () => ({ holdScreenOn: () => { awake += 1; return () => { awake -= 1; }; } }));

let waiting: { signal: AbortSignal; answer: (r: Response) => void }[] = [];
beforeEach(() => {
  waiting = [];
  vi.stubGlobal('fetch', (_url: string, { signal }: { signal: AbortSignal }) => new Promise<Response>((answer, no) => {
    waiting.push({ signal, answer });
    signal.addEventListener('abort', () => no(signal.reason));
  }));
});
afterEach(() => {
  for (const key of ['a filter', 'b filter']) dropSearch(key);
  vi.unstubAllGlobals();
});
const settled = () => vi.waitFor(() => expect(awake).toBe(0));

describe('a search for recipes', () => {
  it('shows what Claude is doing, and keeps what it found', async () => {
    expect(searchFor('a filter')).toBeNull();
    startSearch('a filter', helper, 'Find recipes.');
    expect(searchFor('a filter')).toEqual({ is: 'going', progress: { doing: { step: 'thinking' }, pages: [], text: '' } });
    expect(awake).toBe(1);
    waiting[0].answer(sse(recipeSearch()));
    await settled();
    expect(searchFor('a filter')).toMatchObject({ is: 'done', text: RECIPE, pages: [{ opened: true }, { opened: false }] });
  });

  it('goes on beside one for another coffee', async () => {
    startSearch('a filter', helper, 'Find recipes.');
    startSearch('b filter', helper, 'Find recipes.');
    waiting[1].answer(sse(recipeSearch()));
    await vi.waitFor(() => expect(searchFor('b filter')?.is).toBe('done'));
    expect(searchFor('a filter')?.is).toBe('going');
    waiting[0].answer(sse(recipeSearch()));
    await settled();
  });

  it('stops when K wants it to, and leaves nothing behind', async () => {
    startSearch('a filter', helper, 'Find recipes.');
    dropSearch('a filter');
    expect(waiting[0].signal.aborted).toBe(true);
    await settled();
    expect(searchFor('a filter')).toBeNull();
  });

  it('starts again without the old one getting in the way', async () => {
    startSearch('a filter', helper, 'Find recipes.');
    startSearch('a filter', helper, 'Find recipes.');
    expect(waiting.map((w) => w.signal.aborted)).toEqual([true, false]);
    waiting[1].answer(sse(recipeSearch()));
    await settled();
    expect(searchFor('a filter')?.is).toBe('done');
  });

  it('says what went wrong', async () => {
    startSearch('a filter', helper, 'Find recipes.');
    waiting[0].answer(Response.json({ error: 'credit' }, { status: 502 }));
    await settled();
    const search = searchFor('a filter');
    expect(search).toEqual({ is: 'failed', problem: expect.any(ClaudeProblem) });
    expect(search?.is === 'failed' && search.problem.why).toBe('credit');
  });

  it('is read afresh by the screen only when something changed', async () => {
    startSearch('a filter', helper, 'Find recipes.');
    expect(searchFor('a filter')).toBe(searchFor('a filter'));
  });
});

describe('the recipes in an answer', () => {
  const page = { url: 'https://www.paperboat.example/coffee/kochere/', name: 'Kochere', opened: true };

  it('are taken over when Claude saw their page', () => {
    const [recipe] = recipesIn({ text: RECIPE, pages: [page] });
    expect(recipe).toMatchObject({ by: 'Paper Boat Coffee', dose_g: 15 });
    expect(recipe).not.toHaveProperty('page_seen');
  });

  it('are marked when it never did, or names no page', () => {
    expect(recipesIn({ text: RECIPE, pages: [] })[0].page_seen).toBe(false);
    expect(recipesIn({ text: RECIPE.replace(/^Link: .*\n/m, ''), pages: [page] })[0]).toMatchObject({ url: null, page_seen: false });
  });
});
