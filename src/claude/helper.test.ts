import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import helperCode from '../../helper/src/index';
import { askHelper, helperAddress, makePasscode, MOST_PHOTOS, tryHelper, type Helper } from './helper';
import type { Progress } from './stream';
import { RECIPE, recipeSearch } from './testStream';

// The real helper, with something that stands in for Claude behind it.
const APP = 'https://app.example';
const helper: Helper = { address: 'https://helper.example', passcode: 'quiet-otter-29-lamp' };
const env = { ANTHROPIC_API_KEY: 'sk-ant-not-a-real-key', PASSCODE: helper.passcode, MODEL: 'claude-opus-5-6', APP_ADDRESS: APP };
let asked: Record<string, any>[] = [];
let answers: (() => Response)[] = [];
let here = APP; // where the app runs

// Like a browser: it asks first whether this website may send anything, and the app
// can't read an answer that doesn't name its address.
async function fromTheApp(url: string | URL, init: RequestInit): Promise<Response> {
  const reads = (res: Response) => {
    if (res.headers.get('access-control-allow-origin') !== here) throw new TypeError('Load failed');
    return res;
  };
  const first = reads(await helperCode.fetch(new Request(url, { method: 'OPTIONS', headers: { origin: here, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } }), env));
  if (!first.ok) throw new TypeError('Load failed');
  return reads(await helperCode.fetch(new Request(url, { ...init, headers: { ...init.headers, origin: here } }), env));
}
const sse = (text: string) => () => new Response(text, { headers: { 'content-type': 'text/event-stream' } });
const no = (status: number, type: string, message = 'No.') => () => Response.json({ type: 'error', error: { type, message } }, { status, headers: { 'x-should-retry': 'false' } });

beforeEach(() => {
  asked = [];
  here = APP;
  vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit = {}) => {
    if (new URL(url).origin === helper.address) return fromTheApp(url, init);
    if (new URL(url).hostname !== 'api.anthropic.com') throw new TypeError('Load failed');
    asked.push(init.body ? JSON.parse(init.body as string) : {});
    return answers.shift()!();
  });
});
afterEach(() => vi.unstubAllGlobals());
const why = (answer: Promise<unknown>) => answer.then(() => 'fine', (e: { why?: string }) => e.why ?? String(e));

describe('asking through the helper', () => {
  it('gives the answer and the pages behind it', async () => {
    answers = [sse(recipeSearch())];
    const seen: Progress[] = [];
    const answer = await askHelper(helper, { question: 'Find recipes.', search: true }, (p) => seen.push(p));
    expect(answer).toEqual({ text: RECIPE, pages: [expect.objectContaining({ opened: true }), expect.objectContaining({ opened: false })] });
    expect(seen.at(-1)!.doing.step).toBe('writing');
    expect(asked[0].tools).toHaveLength(2);
  });

  it('knows how many photos the helper takes', async () => {
    answers = [sse(recipeSearch())];
    const send = (many: number) => why(askHelper(helper, { question: 'Read this.', pictures: Array(many).fill('/9j/abc=') }));
    expect([await send(MOST_PHOTOS), await send(MOST_PHOTOS + 1)]).toEqual(['fine', 'size']);
  });

  it('sends the photos along', async () => {
    answers = [sse(recipeSearch())];
    await askHelper(helper, { question: 'Read this.', pictures: ['/9j/abc='] });
    expect(asked[0].messages[0].content.map((c: { type: string }) => c.type)).toEqual(['image', 'text']);
    expect(asked[0].tools).toBeUndefined();
  });

  it('lets Claude go on by itself after a break, and keeps the pages', async () => {
    answers = [sse(recipeSearch({ stop: 'pause_turn', text: 'Let me look a bit further. This one looks promising too.' })), sse(recipeSearch({ stop: 'pause_turn' })), sse(recipeSearch({ text: 'Recipe: Filter\nCoffee: 16 g\nWater: 260 g\nTime: 3:00 and nothing else here' }))];
    const answer = await askHelper(helper, { question: 'Find recipes.', search: true });
    expect(answer.text).toContain('Coffee: 16 g');
    expect(answer.pages).toHaveLength(2);
    expect(asked.map((a) => a.messages.length)).toEqual([1, 2, 3]);
    expect(asked[2].messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'assistant']);
    expect(asked.map((a) => a.container)).toEqual([undefined, 'container_1', 'container_1']);
  });

  it('but not forever', async () => {
    answers = Array(9).fill(sse(recipeSearch({ stop: 'pause_turn' })));
    expect(await why(askHelper(helper, { question: 'Find recipes.', search: true }))).toBe('cut');
    expect(asked).toHaveLength(5);
  });
});

describe('when it doesn\'t work', () => {
  const ask = (h: Partial<Helper> = {}) => why(askHelper({ ...helper, ...h }, { question: 'Hello' }));

  it('says why', async () => {
    expect(await ask({ passcode: 'wrong' })).toBe('passcode');
    here = 'https://moved.example';
    expect(await ask()).toBe('origin');
    here = APP;
    answers = [no(401, 'authentication_error')];
    expect(await ask()).toBe('key');
    answers = [no(402, 'billing_error')];
    expect(await ask()).toBe('credit');
    answers = [no(400, 'invalid_request_error', 'Web search is not enabled.')];
    await expect(askHelper(helper, { question: 'Hello' })).rejects.toMatchObject({ why: 'claude', message: 'Web search is not enabled.' });
  });

  it('tells no internet from a wrong address', async () => {
    expect(await ask({ address: 'https://elsewhere.example' })).toBe('address');
    vi.stubGlobal('navigator', { onLine: false });
    expect(await ask({ address: 'https://elsewhere.example' })).toBe('offline');
  });

  it('knows when something else lives at the address', async () => {
    vi.stubGlobal('fetch', async () => new Response('<h1>Not found</h1>', { status: 404 }));
    expect(await ask()).toBe('address');
    vi.stubGlobal('fetch', async () => new Response('<h1>Welcome</h1>', { headers: { 'content-type': 'text/html' } }));
    expect(await ask()).toBe('address');
    expect(await why(tryHelper(helper))).toBe('address');
  });

  it('leaves it to K when K stopped it', async () => {
    const stop = new AbortController();
    vi.stubGlobal('fetch', async (_: string, { signal }: RequestInit) => { stop.abort(); signal!.throwIfAborted(); });
    expect(await why(askHelper(helper, { question: 'Hello' }, () => {}, stop.signal))).toMatch(/^AbortError/);
  });
});

describe('setting it up', () => {
  it('tries it, and says which Claude answers', async () => {
    answers = [() => Response.json({ id: 'claude-opus-5-6', type: 'model', display_name: 'Claude Opus 5.6' })];
    expect(await tryHelper(helper)).toBe('Claude Opus 5.6');
  });

  it('doesn\'t wait forever where nobody answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_: string, { signal }: RequestInit) => new Promise((_ok, no) => { signal?.addEventListener('abort', () => no(signal.reason)); }));
    const end = why(tryHelper(helper));
    await vi.advanceTimersByTimeAsync(20_000);
    vi.useRealTimers();
    expect(await end).toBe('address');
  });

  it('takes the address in any form', () => {
    for (const typed of ['https://coffee-helper.k.workers.dev', ' coffee-helper.k.workers.dev/ ', 'https://coffee-helper.k.workers.dev/?x=1', 'HTTPS://Coffee-Helper.k.workers.dev/try']) expect(helperAddress(typed), typed).toBe('https://coffee-helper.k.workers.dev');
    expect(helperAddress('http://localhost:8787')).toBe('http://localhost:8787');
    for (const typed of ['', 'helper', 'http://coffee-helper.k.workers.dev', 'sk-ant-api03-abc', 'ftp://a.example', 'my helper.dev']) expect(helperAddress(typed), typed).toBeNull();
  });

  it('makes a passcode the helper takes, a new one each time', () => {
    const made = Array.from({ length: 50 }, makePasscode);
    expect(new Set(made).size).toBe(50);
    for (const passcode of made) expect(passcode).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
    expect(made.join('')).not.toMatch(/[l1o0i]/);
  });
});
