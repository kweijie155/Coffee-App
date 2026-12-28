import { afterEach, describe, expect, it, vi } from 'vitest';
import { BAG, bagRead, block, delta, done, events, start, streamOf } from './testStream';
import { readAnswer } from './stream';

const read = async (body: ReadableStream<Uint8Array>) => {
  const seen: string[] = [];
  return { text: await readAnswer(body, (text) => seen.push(text)), seen };
};

describe('an answer that comes in', () => {
  it('gives the text, however it is cut up on the way', async () => {
    const text = events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Roaster: Paper Boat\n'), delta.text('Coffee: Kochere \u00e9 \u6c34\u6d17')), ...done());
    for (const size of [1, 7, 64, 100_000]) expect((await read(streamOf(text, size))).text, String(size)).toBe('Roaster: Paper Boat\nCoffee: Kochere \u00e9 \u6c34\u6d17');
    expect((await read(streamOf(text.replaceAll('\n', '\r\n'), 5))).text).toBe('Roaster: Paper Boat\nCoffee: Kochere \u00e9 \u6c34\u6d17');
  });

  it('shows the words while they come, and not what Claude thinks', async () => {
    expect(await read(streamOf(bagRead()))).toEqual({ text: BAG, seen: [BAG.slice(0, 20), BAG] });
  });

  it('keeps what one model wrote when another one takes over', async () => {
    const said = events(start(), ...block(0, { type: 'text', text: '' }, delta.text('Roaster: Paper ')), ...block(1, { type: 'fallback', from: { model: 'claude-opus-5-6' }, to: { model: 'claude-opus-4-8' }, trigger: { type: 'refusal' } }), ...block(2, { type: 'text', text: '' }, delta.text('Boat')), ...done());
    expect((await read(streamOf(said))).text).toBe('Roaster: Paper Boat');
  });

  it('leaves out a part that broke off, because it comes again', async () => {
    const [open, words, close] = block(0, { type: 'text', text: '' }, delta.text('Roaster: Pap'));
    const said = events(start(), open, words, { ...close, incomplete: true }, ...block(0, { type: 'text', text: '' }, delta.text('Roaster: Paper Boat')), ...done());
    expect((await read(streamOf(said))).text).toBe('Roaster: Paper Boat');
  });

  it('copes with kinds of news it doesn\'t know', async () => {
    const said = events(start(), { type: 'ping' }, { type: 'something_new', index: 4 }, ...block(0, { type: 'later_kind', anything: 1 }), ...block(1, { type: 'text', text: '' }, delta.text('Hello')), ...done());
    expect((await read(streamOf(`: a comment\n\n${said}`))).text).toBe('Hello');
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
