import Anthropic from '@anthropic-ai/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { block, delta, done, events, recipeSearch, start, streamOf } from './testStream';
import { readAnswer, type Progress } from './stream';

const read = async (body: ReadableStream<Uint8Array>) => {
  const seen: Progress[] = [];
  const answer = await readAnswer(body, (p) => seen.push(p));
  return { answer, seen };
};

describe('an answer that comes in', () => {
  it('gives the text, however it is cut up on the way', async () => {
    const text = events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Roaster: Paper Boat\n'), delta.text('Coffee: Kochere é 水洗')), ...done());
    for (const size of [1, 7, 64, 100_000]) expect((await read(streamOf(text, size))).answer.text, String(size)).toBe('Roaster: Paper Boat\nCoffee: Kochere é 水洗');
    expect((await read(streamOf(text.replaceAll('\n', '\r\n'), 5))).answer.text).toBe('Roaster: Paper Boat\nCoffee: Kochere é 水洗');
  });

  it('says what Claude is doing', async () => {
    const { seen } = await read(streamOf(recipeSearch()));
    const steps = seen.map(({ doing }) => ('words' in doing ? `${doing.step}: ${doing.words}` : 'page' in doing ? `${doing.step}: ${doing.page.name}` : doing.step));
    expect(steps.filter((s, i) => s !== steps[i - 1])).toEqual([
      'thinking', 'searching: ', 'searching: paper boat kochere v60 recipe', 'thinking', 'opening: Kochere - Paper Boat Coffee', 'thinking', 'opening: brewnotes.example', 'thinking', 'writing',
    ]);
  });

  it('collects the pages it finds, and which ones it opened', async () => {
    const { answer, seen } = await read(streamOf(recipeSearch()));
    expect(answer.pages).toEqual([
      { url: 'https://paperboat.example/coffee/kochere', name: 'Kochere - Paper Boat Coffee', opened: true },
      { url: 'https://www.brewnotes.example/v60', name: 'brewnotes.example', opened: false }, // this one couldn't be opened
    ]);
    expect(seen.find((p) => p.pages.length > 0)!.pages.every((p) => !p.opened)).toBe(true);
  });

  it('leaves out what was said before the last search', async () => {
    const said = events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Let me look that up.')), ...block(1, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }, delta.json('{"query":"kochere"}')), ...block(2, { type: 'web_search_tool_result', tool_use_id: 's1', content: [] }), ...block(3, { type: 'text', text: '' }, delta.text('Recipe: Filter\n')), ...block(4, { type: 'text', text: '', citations: [] }, delta.text('Coffee: 15 g')), ...done());
    expect((await read(streamOf(said))).answer.text).toBe('Recipe: Filter\nCoffee: 15 g');
  });

  it('keeps what one model wrote when another one takes over', async () => {
    const said = events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Roaster: Paper ')), ...block(1, { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-4-8' }, trigger: { type: 'refusal' } }), ...block(2, { type: 'text', text: '' }, delta.text('Boat')), ...done());
    expect((await read(streamOf(said))).answer.text).toBe('Roaster: Paper Boat');
  });

  it('copes with a search that failed or found nothing', async () => {
    const failed = { type: 'web_search_tool_result', tool_use_id: 's1', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } };
    const said = events(start(), ...block(0, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }, delta.json('{"query":"kochere"}')), ...block(1, failed), ...block(2, { type: 'text', text: '' }, delta.text('I found nothing.')), ...done());
    expect((await read(streamOf(said))).answer).toMatchObject({ text: 'I found nothing.', pages: [] });
  });

  it('copes with kinds of news it doesn\'t know', async () => {
    const said = events(start(), { type: 'ping' }, { type: 'something_new', index: 4 }, ...block(0, { type: 'later_kind', anything: 1 }), ...block(1, { type: 'text', text: '' }, delta.text('Hello')), ...done());
    expect((await read(streamOf(`: a comment\n\n${said}`))).answer.text).toBe('Hello');
  });
});

describe('an answer that goes wrong', () => {
  afterEach(() => { vi.useRealTimers(); });
  const why = (body: ReadableStream<Uint8Array>) => read(body).then(() => 'fine', (e: { why?: string }) => e.why ?? String(e));
  const half = [start(), ...block(0, { type: 'text', text: '' }, delta.text('Roaster: '))];

  it('says why', async () => {
    expect(await why(streamOf(events(...half)))).toBe('lost'); // the connection
    expect(await why(new ReadableStream({ pull(c) { c.error(new TypeError('Load failed')); } }))).toBe('lost');
    expect(await why(streamOf(''))).toBe('lost');
    expect(await why(streamOf(events(...half, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } })))).toBe('busy');
    expect(await why(streamOf(events(...half, { type: 'error', error: { type: 'invalid_request_error', message: 'No.' } })))).toBe('claude');
    expect(await why(streamOf(events(...half, ...done('refusal'))))).toBe('refused');
    expect(await why(streamOf(events(...half, ...done('max_tokens'))))).toBe('cut');
    expect(await why(streamOf(events(...half, ...done('model_context_window_exceeded'))))).toBe('cut');
  });

  it('or that there is no answer in it', async () => {
    expect(await why(streamOf(events(start(), ...done())))).toBe('empty');
  });

  it('or that nothing came for too long', async () => {
    vi.useFakeTimers();
    const [first] = [events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Roaster: Paper')))];
    let more!: () => void;
    const slow = new ReadableStream<Uint8Array>({ start(c) { more = () => c.enqueue(new TextEncoder().encode(first)); } });
    let end = 'still waiting';
    void why(slow).then((e) => { end = e; });
    for (let n = 0; n < 4; n++) { more(); await vi.advanceTimersByTimeAsync(100_000); }
    expect(end).toBe('still waiting');
    await vi.advanceTimersByTimeAsync(21_000);
    expect(end).toBe('lost');
  });
  it('but not when K stopped it', async () => {
    const stopped = new DOMException('Stopped', 'AbortError');
    await expect(read(new ReadableStream({ pull(c) { c.error(stopped); } }))).rejects.toBe(stopped);
  });
});

describe('an answer that pauses', () => {
  it('gives what Claude needs to go on, the same as the SDK would', async () => {
    const paused = recipeSearch({ stop: 'pause_turn' });
    const { answer } = await read(streamOf(paused));
    const client = new Anthropic({ apiKey: 'none', fetch: async () => new Response(paused, { headers: { 'content-type': 'text/event-stream' } }) });
    const theirs = await client.beta.messages.stream({ model: 'x', max_tokens: 1, messages: [{ role: 'user', content: 'x' }] }).finalMessage();
    expect(answer.paused).toBe(true);
    expect(answer.content).toEqual(JSON.parse(JSON.stringify(theirs.content)));
    expect(answer.container).toBe(theirs.container!.id);
    expect(answer.container).toBe('container_1');
  });

  it('leaves out a block that broke off', async () => {
    const [open, ...rest] = block(1, { type: 'server_tool_use', id: 's9', name: 'web_search', input: {} }, delta.json('{"que'));
    const said = events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Hm')), open, ...rest.slice(0, -1), { type: 'content_block_stop', index: 1, incomplete: true }, ...done('pause_turn'));
    expect((await read(streamOf(said))).answer.content).toEqual([{ type: 'text', text: 'Hm' }]);
  });

  it('leaves out what another model can\'t take over', async () => {
    const thinking = (index: number) => block(index, { type: 'thinking', thinking: '', signature: '' }, delta.signature(`s${index}`));
    const fallback = { type: 'fallback', from: { model: 'a' }, to: { model: 'b' }, trigger: { type: 'refusal' } };
    const search = (index: number, id: string) => block(index, { type: 'server_tool_use', id, name: 'web_search', input: {} }, delta.json('{"query":"q"}'));
    const said = events(start(), ...thinking(0), ...search(1, 's1'), ...block(2, { type: 'web_search_tool_result', tool_use_id: 's1', content: [] }), ...search(3, 's2'), ...block(4, fallback), ...thinking(5), ...search(6, 's3'), ...done('pause_turn'));
    const { answer } = await read(streamOf(said));
    expect(answer.content.map((b) => b.type + ('id' in b ? ` ${b.id as string}` : ''))).toEqual(['server_tool_use s1', 'web_search_tool_result', 'fallback', 'thinking', 'server_tool_use s3']);
  });
});
