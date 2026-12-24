import { readFileSync } from 'node:fs';
import type Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import helper, { type Env } from './index';

const env: Env = { ANTHROPIC_API_KEY: 'sk-ant-not-a-real-key', PASSCODE: 'quiet-otter-29-lamp', MODEL: 'claude-opus-5-6', APP_ADDRESS: 'https://app.example' };
const PHOTO = '/9j/4AAQSkZJRgABAQ==';
const question = 'Please read the coffee bag in my photo.';

type StreamEvent = Anthropic.Beta.BetaRawMessageStreamEvent;
const lines = (...events: (Partial<StreamEvent> & { type: string })[]) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const ANSWER = lines({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '', citations: null } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Roaster: Paper Boat' } }, { type: 'message_stop' });

// Stands in for Claude, and keeps what it was asked.
interface Asked { url: string; headers: Headers; body: Record<string, any> }
let asked: Asked[] = [];
function claude(answer: () => Response) {
  asked = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    asked.push({ url: String(url), headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : {} });
    return answer();
  }));
}
const streaming = (body: BodyInit = ANSWER) => () => new Response(body, { headers: { 'content-type': 'text/event-stream', 'request-id': 'req_1' } });
// x-should-retry: so the tests don't wait for the pauses between tries
const failing = (status: number, type: string, message = 'No.', details?: object) => () => Response.json({ type: 'error', error: { type, message, ...(details && { details }) } }, { status, headers: { 'x-should-retry': 'false' } });
afterEach(() => vi.unstubAllGlobals());

interface How { path?: string; method?: string; passcode?: string | null; origin?: string | null; env?: Partial<Env>; raw?: string }
function send(body: unknown, { path = '/ask', method = 'POST', passcode = env.PASSCODE!, origin = env.APP_ADDRESS!, env: other = {}, raw }: How = {}) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (passcode !== null) headers.set('authorization', `Bearer ${passcode}`);
  if (origin !== null) headers.set('origin', origin);
  return helper.fetch(new Request(`https://helper.example${path}`, { method, headers, ...(method === 'POST' && { body: raw ?? JSON.stringify(body) }) }), { ...env, ...other });
}
const refused = async (res: Promise<Response>) => { const r = await res; return [r.status, (await r.json() as { error: string }).error]; };

describe('who may ask', () => {
  it('asks Claude nothing without the right passcode', async () => {
    claude(streaming());
    for (const passcode of [null, '', 'wrong', `${env.PASSCODE} `.trim().slice(0, -1), `${env.PASSCODE}x`]) {
      expect(await refused(send({ question }, { passcode })), String(passcode)).toEqual([401, 'passcode']);
    }
    expect(asked).toEqual([]);
  });

  it('doesn\'t mind spaces that were pasted along', async () => {
    claude(streaming());
    expect((await send({ question }, { env: { PASSCODE: ` ${env.PASSCODE}\n`, ANTHROPIC_API_KEY: ' sk-ant-spaces \n' } })).status).toBe(200);
    expect(asked[0].headers.get('authorization')).toBe('Bearer sk-ant-spaces');
  });

  it('asks Claude nothing for another website', async () => {
    claude(streaming());
    for (const origin of ['https://evil.example', 'https://app.example.evil.example', 'http://app.example', null]) {
      expect(await refused(send({ question }, { origin })), String(origin)).toEqual([403, 'origin']);
    }
    expect(asked).toEqual([]);
  });

  it('lets the app read the answer, and also why there is none', async () => {
    claude(streaming());
    const preflight = await helper.fetch(new Request('https://helper.example/ask', { method: 'OPTIONS', headers: { origin: 'https://app.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } }), env);
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-headers')).toBe('authorization, content-type');
    for (const res of [preflight, await send({ question }), await send({ question }, { passcode: 'wrong' })]) expect(res.headers.get('access-control-allow-origin')).toBe('https://app.example');
    // When K moves the app, it has to be able to read that this is the reason.
    expect((await send({ question }, { origin: 'https://moved.example' })).headers.get('access-control-allow-origin')).toBe('https://moved.example');
  });

  it('refuses everyone while its address for the app is missing or not an address', async () => {
    claude(streaming());
    for (const APP_ADDRESS of [undefined, '', 'app.example']) expect(await refused(send({ question }, { origin: 'https://app.example', env: { APP_ADDRESS } })), String(APP_ADDRESS)).toEqual([403, 'origin']);
    expect(asked).toEqual([]);
  });

  it('can be used from more than one address', async () => {
    claude(streaming());
    const other = { APP_ADDRESS: 'https://app.example, http://localhost:5173' };
    const res = await send({ question }, { origin: 'http://localhost:5173', env: other });
    expect([res.status, res.headers.get('access-control-allow-origin')]).toEqual([200, 'http://localhost:5173']);
  });

  it('does nothing until the key and a passcode that is hard to guess are set', async () => {
    claude(streaming());
    for (const [missing, says] of [[{ ANTHROPIC_API_KEY: undefined }, /ANTHROPIC_API_KEY/], [{ PASSCODE: undefined }, /PASSCODE/], [{ PASSCODE: 'short' }, /PASSCODE.*12/]] as const) {
      const res = await send({ question }, { env: missing, passcode: 'short' });
      const body = await res.json() as { error: string; detail: string };
      expect([res.status, body.error]).toEqual([500, 'setup']);
      expect(body.detail).toMatch(says);
    }
    expect(asked).toEqual([]);
  });
});

describe('what may be asked', () => {
  it('refuses what is too large or not a question', async () => {
    claude(streaming());
    const no = (body: unknown, how?: How) => refused(send(body, how));
    expect(await no({ question: 'x'.repeat(8001) })).toEqual([413, 'size']);
    expect(await no({ question, pictures: Array(5).fill(PHOTO) })).toEqual([413, 'size']);
    expect(await no({ question, pictures: ['iVBORw0KGgo='] })).toEqual([400, 'question']); // not a JPEG
    expect(await no({ question, pictures: [7] })).toEqual([400, 'question']);
    expect(await no({ question: '  ' })).toEqual([400, 'question']);
    expect(await no({ question: ['a'] })).toEqual([400, 'question']);
    expect(await no({ question, so_far: 'x' })).toEqual([400, 'question']);
    expect(await no(null, { raw: '{"question":' })).toEqual([400, 'question']);
    expect(await no(null, { raw: 'null' })).toEqual([400, 'question']);
    expect(await no({ question, pictures: [`/9j/${'A'.repeat(12_000_000)}`] })).toEqual([413, 'size']);
    expect(await no({ question }, { path: '/elsewhere' })).toEqual([404, 'question']);
    expect(asked).toEqual([]);
  });
});

describe('the question to Claude', () => {
  it('can\'t be changed by what is in a photo', async () => {
    claude(streaming());
    await send({ question, pictures: ['/9j/"}]}],"model":"other"'] });
    expect(asked[0].body.model).toBe('claude-opus-5-6');
    expect(asked[0].body.messages[0].content[0].source.data).toBe('/9j/"}]}],"model":"other"');
  });

  it('goes to Claude with the photos in front, and the key only there', async () => {
    claude(streaming());
    const res = await send({ question, pictures: [PHOTO, PHOTO] });
    expect(asked).toHaveLength(1);
    const [{ url, headers, body }] = asked;
    expect(url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    expect([headers.get('x-api-key'), headers.get('authorization')].join()).toContain('sk-ant-not-a-real-key');
    const image = { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: PHOTO } };
    expect(body).toMatchObject({ model: 'claude-opus-5-6', max_tokens: 16_000, stream: true, output_config: { effort: 'medium' }, messages: [{ role: 'user', content: [image, image, { type: 'text', text: question }] }] });
    expect(body.tools).toBeUndefined();
    expect(JSON.stringify([...res.headers])).not.toContain('sk-ant');
  });

  it('has another model answer when a safety check stops this one', async () => {
    claude(streaming());
    await send({ question });
    expect(asked[0].body.fallbacks).toBe('default');
    expect(asked[0].headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
  });

  it('may search the web only when asked to, and only so often', async () => {
    claude(streaming());
    await send({ question, search: true });
    expect(asked[0].body.tools).toEqual([
      { type: 'web_search_20260318', name: 'web_search', max_uses: 5 },
      { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 6, max_content_tokens: 8_000 },
    ]);
  });

  it('goes on where Claude paused, with its words unchanged', async () => {
    claude(streaming());
    const first = [{ type: 'thinking', thinking: '', signature: 'abc' }, { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'kochere' } }];
    await send({ question, search: true, so_far: { content: [first], container: 'container_1' } });
    expect(asked[0].body.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: question }] }, { role: 'assistant', content: first }]);
    expect(asked[0].body.container).toBe('container_1');
    await send({ question, search: true, so_far: { content: [first, first], container: null } });
    expect(asked[1].body.messages).toHaveLength(3);
    expect(asked[1].body).not.toHaveProperty('container');
  });
});

describe('the answer', () => {
  it('is passed on as it comes', async () => {
    const encoder = new TextEncoder();
    let finish = () => {};
    claude(streaming(new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ANSWER.slice(0, 40)));
        finish = () => { controller.enqueue(encoder.encode(ANSWER.slice(40))); controller.close(); };
      },
    })));
    const res = await send({ question });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value); // before Claude is done
    expect(first).toBe(ANSWER.slice(0, 40));
    finish();
    expect(first + new TextDecoder().decode((await reader.read()).value)).toBe(ANSWER);
  });

  it('or says what is wrong, in a word the app knows', async () => {
    const cases: [() => Response, [number, string]][] = [
      [failing(401, 'authentication_error'), [502, 'key']],
      [failing(403, 'permission_error'), [502, 'key']],
      [failing(402, 'billing_error'), [502, 'credit']],
      [failing(429, 'rate_limit_error', 'Limit.', { error_code: 'enforced_spend_limit_reached' }), [502, 'credit']],
      [failing(400, 'invalid_request_error', 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.'), [502, 'credit']],
      [failing(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'), [502, 'credit']],
      [failing(429, 'rate_limit_error'), [503, 'busy']],
      [failing(529, 'overloaded_error'), [503, 'busy']],
      [failing(500, 'api_error'), [503, 'busy']],
      [failing(400, 'invalid_request_error', 'web search is not enabled'), [502, 'claude']],
      [failing(404, 'not_found_error'), [502, 'claude']],
    ];
    for (const [answer, expected] of cases) {
      claude(answer);
      expect(await refused(send({ question }))).toEqual(expected);
    }
    claude(failing(400, 'invalid_request_error', 'web search is not enabled'));
    expect((await (await send({ question })).json() as { detail: string }).detail).toContain('web search is not enabled');
  });

  it('or that Claude can\'t be reached', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
    claude(() => { throw new TypeError('no internet'); });
    expect(await refused(send({ question }))).toEqual([503, 'busy']);
    vi.useRealTimers();
  });
});

describe('trying it', () => {
  it('checks the key and the model without asking anything', async () => {
    claude(() => Response.json({ type: 'model', id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6', created_at: '2026-12-01T00:00:00Z' }));
    const res = await send({}, { path: '/try' });
    expect(await res.json()).toEqual({ model: 'Claude Opus 5.6' });
    expect(asked[0].url).toMatch(/\/v1\/models\/claude-opus-5-6/);
  });

  it('says what is wrong with them', async () => {
    claude(failing(401, 'authentication_error'));
    expect(await refused(send({}, { path: '/try' }))).toEqual([502, 'key']);
    expect(await refused(send({}, { path: '/try', passcode: 'wrong' }))).toEqual([401, 'passcode']);
  });

  it('shows in a browser whether it is set up, but none of the secrets', async () => {
    const page = async (other: Partial<Env> = {}) => (await helper.fetch(new Request('https://helper.example/'), { ...env, ...other })).text();
    expect(await page()).toMatch(/ready.*https:\/\/helper\.example/s);
    expect(await page({ PASSCODE: undefined })).toMatch(/PASSCODE/);
    expect(await page()).not.toMatch(/sk-ant|quiet-otter/);
  });
});

it('is tested with the same version of the Claude SDK as it runs on', () => {
  const version = (path: string, list: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))[list]['@anthropic-ai/sdk'];
  expect(version('../package.json', 'dependencies')).toBe(version('../../package.json', 'devDependencies'));
});
